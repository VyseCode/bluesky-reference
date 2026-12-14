import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { Post, Repost, Follow, Feed, FeedLike, User, type PostDoc, type FeedDoc } from "@/lib/models";
import { ApiError } from "@/lib/api";
import { publish } from "@/lib/events";
import { hydratePosts, loadUsersById } from "@/lib/services/hydration";
import { getUserById } from "@/lib/services/users";
import { serializeFeed } from "@/lib/serialize";
import { clampLimit, encodeCursor, decodeCursor, cursorFilter } from "@/lib/pagination";

type LeanPost = PostDoc & { _id: Types.ObjectId };
type LeanFeed = FeedDoc & { _id: Types.ObjectId };

const POST_SELECT =
  "authorId text replyToId quoteOfId imageUrl imageAlt likesCount repostsCount repliesCount viewsCount createdAt";

export type FeedRules = {
  keywords: string[];
  keywordMode: "any" | "all";
  includeFollowed: boolean;
  minLikes: number;
  sort: "new" | "top";
};

async function excludedAuthorIds(viewerId: string): Promise<string[]> {
  const viewer = await getUserById(viewerId);
  if (!viewer) return [];
  const blockedByMe = (viewer.blockedIds ?? []).map((id) => id.toString());
  const muted = (viewer.mutedIds ?? []).map((id) => id.toString());
  const blockedMe = await User.find({ blockedIds: viewerId }).select("_id").lean();
  const blockers = blockedMe.map((u) => u._id.toString());
  return [...new Set([...blockedByMe, ...muted, ...blockers])];
}

export async function getTimeline(
  viewerId: string,
  feed: "following" | "discover",
  cursorRaw: string | null,
  limitRaw: string | null,
) {
  await connectDB();
  const limit = clampLimit(limitRaw);
  const cursor = decodeCursor(cursorRaw);
  const excluded = await excludedAuthorIds(viewerId);

  if (feed === "following") {
    const follows = await Follow.find({ followerId: viewerId }).select("followingId").lean();
    const authorIds = [viewerId, ...follows.map((f) => f.followingId.toString())].filter(
      (id) => !excluded.includes(id),
    );
    const filter: Record<string, unknown> = {
      authorId: { $in: authorIds },
      deletedAt: null,
      ...cursorFilter(cursor),
    };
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

  // Discover: engagement-weighted ranking over recent posts.
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const filter: Record<string, unknown> = {
    deletedAt: null,
    replyToId: null,
    createdAt: { $gte: since },
  };
  if (excluded.length > 0) filter.authorId = { $nin: excluded };
  const docs = (await Post.find(filter)
    .select(POST_SELECT)
    .lean()) as unknown as LeanPost[];
  const scored = docs
    .map((p) => {
      const ageHours = Math.max(0, (Date.now() - p.createdAt.getTime()) / 3_600_000);
      const score = (p.likesCount * 2 + p.repostsCount * 3 + p.repliesCount * 2 + 1) / (1 + ageHours / 24);
      return { post: p, score };
    })
    .sort((a, b) => b.score - a.score || b.post.createdAt.getTime() - a.post.createdAt.getTime());
  const startIdx = cursor ? scored.findIndex((s) => s.post._id.toString() === cursor.id) + 1 : 0;
  const slice = scored.slice(Math.max(0, startIdx), Math.max(0, startIdx) + limit + 1);
  const hasMore = slice.length > limit;
  const page = hasMore ? slice.slice(0, limit) : slice;
  const items = await hydratePosts(page.map((s) => s.post), viewerId);
  const last = page[page.length - 1];
  return {
    items,
    nextCursor: hasMore && last ? encodeCursor(last.post.createdAt, last.post._id.toString()) : null,
  };
}

function keywordFilter(rules: FeedRules): Record<string, unknown> {
  const kws = rules.keywords.map((k) => k.trim()).filter(Boolean);
  if (kws.length === 0) return {};
  const regexes = kws.map((k) => new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
  if (rules.keywordMode === "all") {
    return { $and: regexes.map((r) => ({ text: r })) };
  }
  return { text: { $in: regexes } };
}

export async function queryFeedPosts(
  viewerId: string,
  rules: FeedRules,
  cursorRaw: string | null,
  limitRaw: string | null,
) {
  await connectDB();
  const limit = clampLimit(limitRaw);
  const cursor = decodeCursor(cursorRaw);
  const excluded = await excludedAuthorIds(viewerId);

  const conditions: Record<string, unknown>[] = [];
  const kw = keywordFilter(rules);
  if (Object.keys(kw).length > 0) conditions.push(kw);
  if (rules.includeFollowed) {
    const follows = await Follow.find({ followerId: viewerId }).select("followingId").lean();
    const ids = [viewerId, ...follows.map((f) => f.followingId.toString())];
    conditions.push({ authorId: { $in: ids } });
  }
  if (rules.minLikes > 0) conditions.push({ likesCount: { $gte: rules.minLikes } });

  const filter: Record<string, unknown> = { deletedAt: null, replyToId: null };
  if (conditions.length === 1) Object.assign(filter, conditions[0]);
  else if (conditions.length > 1) filter.$and = conditions;
  if (excluded.length > 0) filter.authorId = { ...(filter.authorId as object | undefined), $nin: excluded };

  if (rules.sort === "top") {
    const docs = (await Post.find(filter).select(POST_SELECT).lean()) as unknown as LeanPost[];
    docs.sort(
      (a, b) =>
        b.likesCount + b.repostsCount * 2 - (a.likesCount + a.repostsCount * 2) ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    );
    const startIdx = cursor ? docs.findIndex((p) => p._id.toString() === cursor.id) + 1 : 0;
    const slice = docs.slice(Math.max(0, startIdx), Math.max(0, startIdx) + limit + 1);
    const hasMore = slice.length > limit;
    const page = hasMore ? slice.slice(0, limit) : slice;
    const items = await hydratePosts(page, viewerId);
    const last = page[page.length - 1];
    return { items, nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null };
  }

  Object.assign(filter, cursorFilter(cursor));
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

/** Batched viewer like-state for a set of feeds (one query, issue #12). */
export async function loadViewerFeedLikes(
  viewerId: string,
  feedIds: Types.ObjectId[],
): Promise<Set<string>> {
  const liked = new Set<string>();
  if (feedIds.length === 0) return liked;
  await connectDB();
  const rows = await FeedLike.find({ userId: viewerId, feedId: { $in: feedIds } })
    .select("feedId")
    .lean();
  for (const r of rows) liked.add(r.feedId.toString());
  return liked;
}

export async function listFeeds(viewerId: string) {
  await connectDB();
  const mine = (await Feed.find({ ownerId: viewerId })
    .sort({ createdAt: -1, _id: -1 })
    .select("name description rules likeCount ownerId createdAt")
    .lean()) as unknown as LeanFeed[];
  const others = (await Feed.find({ ownerId: { $ne: viewerId } })
    .sort({ likeCount: -1, createdAt: -1, _id: -1 })
    .limit(20)
    .select("name description rules likeCount ownerId createdAt")
    .lean()) as unknown as LeanFeed[];
  const owners = await loadUsersById([...mine, ...others].map((f) => f.ownerId));
  const viewer = await getUserById(viewerId);
  const pinned = new Set((viewer?.pinnedFeedIds ?? []).map((id) => id.toString()));
  const likedByMe = await loadViewerFeedLikes(viewerId, [...mine, ...others].map((f) => f._id));
  const serialize = (f: LeanFeed) => ({
    ...serializeFeed(f, owners.get(f.ownerId.toString()) ?? null, likedByMe.has(f._id.toString())),
    mine: f.ownerId.toString() === viewerId,
    pinned: pinned.has(f._id.toString()),
  });
  return { mine: mine.map(serialize), discover: others.map(serialize) };
}

export async function getFeed(feedId: string, viewerId: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(feedId)) throw new ApiError("Feed not found.", 404, "not_found");
  const feed = (await Feed.findById(feedId)
    .select("name description rules likeCount ownerId createdAt")
    .lean()) as LeanFeed | null;
  if (!feed) throw new ApiError("Feed not found.", 404, "not_found");
  const owners = await loadUsersById([feed.ownerId]);
  const viewer = await getUserById(viewerId);
  const likedByMe = await loadViewerFeedLikes(viewerId, [feed._id]);
  return {
    ...serializeFeed(feed, owners.get(feed.ownerId.toString()) ?? null, likedByMe.has(feedId)),
    mine: feed.ownerId.toString() === viewerId,
    pinned: Boolean(viewer?.pinnedFeedIds?.some((id) => id.toString() === feedId)),
  };
}

export async function createFeed(
  ownerId: string,
  input: { name: string; description: string; rules: FeedRules },
) {
  await connectDB();
  const feed = await Feed.create({ ownerId, name: input.name, description: input.description, rules: input.rules });
  publish({ type: "feed.created", entity: "feed", entityId: feed._id.toString(), actorId: ownerId, occurredAt: new Date().toISOString() });
  return getFeed(feed._id.toString(), ownerId);
}

export async function updateFeed(
  feedId: string,
  requesterId: string,
  patch: { name?: string; description?: string; rules?: FeedRules },
) {
  await connectDB();
  if (!Types.ObjectId.isValid(feedId)) throw new ApiError("Feed not found.", 404, "not_found");
  const feed = await Feed.findById(feedId).select("ownerId").lean();
  if (!feed || feed.ownerId.toString() !== requesterId) {
    throw new ApiError("Feed not found.", 404, "not_found");
  }
  const update: Record<string, unknown> = {};
  if (patch.name !== undefined) update.name = patch.name;
  if (patch.description !== undefined) update.description = patch.description;
  if (patch.rules !== undefined) update.rules = patch.rules;
  await Feed.updateOne({ _id: feedId }, { $set: update });
  publish({ type: "feed.updated", entity: "feed", entityId: feedId, actorId: requesterId, occurredAt: new Date().toISOString() });
  return getFeed(feedId, requesterId);
}

export async function deleteFeed(feedId: string, requesterId: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(feedId)) throw new ApiError("Feed not found.", 404, "not_found");
  const feed = await Feed.findById(feedId).select("ownerId").lean();
  if (!feed || feed.ownerId.toString() !== requesterId) {
    throw new ApiError("Feed not found.", 404, "not_found");
  }
  await Feed.deleteOne({ _id: feedId });
  await FeedLike.deleteMany({ feedId });
  await User.updateMany({ pinnedFeedIds: feedId }, { $pull: { pinnedFeedIds: feedId } });
  publish({ type: "feed.deleted", entity: "feed", entityId: feedId, actorId: requesterId, occurredAt: new Date().toISOString() });
  return { deleted: true };
}

export async function togglePinFeed(feedId: string, viewerId: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(feedId)) throw new ApiError("Feed not found.", 404, "not_found");
  const feed = await Feed.exists({ _id: feedId });
  if (!feed) throw new ApiError("Feed not found.", 404, "not_found");
  const viewer = await getUserById(viewerId);
  const pinned = viewer?.pinnedFeedIds?.some((id) => id.toString() === feedId);
  if (pinned) {
    await User.updateOne({ _id: viewerId }, { $pull: { pinnedFeedIds: feedId } });
    return { pinned: false };
  }
  await User.updateOne({ _id: viewerId }, { $addToSet: { pinnedFeedIds: feedId } });
  publish({ type: "feed.pinned", entity: "feed", entityId: feedId, actorId: viewerId, occurredAt: new Date().toISOString() });
  return { pinned: true };
}

/**
 * Toggle a feed endorsement (issue #12). Mirrors toggleLike: unique
 * {userId, feedId} row + atomic $inc/$dec on the denormalized counter
 * (floored at 0). Self-likes are allowed and never notify, matching the
 * post self-like convention.
 */
export async function toggleFeedLike(feedId: string, userId: string) {
  await connectDB();
  if (!Types.ObjectId.isValid(feedId)) throw new ApiError("Feed not found.", 404, "not_found");
  const feed = await Feed.findById(feedId).select("likeCount").lean();
  if (!feed) throw new ApiError("Feed not found.", 404, "not_found");
  const existing = await FeedLike.findOne({ userId, feedId });
  if (existing) {
    await FeedLike.deleteOne({ _id: existing._id });
    const updated = await Feed.findOneAndUpdate(
      { _id: feedId, likeCount: { $gt: 0 } },
      { $inc: { likeCount: -1 } },
      { new: true },
    )
      .select("likeCount")
      .lean();
    const likeCount = updated ? updated.likeCount : 0;
    publish({ type: "feed.unliked", entity: "feed", entityId: feedId, actorId: userId, occurredAt: new Date().toISOString() });
    return { liked: false, likeCount };
  }
  await FeedLike.create({ userId, feedId });
  const updated = await Feed.findByIdAndUpdate(feedId, { $inc: { likeCount: 1 } }, { new: true })
    .select("likeCount")
    .lean();
  publish({ type: "feed.liked", entity: "feed", entityId: feedId, actorId: userId, occurredAt: new Date().toISOString() });
  return { liked: true, likeCount: updated?.likeCount ?? feed.likeCount + 1 };
}

/**
 * "Top feeds this week": feeds ranked by endorsements cast in the last 7
 * days (FeedLike timestamps), tie-broken by all-time likeCount then recency.
 * Deleted feeds drop out because the join only matches live Feed rows.
 */
export async function getTopFeeds(viewerId: string, limitRaw: string | null) {
  await connectDB();
  const limit = clampLimit(limitRaw, 5);
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const recent = await FeedLike.find({ createdAt: { $gte: since } })
    .select("feedId")
    .lean();
  const counts = new Map<string, number>();
  for (const r of recent) {
    const key = r.feedId.toString();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  if (counts.size === 0) return [];
  const feeds = (await Feed.find({ _id: { $in: [...counts.keys()] } })
    .select("name description rules likeCount ownerId createdAt")
    .lean()) as unknown as LeanFeed[];
  const owners = await loadUsersById(feeds.map((f) => f.ownerId));
  const likedByMe = await loadViewerFeedLikes(viewerId, feeds.map((f) => f._id));
  return feeds
    .map((f) => ({
      feed: f,
      recentLikes: counts.get(f._id.toString()) ?? 0,
    }))
    .sort(
      (a, b) =>
        b.recentLikes - a.recentLikes ||
        b.feed.likeCount - a.feed.likeCount ||
        b.feed.createdAt.getTime() - a.feed.createdAt.getTime(),
    )
    .slice(0, limit)
    .map(({ feed, recentLikes }) => ({
      ...serializeFeed(feed, owners.get(feed.ownerId.toString()) ?? null, likedByMe.has(feed._id.toString())),
      mine: feed.ownerId.toString() === viewerId,
      recentLikes,
    }));
}

export async function getPinnedFeeds(viewerId: string) {
  await connectDB();
  const viewer = await getUserById(viewerId);
  const ids = viewer?.pinnedFeedIds ?? [];
  if (ids.length === 0) return [];
  const feeds = (await Feed.find({ _id: { $in: ids } })
    .select("name description rules likeCount ownerId createdAt")
    .lean()) as unknown as LeanFeed[];
  const owners = await loadUsersById(feeds.map((f) => f.ownerId));
  const likedByMe = await loadViewerFeedLikes(viewerId, feeds.map((f) => f._id));
  const byId = new Map(feeds.map((f) => [f._id.toString(), f]));
  return ids
    .map((id) => byId.get(id.toString()))
    .filter(Boolean)
    .map((f) =>
      serializeFeed(
        f as LeanFeed,
        owners.get((f as LeanFeed).ownerId.toString()) ?? null,
        likedByMe.has((f as LeanFeed)._id.toString()),
      ),
    );
}

export async function getTrends(limitRaw: string | null) {
  await connectDB();
  const limit = clampLimit(limitRaw, 6);
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const posts = await Post.find({ deletedAt: null, createdAt: { $gte: since } })
    .select("text")
    .limit(500)
    .lean();
  const counts = new Map<string, number>();
  for (const p of posts) {
    const tags = p.text.match(/#[\p{L}\p{N}_]+/gu) ?? [];
    for (const t of tags) {
      const key = t.toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([tag, count]) => ({ tag, count }));
}

export async function getRepostAuthors(postIds: Types.ObjectId[]) {
  await connectDB();
  if (postIds.length === 0) return new Map<string, string[]>();
  const reposts = await Repost.find({ postId: { $in: postIds } })
    .sort({ createdAt: -1 })
    .select("postId userId")
    .lean();
  const users = await loadUsersById(reposts.map((r) => r.userId));
  const map = new Map<string, string[]>();
  for (const r of reposts) {
    const key = r.postId.toString();
    const name = users.get(r.userId.toString())?.displayName;
    if (!name) continue;
    const arr = map.get(key) ?? [];
    if (arr.length < 3) arr.push(name);
    map.set(key, arr);
  }
  return map;
}
