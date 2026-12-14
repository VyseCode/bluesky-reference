import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { User, Like, Repost, Bookmark, type PostDoc } from "@/lib/models";
import { publicUser, serializePost, type PublicUser, type SerializedPost } from "@/lib/serialize";

export async function loadUsersById(ids: Types.ObjectId[]): Promise<Map<string, PublicUser>> {
  await connectDB();
  const unique = [...new Map(ids.map((id) => [id.toString(), id])).values()];
  if (unique.length === 0) return new Map();
  const docs = await User.find({ _id: { $in: unique } })
    .select("handle displayName bio avatarColor bannerColor followersCount followingCount postsCount createdAt")
    .lean();
  const map = new Map<string, PublicUser>();
  for (const d of docs) map.set(d._id.toString(), publicUser(d as never));
  return map;
}

export type ViewerReactions = { liked: boolean; reposted: boolean; bookmarked: boolean };

export async function loadViewerReactions(
  viewerId: string | null,
  postIds: Types.ObjectId[],
): Promise<Map<string, ViewerReactions>> {
  const blank = (): ViewerReactions => ({ liked: false, reposted: false, bookmarked: false });
  const map = new Map<string, ViewerReactions>();
  for (const id of postIds) map.set(id.toString(), blank());
  if (!viewerId || postIds.length === 0) return map;
  await connectDB();
  const [likes, reposts, bookmarks] = await Promise.all([
    Like.find({ userId: viewerId, postId: { $in: postIds } }).select("postId").lean(),
    Repost.find({ userId: viewerId, postId: { $in: postIds } }).select("postId").lean(),
    Bookmark.find({ userId: viewerId, postId: { $in: postIds } }).select("postId").lean(),
  ]);
  for (const l of likes) {
    const key = l.postId.toString();
    map.set(key, { ...(map.get(key) ?? blank()), liked: true });
  }
  for (const r of reposts) {
    const key = r.postId.toString();
    map.set(key, { ...(map.get(key) ?? blank()), reposted: true });
  }
  for (const b of bookmarks) {
    const key = b.postId.toString();
    map.set(key, { ...(map.get(key) ?? blank()), bookmarked: true });
  }
  return map;
}

type LeanPost = PostDoc & { _id: Types.ObjectId };

export async function hydratePosts(
  posts: LeanPost[],
  viewerId: string | null,
): Promise<SerializedPost[]> {
  if (posts.length === 0) return [];
  const authorIds = posts.map((p) => p.authorId);
  const quoteIds = posts
    .map((p) => p.quoteOfId)
    .filter((id): id is Types.ObjectId => Boolean(id));
  const allIds = [...authorIds, ...quoteIds, ...posts.map((p) => p._id)];

  const [authors, reactions] = await Promise.all([
    loadUsersById(allIds),
    loadViewerReactions(viewerId, posts.map((p) => p._id)),
  ]);

  // One batched fetch for quoted originals (authors already in the same map).
  let quoteMap = new Map<string, LeanPost>();
  if (quoteIds.length > 0) {
    await connectDB();
    const { Post } = await import("@/lib/models");
    const quotes = (await Post.find({ _id: { $in: quoteIds }, deletedAt: null })
      .select("authorId text replyToId quoteOfId imageUrl imageAlt likesCount repostsCount repliesCount viewsCount createdAt")
      .lean()) as unknown as LeanPost[];
    quoteMap = new Map(quotes.map((q) => [q._id.toString(), q]));
  }

  return posts.map((post) => {
    const author = authors.get(post.authorId.toString()) ?? null;
    const reaction = reactions.get(post._id.toString()) ?? { liked: false, reposted: false, bookmarked: false };
    let quote: SerializedPost | null = null;
    if (post.quoteOfId) {
      const q = quoteMap.get(post.quoteOfId.toString());
      if (q) {
        quote = serializePost(
          q,
          authors.get(q.authorId.toString()) ?? null,
          { liked: false, reposted: false },
          null,
        );
      }
    }
    return serializePost(post, author, reaction, quote);
  });
}
