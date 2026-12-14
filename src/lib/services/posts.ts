import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { Post, Like, Repost, Bookmark, User, Notification, type PostDoc } from "@/lib/models";
import { ApiError } from "@/lib/api";
import { publish } from "@/lib/events";
import { hydratePosts } from "@/lib/services/hydration";
import { getUserById } from "@/lib/services/users";
import { clampLimit, encodeCursor, decodeCursor, cursorFilter } from "@/lib/pagination";

type LeanPost = PostDoc & { _id: Types.ObjectId };

const POST_SELECT =
  "authorId text replyToId quoteOfId imageUrl imageAlt likesCount repostsCount repliesCount viewsCount createdAt";

async function notifyIfNeeded(
  recipientId: string,
  actorId: string,
  type: "like" | "reply" | "repost" | "quote",
  postId: string,
  prefKey: "notifyOnLike" | "notifyOnReply" | "notifyOnRepost",
) {
  if (recipientId === actorId) return;
  const recipient = await getUserById(recipientId);
  if (!recipient) return;
  if (recipient.prefs && recipient.prefs[prefKey] === false) return;
  await Notification.create({ userId: recipientId, actorId, type, postId });
}

export async function createPost(
  authorId: string,
  input: {
    text: string;
    replyToId?: string;
    quoteOfId?: string;
    imageUrl?: string;
    imageAlt?: string;
    clientMutationId?: string;
  },
) {
  await connectDB();
  let parent: LeanPost | null = null;
  if (input.replyToId) {
    parent = (await Post.findOne({ _id: input.replyToId, deletedAt: null })
      .select(POST_SELECT)
      .lean()) as LeanPost | null;
    if (!parent) throw new ApiError("The post you are replying to was not found.", 404, "not_found");
  }
  if (input.quoteOfId) {
    const quoted = await Post.findOne({ _id: input.quoteOfId, deletedAt: null }).select("_id").lean();
    if (!quoted) throw new ApiError("The quoted post was not found.", 404, "not_found");
  }

  const post = await Post.create({
    authorId,
    text: input.text,
    replyToId: input.replyToId ?? null,
    quoteOfId: input.quoteOfId ?? null,
    imageUrl: input.imageUrl ?? null,
    imageAlt: input.imageAlt ?? "",
  });
  await User.updateOne({ _id: authorId }, { $inc: { postsCount: 1 } });

  if (parent) {
    await Post.updateOne({ _id: parent._id }, { $inc: { repliesCount: 1 } });
    await notifyIfNeeded(parent.authorId.toString(), authorId, "reply", post._id.toString(), "notifyOnReply");
  }
  if (input.quoteOfId) {
    const quoted = await Post.findById(input.quoteOfId).select("authorId").lean();
    if (quoted) {
      await notifyIfNeeded(quoted.authorId.toString(), authorId, "quote", post._id.toString(), "notifyOnReply");
    }
  }

  publish({
    type: input.replyToId ? "post.replied" : "post.created",
    entity: "post",
    entityId: post._id.toString(),
    actorId: authorId,
    occurredAt: new Date().toISOString(),
    clientMutationId: input.clientMutationId,
  });

  const lean = (await Post.findById(post._id).select(POST_SELECT).lean()) as LeanPost;
  const [hydrated] = await hydratePosts([lean], authorId);
  return hydrated;
}

export async function getPostDetail(postId: string, viewerId: string | null, bumpView = true) {
  await connectDB();
  if (!Types.ObjectId.isValid(postId)) throw new ApiError("Post not found.", 404, "not_found");
  const post = (await Post.findOne({ _id: postId, deletedAt: null })
    .select(POST_SELECT)
    .lean()) as LeanPost | null;
  if (!post) throw new ApiError("Post not found.", 404, "not_found");
  if (bumpView) {
    await Post.updateOne({ _id: postId }, { $inc: { viewsCount: 1 } });
    post.viewsCount += 1;
  }
  const [hydrated] = await hydratePosts([post], viewerId);
  return hydrated;
}

export async function listReplies(postId: string, viewerId: string | null, cursorRaw: string | null, limitRaw: string | null) {
  await connectDB();
  if (!Types.ObjectId.isValid(postId)) throw new ApiError("Post not found.", 404, "not_found");
  const parent = await Post.exists({ _id: postId, deletedAt: null });
  if (!parent) throw new ApiError("Post not found.", 404, "not_found");
  const limit = clampLimit(limitRaw);
  const cursor = decodeCursor(cursorRaw);
  const filter: Record<string, unknown> = {
    replyToId: postId,
    deletedAt: null,
    ...cursorFilter(cursor),
  };
  const docs = (await Post.find(filter)
    .sort({ createdAt: 1, _id: 1 })
    .limit(limit + 1)
    .select(POST_SELECT)
    .lean()) as unknown as LeanPost[];
  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;
  const items = await hydratePosts(page, viewerId);
  const last = page[page.length - 1];
  return { items, nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null };
}

export async function deletePost(postId: string, requesterId: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(postId)) throw new ApiError("Post not found.", 404, "not_found");
  const post = await Post.findOne({ _id: postId, deletedAt: null }).select("authorId").lean();
  // Ownership hiding: someone else's post looks identical to a missing one.
  if (!post || post.authorId.toString() !== requesterId) {
    throw new ApiError("Post not found.", 404, "not_found");
  }
  await Post.updateOne({ _id: postId }, { $set: { deletedAt: new Date() } });
  await User.updateOne({ _id: requesterId }, { $inc: { postsCount: -1 } });
  publish({ type: "post.deleted", entity: "post", entityId: postId, actorId: requesterId, occurredAt: new Date().toISOString() });
  return { deleted: true };
}

export async function toggleLike(postId: string, userId: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(postId)) throw new ApiError("Post not found.", 404, "not_found");
  const post = await Post.findOne({ _id: postId, deletedAt: null }).select("authorId likesCount").lean();
  if (!post) throw new ApiError("Post not found.", 404, "not_found");
  const existing = await Like.findOne({ userId, postId });
  if (existing) {
    await Like.deleteOne({ _id: existing._id });
    await Post.updateOne({ _id: postId }, { $inc: { likesCount: -1 } });
    publish({ type: "post.unliked", entity: "post", entityId: postId, actorId: userId, occurredAt: new Date().toISOString() });
    return { liked: false, likesCount: Math.max(0, post.likesCount - 1) };
  }
  await Like.create({ userId, postId });
  await Post.updateOne({ _id: postId }, { $inc: { likesCount: 1 } });
  await notifyIfNeeded(post.authorId.toString(), userId, "like", postId, "notifyOnLike");
  publish({ type: "post.liked", entity: "post", entityId: postId, actorId: userId, occurredAt: new Date().toISOString() });
  return { liked: true, likesCount: post.likesCount + 1 };
}

export async function toggleRepost(postId: string, userId: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(postId)) throw new ApiError("Post not found.", 404, "not_found");
  const post = await Post.findOne({ _id: postId, deletedAt: null }).select("authorId repostsCount").lean();
  if (!post) throw new ApiError("Post not found.", 404, "not_found");
  const existing = await Repost.findOne({ userId, postId });
  if (existing) {
    await Repost.deleteOne({ _id: existing._id });
    await Post.updateOne({ _id: postId }, { $inc: { repostsCount: -1 } });
    publish({ type: "post.unreposted", entity: "post", entityId: postId, actorId: userId, occurredAt: new Date().toISOString() });
    return { reposted: false, repostsCount: Math.max(0, post.repostsCount - 1) };
  }
  await Repost.create({ userId, postId });
  await Post.updateOne({ _id: postId }, { $inc: { repostsCount: 1 } });
  await notifyIfNeeded(post.authorId.toString(), userId, "repost", postId, "notifyOnRepost");
  publish({ type: "post.reposted", entity: "post", entityId: postId, actorId: userId, occurredAt: new Date().toISOString() });
  return { reposted: true, repostsCount: post.repostsCount + 1 };
}

/**
 * Toggle a private bookmark (issue #2). Mirrors toggleLike, but bookmarks are
 * owner-only: no notification is created, no public counter moves, and the
 * response deliberately carries no total. Visibility follows the same rules
 * as likes — a deleted post 404s, and blocked/muted authors are hidden.
 */
export async function toggleBookmark(postId: string, userId: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(postId)) throw new ApiError("Post not found.", 404, "not_found");
  const post = await Post.findOne({ _id: postId, deletedAt: null }).select("authorId").lean();
  if (!post) throw new ApiError("Post not found.", 404, "not_found");
  const authorId = post.authorId.toString();
  if (authorId !== userId) {
    const viewer = await getUserById(userId);
    const hidden =
      viewer?.blockedIds?.some((id) => id.toString() === authorId) ||
      viewer?.mutedIds?.some((id) => id.toString() === authorId);
    if (hidden) throw new ApiError("Post not found.", 404, "not_found");
  }
  const existing = await Bookmark.findOne({ userId, postId });
  if (existing) {
    await Bookmark.deleteOne({ _id: existing._id });
    publish({ type: "post.unbookmarked", entity: "post", entityId: postId, actorId: userId, occurredAt: new Date().toISOString() });
    return { bookmarked: false };
  }
  await Bookmark.create({ userId, postId });
  publish({ type: "post.bookmarked", entity: "post", entityId: postId, actorId: userId, occurredAt: new Date().toISOString() });
  return { bookmarked: true };
}

/**
 * The viewer's own saved posts, newest-saved first, cursor-paginated on the
 * Bookmark row (not the post) so ordering survives post edits. Deleted posts
 * and posts by authors the viewer has since blocked/muted drop out silently.
 */
export async function listMyBookmarks(userId: string, cursorRaw: string | null, limitRaw: string | null) {
  await connectDB();
  const limit = clampLimit(limitRaw);
  const cursor = decodeCursor(cursorRaw);
  const filter: Record<string, unknown> = { userId, ...cursorFilter(cursor) };
  const rows = await Bookmark.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .select("postId createdAt")
    .lean();
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const postIds = page.map((b) => b.postId);
  const posts = (await Post.find({ _id: { $in: postIds }, deletedAt: null })
    .select(POST_SELECT)
    .lean()) as unknown as LeanPost[];
  const viewer = await getUserById(userId);
  const hiddenAuthors = new Set([
    ...((viewer?.blockedIds ?? []).map((id) => id.toString())),
    ...((viewer?.mutedIds ?? []).map((id) => id.toString())),
  ]);
  const byId = new Map(posts.map((p) => [p._id.toString(), p]));
  const ordered = postIds
    .map((id) => byId.get(id.toString()))
    .filter((p): p is LeanPost => Boolean(p) && !hiddenAuthors.has(p!.authorId.toString()));
  const items = await hydratePosts(ordered, userId);
  const last = page[page.length - 1];
  return { items, nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null };
}

export async function listUserPosts(
  handle: string,
  viewerId: string | null,
  tab: "posts" | "replies" | "media" | "likes",
  cursorRaw: string | null,
  limitRaw: string | null,
) {
  await connectDB();
  const user = await User.findOne({ handle: handle.toLowerCase() }).select("_id blockedIds").lean();
  if (!user) throw new ApiError("User not found.", 404, "not_found");
  const userId = user._id.toString();
  if (viewerId && viewerId !== userId) {
    const viewer = await getUserById(viewerId);
    if (viewer?.blockedIds?.some((id) => id.toString() === userId)) {
      throw new ApiError("User not found.", 404, "not_found");
    }
  }
  const limit = clampLimit(limitRaw);
  const cursor = decodeCursor(cursorRaw);

  if (tab === "likes") {
    const likeFilter: Record<string, unknown> = { userId, ...cursorFilter(cursor) };
    const likes = await Like.find(likeFilter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .select("postId createdAt")
      .lean();
    const hasMore = likes.length > limit;
    const page = hasMore ? likes.slice(0, limit) : likes;
    const postIds = page.map((l) => l.postId);
    const posts = (await Post.find({ _id: { $in: postIds }, deletedAt: null })
      .select(POST_SELECT)
      .lean()) as unknown as LeanPost[];
    const byId = new Map(posts.map((p) => [p._id.toString(), p]));
    const ordered = postIds.map((id) => byId.get(id.toString())).filter(Boolean) as LeanPost[];
    const items = await hydratePosts(ordered, viewerId);
    const last = page[page.length - 1];
    return { items, nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null };
  }

  const filter: Record<string, unknown> = { authorId: userId, deletedAt: null, ...cursorFilter(cursor) };
  if (tab === "posts") filter.replyToId = null;
  if (tab === "replies") filter.replyToId = { $ne: null };
  if (tab === "media") {
    filter.replyToId = null;
    filter.imageUrl = { $ne: null };
  }
  const docs = (await Post.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .select(POST_SELECT)
    .lean()) as unknown as LeanPost[];
  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;
  const items = await hydratePosts(page, viewerId);
  const last = page[page.length - 1];
  return { items, nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null };
}

export async function getPostAnalytics(postId: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(postId)) throw new ApiError("Post not found.", 404, "not_found");
  const post = await Post.findOne({ _id: postId, deletedAt: null })
    .select("likesCount repostsCount repliesCount viewsCount createdAt")
    .lean();
  if (!post) throw new ApiError("Post not found.", 404, "not_found");

  const dayMs = 24 * 60 * 60 * 1000;
  const start = new Date(post.createdAt.getTime() - dayMs);
  const [likes, reposts, replies] = await Promise.all([
    Like.find({ postId, createdAt: { $gte: start } }).select("createdAt").lean(),
    Repost.find({ postId, createdAt: { $gte: start } }).select("createdAt").lean(),
    Post.find({ replyToId: postId, deletedAt: null, createdAt: { $gte: start } }).select("createdAt").lean(),
  ]);

  const buckets = Array.from({ length: 8 }, (_, i) => {
    const from = new Date(start.getTime() + i * (dayMs / 8));
    const to = new Date(from.getTime() + dayMs / 8);
    const count = (arr: { createdAt: Date }[]) =>
      arr.filter((d) => d.createdAt >= from && d.createdAt < to).length;
    return {
      label: from.toISOString(),
      likes: count(likes),
      reposts: count(reposts),
      replies: count(replies),
    };
  });

  return {
    postId,
    totals: {
      likes: post.likesCount,
      reposts: post.repostsCount,
      replies: post.repliesCount,
      views: post.viewsCount,
    },
    buckets,
  };
}
