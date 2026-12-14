import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  StarterPack,
  StarterPackLike,
  ModList,
  Notification,
  User,
  Follow,
  type StarterPackDoc,
  type ModListDoc,
  type NotificationDoc,
} from "@/lib/models";
import { ApiError } from "@/lib/api";
import { publish } from "@/lib/events";
import { loadUsersById, hydratePosts } from "@/lib/services/hydration";
import { getUserByHandle, getUserById } from "@/lib/services/users";
import { serializeStarterPack, serializeModList, serializeNotification, publicUser } from "@/lib/serialize";
import { clampLimit, encodeCursor, decodeCursor, cursorFilter, escapeRegex } from "@/lib/pagination";

type LeanPack = StarterPackDoc & { _id: Types.ObjectId };
type LeanList = ModListDoc & { _id: Types.ObjectId };
type LeanNotif = NotificationDoc & { _id: Types.ObjectId };

/** Batched viewer like-state for a set of starter packs (one query, issue #12). */
export async function loadViewerPackLikes(
  viewerId: string,
  packIds: Types.ObjectId[],
): Promise<Set<string>> {
  const liked = new Set<string>();
  if (packIds.length === 0) return liked;
  await connectDB();
  const rows = await StarterPackLike.find({ userId: viewerId, packId: { $in: packIds } })
    .select("packId")
    .lean();
  for (const r of rows) liked.add(r.packId.toString());
  return liked;
}

export async function listStarterPacks(viewerId: string) {
  await connectDB();
  const packs = (await StarterPack.find({})
    .sort({ likeCount: -1, createdAt: -1, _id: -1 })
    .limit(50)
    .select("name description ownerId memberIds likeCount createdAt")
    .lean()) as unknown as LeanPack[];
  const allIds = packs.flatMap((p) => [p.ownerId, ...p.memberIds]);
  const users = await loadUsersById(allIds);
  const likedByMe = await loadViewerPackLikes(viewerId, packs.map((p) => p._id));
  return packs.map((p) => ({
    ...serializeStarterPack(
      p,
      users.get(p.ownerId.toString()) ?? null,
      p.memberIds.map((id) => users.get(id.toString())).filter(Boolean) as never[],
      likedByMe.has(p._id.toString()),
    ),
    mine: p.ownerId.toString() === viewerId,
  }));
}

export async function getStarterPack(packId: string, viewerId: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(packId)) throw new ApiError("Starter pack not found.", 404, "not_found");
  const pack = (await StarterPack.findById(packId)
    .select("name description ownerId memberIds likeCount createdAt")
    .lean()) as LeanPack | null;
  if (!pack) throw new ApiError("Starter pack not found.", 404, "not_found");
  const users = await loadUsersById([pack.ownerId, ...pack.memberIds]);
  const likedByMe = await loadViewerPackLikes(viewerId, [pack._id]);
  const followingSet = new Set<string>();
  if (pack.memberIds.length > 0) {
    const follows = await Follow.find({ followerId: viewerId, followingId: { $in: pack.memberIds } })
      .select("followingId")
      .lean();
    for (const f of follows) followingSet.add(f.followingId.toString());
  }
  return {
    ...serializeStarterPack(
      pack,
      users.get(pack.ownerId.toString()) ?? null,
      pack.memberIds.map((id) => users.get(id.toString())).filter(Boolean) as never[],
      likedByMe.has(packId),
    ),
    mine: pack.ownerId.toString() === viewerId,
    alreadyFollowing: pack.memberIds.filter((id) => followingSet.has(id.toString())).length,
  };
}

/**
 * Toggle a starter-pack endorsement (issue #12) — same pattern as feeds:
 * unique {userId, packId} row + atomic counter move, floored at 0.
 */
export async function toggleStarterPackLike(packId: string, userId: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(packId)) throw new ApiError("Starter pack not found.", 404, "not_found");
  const pack = await StarterPack.findById(packId).select("likeCount").lean();
  if (!pack) throw new ApiError("Starter pack not found.", 404, "not_found");
  const existing = await StarterPackLike.findOne({ userId, packId });
  if (existing) {
    await StarterPackLike.deleteOne({ _id: existing._id });
    const updated = await StarterPack.findOneAndUpdate(
      { _id: packId, likeCount: { $gt: 0 } },
      { $inc: { likeCount: -1 } },
      { new: true },
    )
      .select("likeCount")
      .lean();
    publish({ type: "starterpack.unliked", entity: "starterPack", entityId: packId, actorId: userId, occurredAt: new Date().toISOString() });
    return { liked: false, likeCount: updated ? updated.likeCount : 0 };
  }
  await StarterPackLike.create({ userId, packId });
  const updated = await StarterPack.findByIdAndUpdate(packId, { $inc: { likeCount: 1 } }, { new: true })
    .select("likeCount")
    .lean();
  publish({ type: "starterpack.liked", entity: "starterPack", entityId: packId, actorId: userId, occurredAt: new Date().toISOString() });
  return { liked: true, likeCount: updated?.likeCount ?? pack.likeCount + 1 };
}

export async function createStarterPack(
  ownerId: string,
  input: { name: string; description: string; memberHandles: string[] },
) {
  await connectDB();
  const handles = [...new Set(input.memberHandles.map((h) => h.toLowerCase()))];
  const members = await User.find({ handle: { $in: handles } }).select("_id handle").lean();
  if (members.length !== handles.length) {
    const found = new Set(members.map((m) => m.handle));
    const missing = handles.filter((h) => !found.has(h));
    throw new ApiError(`No account found for handle: ${missing[0]}`, 400, "validation");
  }
  const pack = await StarterPack.create({
    ownerId,
    name: input.name,
    description: input.description,
    memberIds: members.map((m) => m._id),
  });
  publish({ type: "starterpack.created", entity: "starterPack", entityId: pack._id.toString(), actorId: ownerId, occurredAt: new Date().toISOString() });
  return getStarterPack(pack._id.toString(), ownerId);
}

export async function followAllInPack(packId: string, viewerId: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(packId)) throw new ApiError("Starter pack not found.", 404, "not_found");
  const pack = await StarterPack.findById(packId).select("memberIds").lean();
  if (!pack) throw new ApiError("Starter pack not found.", 404, "not_found");
  const viewer = await getUserById(viewerId);
  const blocked = new Set((viewer?.blockedIds ?? []).map((id) => id.toString()));
  const muted = new Set((viewer?.mutedIds ?? []).map((id) => id.toString()));

  let followed = 0;
  let skipped = 0;
  for (const memberId of pack.memberIds) {
    const mid = memberId.toString();
    if (mid === viewerId || blocked.has(mid) || muted.has(mid)) {
      skipped += 1;
      continue;
    }
    const existing = await Follow.findOne({ followerId: viewerId, followingId: mid });
    if (existing) {
      skipped += 1;
      continue;
    }
    await Follow.create({ followerId: viewerId, followingId: mid });
    await User.updateOne({ _id: viewerId }, { $inc: { followingCount: 1 } });
    await User.updateOne({ _id: mid }, { $inc: { followersCount: 1 } });
    await Notification.create({ userId: mid, actorId: viewerId, type: "follow" });
    followed += 1;
  }
  publish({ type: "starterpack.followall", entity: "starterPack", entityId: packId, actorId: viewerId, occurredAt: new Date().toISOString() });
  return { followed, skipped, total: pack.memberIds.length };
}

export async function listModLists(viewerId: string) {
  await connectDB();
  const lists = (await ModList.find({ ownerId: viewerId })
    .sort({ createdAt: -1, _id: -1 })
    .select("name description type ownerId memberIds createdAt")
    .lean()) as unknown as LeanList[];
  const users = await loadUsersById(lists.flatMap((l) => l.memberIds));
  return lists.map((l) =>
    serializeModList(
      l,
      l.memberIds.map((id) => users.get(id.toString())).filter(Boolean) as never[],
    ),
  );
}

export async function createModList(
  ownerId: string,
  input: { name: string; description: string; type: "mute" | "block" },
) {
  await connectDB();
  const list = await ModList.create({ ownerId, name: input.name, description: input.description, type: input.type });
  publish({ type: "modlist.created", entity: "modList", entityId: list._id.toString(), actorId: ownerId, occurredAt: new Date().toISOString() });
  return serializeModList(list.toObject() as never, []);
}

export async function deleteModList(listId: string, requesterId: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(listId)) throw new ApiError("List not found.", 404, "not_found");
  const list = await ModList.findById(listId).select("ownerId").lean();
  if (!list || list.ownerId.toString() !== requesterId) {
    throw new ApiError("List not found.", 404, "not_found");
  }
  await ModList.deleteOne({ _id: listId });
  return { deleted: true };
}

export async function addListMember(listId: string, requesterId: string, handle: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(listId)) throw new ApiError("List not found.", 404, "not_found");
  const list = await ModList.findById(listId).select("ownerId type memberIds").lean();
  if (!list || list.ownerId.toString() !== requesterId) {
    throw new ApiError("List not found.", 404, "not_found");
  }
  const target = await getUserByHandle(handle);
  if (!target) throw new ApiError("User not found.", 404, "not_found");
  const targetId = target._id.toString();
  if (targetId === requesterId) throw new ApiError("You cannot add yourself to a moderation list.", 400, "validation");
  if (!list.memberIds.some((id) => id.toString() === targetId)) {
    await ModList.updateOne({ _id: listId }, { $addToSet: { memberIds: targetId } });
  }
  // Applying the list also applies the underlying mute/block immediately.
  if (list.type === "mute") {
    await User.updateOne({ _id: requesterId }, { $addToSet: { mutedIds: targetId } });
  } else {
    await User.updateOne({ _id: requesterId }, { $addToSet: { blockedIds: targetId } });
  }
  publish({ type: "modlist.member_added", entity: "modList", entityId: listId, actorId: requesterId, occurredAt: new Date().toISOString() });
  const updated = (await ModList.findById(listId)
    .select("name description type ownerId memberIds createdAt")
    .lean()) as LeanList;
  const users = await loadUsersById(updated.memberIds);
  return serializeModList(
    updated,
    updated.memberIds.map((id) => users.get(id.toString())).filter(Boolean) as never[],
  );
}

export async function removeListMember(listId: string, requesterId: string, handle: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(listId)) throw new ApiError("List not found.", 404, "not_found");
  const list = await ModList.findById(listId).select("ownerId type").lean();
  if (!list || list.ownerId.toString() !== requesterId) {
    throw new ApiError("List not found.", 404, "not_found");
  }
  const target = await getUserByHandle(handle);
  if (!target) throw new ApiError("User not found.", 404, "not_found");
  const targetId = target._id.toString();
  await ModList.updateOne({ _id: listId }, { $pull: { memberIds: targetId } });
  if (list.type === "mute") {
    await User.updateOne({ _id: requesterId }, { $pull: { mutedIds: targetId } });
  } else {
    await User.updateOne({ _id: requesterId }, { $pull: { blockedIds: targetId } });
  }
  const updated = (await ModList.findById(listId)
    .select("name description type ownerId memberIds createdAt")
    .lean()) as LeanList;
  const users = await loadUsersById(updated.memberIds);
  return serializeModList(
    updated,
    updated.memberIds.map((id) => users.get(id.toString())).filter(Boolean) as never[],
  );
}

export async function listNotifications(viewerId: string, cursorRaw: string | null, limitRaw: string | null) {
  await connectDB();
  const limit = clampLimit(limitRaw);
  const cursor = decodeCursor(cursorRaw);
  const filter: Record<string, unknown> = { userId: viewerId, ...cursorFilter(cursor) };
  const docs = (await Notification.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .select("actorId type postId read createdAt")
    .lean()) as unknown as LeanNotif[];
  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;
  const actors = await loadUsersById(page.map((n) => n.actorId));
  const items = page.map((n) => serializeNotification(n, actors.get(n.actorId.toString()) ?? null));
  const last = page[page.length - 1];
  return { items, nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null };
}

export async function markAllRead(viewerId: string) {
  await connectDB();
  const result = await Notification.updateMany({ userId: viewerId, read: false }, { $set: { read: true } });
  return { updated: result.modifiedCount };
}

export async function unreadCount(viewerId: string) {
  await connectDB();
  const count = await Notification.countDocuments({ userId: viewerId, read: false });
  return { count };
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return dp[m][n];
}

export async function searchAtmos(
  viewerId: string,
  q: string,
  type: "people" | "posts",
  cursorRaw: string | null,
  limitRaw: string | null,
) {
  await connectDB();
  const limit = clampLimit(limitRaw, 20);
  const cursor = decodeCursor(cursorRaw);
  const viewer = await getUserById(viewerId);
  const blocked = new Set((viewer?.blockedIds ?? []).map((id) => id.toString()));
  const muted = new Set((viewer?.mutedIds ?? []).map((id) => id.toString()));
  const safe = escapeRegex(q.trim().slice(0, 100));

  if (type === "people") {
    const regex = new RegExp(safe, "i");
    const filter: Record<string, unknown> = {
      $or: [{ handle: regex }, { displayName: regex }],
      ...cursorFilter(cursor),
    };
    const docs = await User.find(filter)
      .sort({ followersCount: -1, _id: 1 })
      .limit(limit + 1)
      .select("handle displayName bio avatarColor bannerColor followersCount followingCount postsCount createdAt")
      .lean();
    const hasMore = docs.length > limit;
    const page = hasMore ? docs.slice(0, limit) : docs;
    const items = page
      .filter((u) => !blocked.has(u._id.toString()))
      .map((u) => publicUser(u as never));
    const suggestions = await didYouMean(q, viewerId);
    return { items, nextCursor: hasMore ? encodeCursor(page[page.length - 1].createdAt, page[page.length - 1]._id.toString()) : null, suggestions };
  }

  const { Post } = await import("@/lib/models");
  const regex = new RegExp(safe, "i");
  const filter: Record<string, unknown> = {
    text: regex,
    deletedAt: null,
    replyToId: null,
    ...cursorFilter(cursor),
  };
  const docs = (await Post.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .select("authorId text replyToId quoteOfId imageUrl imageAlt likesCount repostsCount repliesCount viewsCount createdAt")
    .lean()) as unknown as (NotificationDoc & { _id: Types.ObjectId })[];
  const hasMore = docs.length > limit;
  const page = (hasMore ? docs.slice(0, limit) : docs) as never[];
  const filtered = (page as unknown as { authorId: Types.ObjectId }[]).filter(
    (p) => !blocked.has(p.authorId.toString()) && !muted.has(p.authorId.toString()),
  );
  const items = await hydratePosts(filtered as never, viewerId);
  const suggestions = await didYouMean(q, viewerId);
  const last = (page as unknown as { createdAt: Date; _id: Types.ObjectId }[]).pop();
  return {
    items,
    nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null,
    suggestions,
  };
}

async function didYouMean(q: string, viewerId: string): Promise<string[]> {
  const needle = q.trim().toLowerCase().replace(/^@/, "").split(/\s+/)[0] ?? "";
  if (needle.length < 3) return [];
  const users = await User.find({ _id: { $ne: viewerId } })
    .select("handle displayName")
    .limit(200)
    .lean();
  const scored = users
    .map((u) => {
      const local = u.handle.split(".")[0] ?? "";
      const dist = Math.min(levenshtein(needle, local), levenshtein(needle, u.handle));
      return { handle: u.handle, displayName: u.displayName, dist };
    })
    .filter((s) => s.dist <= 2 && s.handle.split(".")[0] !== needle)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 3);
  return scored.map((s) => s.handle);
}
