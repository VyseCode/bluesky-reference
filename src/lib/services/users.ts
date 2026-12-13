import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { User, Follow, Post, type UserDoc } from "@/lib/models";
import { ApiError } from "@/lib/api";
import { publish } from "@/lib/events";
import { publicUser, meUser } from "@/lib/serialize";
import { loadUsersById } from "@/lib/services/hydration";
import { clampLimit, encodeCursor, decodeCursor, cursorFilter } from "@/lib/pagination";

export async function getUserByHandle(handle: string) {
  await connectDB();
  return User.findOne({ handle: handle.toLowerCase() }).lean();
}

export async function getUserById(id: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(id)) return null;
  return User.findById(id).lean();
}

export async function requireUserDoc(userId: string): Promise<UserDoc & { _id: Types.ObjectId }> {
  const user = await getUserById(userId);
  if (!user) throw new ApiError("Account not found.", 404, "not_found");
  return user as never;
}

export async function getMe(userId: string) {
  const user = await requireUserDoc(userId);
  return meUser(user as never);
}

export async function updateMe(
  userId: string,
  patch: {
    displayName?: string;
    bio?: string;
    bannerColor?: string;
    prefs?: Partial<UserDoc["prefs"]>;
  },
) {
  await connectDB();
  const update: Record<string, unknown> = {};
  if (patch.displayName !== undefined) update.displayName = patch.displayName;
  if (patch.bio !== undefined) update.bio = patch.bio;
  if (patch.bannerColor !== undefined) update.bannerColor = patch.bannerColor;
  if (patch.prefs) {
    for (const [k, v] of Object.entries(patch.prefs)) {
      if (v !== undefined) update[`prefs.${k}`] = v;
    }
  }
  const user = await User.findByIdAndUpdate(userId, { $set: update }, { new: true }).lean();
  if (!user) throw new ApiError("Account not found.", 404, "not_found");
  publish({ type: "user.updated", entity: "user", entityId: userId, actorId: userId, occurredAt: new Date().toISOString() });
  return meUser(user as never);
}

export async function getProfile(handle: string, viewerId: string | null) {
  const user = await getUserByHandle(handle);
  if (!user) throw new ApiError("Profile not found.", 404, "not_found");
  const uid = user._id.toString();
  // Blocked users are invisible to the blocker (ownership-hiding style 404).
  if (viewerId && viewerId !== uid) {
    const viewer = await getUserById(viewerId);
    if (viewer?.blockedIds?.some((id) => id.toString() === uid)) {
      throw new ApiError("Profile not found.", 404, "not_found");
    }
  }
  let following = false;
  if (viewerId && viewerId !== uid) {
    following = Boolean(await Follow.exists({ followerId: viewerId, followingId: uid }));
  }
  return {
    user: publicUser(user as never),
    isMe: viewerId === uid,
    following,
    muted: viewerId ? Boolean((await getUserById(viewerId))?.mutedIds?.some((id) => id.toString() === uid)) : false,
    blocked: viewerId ? Boolean((await getUserById(viewerId))?.blockedIds?.some((id) => id.toString() === uid)) : false,
  };
}

export async function toggleFollow(viewerId: string, targetHandle: string) {
  await connectDB();
  const target = await getUserByHandle(targetHandle);
  if (!target) throw new ApiError("User not found.", 404, "not_found");
  const targetId = target._id.toString();
  if (targetId === viewerId) throw new ApiError("You cannot follow yourself.", 400, "validation");

  const viewer = await requireUserDoc(viewerId);
  if (viewer.blockedIds?.some((id) => id.toString() === targetId)) {
    throw new ApiError("You have blocked this account.", 403, "forbidden");
  }
  if (target.blockedIds?.some((id) => id.toString() === viewerId)) {
    throw new ApiError("This account has blocked you.", 403, "forbidden");
  }

  const existing = await Follow.findOne({ followerId: viewerId, followingId: targetId });
  if (existing) {
    await Follow.deleteOne({ _id: existing._id });
    await User.updateOne({ _id: viewerId }, { $inc: { followingCount: -1 } });
    await User.updateOne({ _id: targetId }, { $inc: { followersCount: -1 } });
    publish({ type: "user.unfollowed", entity: "user", entityId: targetId, actorId: viewerId, occurredAt: new Date().toISOString() });
    return { following: false };
  }

  await Follow.create({ followerId: viewerId, followingId: targetId });
  await User.updateOne({ _id: viewerId }, { $inc: { followingCount: 1 } });
  await User.updateOne({ _id: targetId }, { $inc: { followersCount: 1 } });
  const { Notification } = await import("@/lib/models");
  await Notification.create({ userId: targetId, actorId: viewerId, type: "follow" });
  publish({ type: "user.followed", entity: "user", entityId: targetId, actorId: viewerId, occurredAt: new Date().toISOString() });
  return { following: true };
}

export async function listFollowers(handle: string, viewerId: string | null, cursorRaw: string | null, limitRaw: string | null) {
  await connectDB();
  const user = await getUserByHandle(handle);
  if (!user) throw new ApiError("User not found.", 404, "not_found");
  const limit = clampLimit(limitRaw);
  const cursor = decodeCursor(cursorRaw);
  const filter: Record<string, unknown> = { followingId: user._id, ...cursorFilter(cursor) };
  const docs = await Follow.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .select("followerId createdAt")
    .lean();
  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;
  const users = await loadUsersById(page.map((d) => d.followerId));
  const viewer = viewerId ? await getUserById(viewerId) : null;
  const blocked = new Set((viewer?.blockedIds ?? []).map((id) => id.toString()));
  const items = page
    .map((d) => users.get(d.followerId.toString()))
    .filter((u): u is NonNullable<typeof u> => Boolean(u) && !blocked.has(u!.id));
  const last = page[page.length - 1];
  return { items, nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null };
}

export async function listFollowing(handle: string, viewerId: string | null, cursorRaw: string | null, limitRaw: string | null) {
  await connectDB();
  const user = await getUserByHandle(handle);
  if (!user) throw new ApiError("User not found.", 404, "not_found");
  const limit = clampLimit(limitRaw);
  const cursor = decodeCursor(cursorRaw);
  const filter: Record<string, unknown> = { followerId: user._id, ...cursorFilter(cursor) };
  const docs = await Follow.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .select("followingId createdAt")
    .lean();
  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;
  const users = await loadUsersById(page.map((d) => d.followingId));
  const viewer = viewerId ? await getUserById(viewerId) : null;
  const blocked = new Set((viewer?.blockedIds ?? []).map((id) => id.toString()));
  const items = page
    .map((d) => users.get(d.followingId.toString()))
    .filter((u): u is NonNullable<typeof u> => Boolean(u) && !blocked.has(u!.id));
  const last = page[page.length - 1];
  return { items, nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null };
}

export async function toggleMute(viewerId: string, targetHandle: string) {
  await connectDB();
  const target = await getUserByHandle(targetHandle);
  if (!target) throw new ApiError("User not found.", 404, "not_found");
  const targetId = target._id.toString();
  if (targetId === viewerId) throw new ApiError("You cannot mute yourself.", 400, "validation");
  const viewer = await requireUserDoc(viewerId);
  const muted = viewer.mutedIds?.some((id) => id.toString() === targetId);
  if (muted) {
    await User.updateOne({ _id: viewerId }, { $pull: { mutedIds: targetId } });
    return { muted: false };
  }
  await User.updateOne({ _id: viewerId }, { $addToSet: { mutedIds: targetId } });
  publish({ type: "user.muted", entity: "user", entityId: targetId, actorId: viewerId, occurredAt: new Date().toISOString() });
  return { muted: true };
}

export async function toggleBlock(viewerId: string, targetHandle: string) {
  await connectDB();
  const target = await getUserByHandle(targetHandle);
  if (!target) throw new ApiError("User not found.", 404, "not_found");
  const targetId = target._id.toString();
  if (targetId === viewerId) throw new ApiError("You cannot block yourself.", 400, "validation");
  const viewer = await requireUserDoc(viewerId);
  const blocked = viewer.blockedIds?.some((id) => id.toString() === targetId);
  if (blocked) {
    await User.updateOne({ _id: viewerId }, { $pull: { blockedIds: targetId } });
    return { blocked: false };
  }
  await User.updateOne({ _id: viewerId }, { $addToSet: { blockedIds: targetId } });
  // Blocking severs follows in both directions.
  const [a, b] = await Promise.all([
    Follow.deleteOne({ followerId: viewerId, followingId: targetId }),
    Follow.deleteOne({ followerId: targetId, followingId: viewerId }),
  ]);
  if (a.deletedCount) {
    await User.updateOne({ _id: viewerId }, { $inc: { followingCount: -1 } });
    await User.updateOne({ _id: targetId }, { $inc: { followersCount: -1 } });
  }
  if (b.deletedCount) {
    await User.updateOne({ _id: targetId }, { $inc: { followingCount: -1 } });
    await User.updateOne({ _id: viewerId }, { $inc: { followersCount: -1 } });
  }
  publish({ type: "user.blocked", entity: "user", entityId: targetId, actorId: viewerId, occurredAt: new Date().toISOString() });
  return { blocked: true };
}

export async function getSuggestions(viewerId: string, limitRaw: string | null) {
  await connectDB();
  const viewer = await requireUserDoc(viewerId);
  const limit = clampLimit(limitRaw, 5);
  const following = await Follow.find({ followerId: viewerId }).select("followingId").lean();
  const exclude = new Set<string>([
    viewerId,
    ...following.map((f) => f.followingId.toString()),
    ...(viewer.mutedIds ?? []).map((id) => id.toString()),
    ...(viewer.blockedIds ?? []).map((id) => id.toString()),
  ]);
  const candidates = await User.find({ _id: { $nin: [...exclude] } })
    .sort({ followersCount: -1, _id: 1 })
    .limit(Math.min(50, limit * 4))
    .select("handle displayName bio avatarColor bannerColor followersCount followingCount postsCount createdAt blockedIds")
    .lean();
  const visible = candidates.filter(
    (c) => !c.blockedIds?.some((id) => id.toString() === viewerId),
  );
  return visible.slice(0, limit).map((c) => publicUser(c as never));
}

export async function countPostsForUser(userId: string): Promise<number> {
  await connectDB();
  return Post.countDocuments({ authorId: userId, deletedAt: null, replyToId: null });
}
