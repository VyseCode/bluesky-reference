import type { Types } from "mongoose";
import type { UserDoc, PostDoc, FeedDoc, StarterPackDoc, ModListDoc, NotificationDoc } from "@/lib/models";

type LeanUser = Omit<UserDoc, "_id" | "mutedIds" | "blockedIds" | "pinnedFeedIds"> & {
  _id: Types.ObjectId;
  mutedIds?: Types.ObjectId[];
  blockedIds?: Types.ObjectId[];
  pinnedFeedIds?: Types.ObjectId[];
};

export function publicUser(user: LeanUser) {
  return {
    id: user._id.toString(),
    handle: user.handle,
    displayName: user.displayName,
    bio: user.bio,
    avatarColor: user.avatarColor,
    bannerColor: user.bannerColor,
    followersCount: user.followersCount,
    followingCount: user.followingCount,
    postsCount: user.postsCount,
    createdAt: user.createdAt.toISOString(),
  };
}

export function meUser(user: LeanUser) {
  return {
    ...publicUser(user),
    email: user.email,
    mutedIds: (user.mutedIds ?? []).map((id) => id.toString()),
    blockedIds: (user.blockedIds ?? []).map((id) => id.toString()),
    pinnedFeedIds: (user.pinnedFeedIds ?? []).map((id) => id.toString()),
    prefs: user.prefs,
  };
}

export type PublicUser = ReturnType<typeof publicUser>;

export type SerializedPostShape = {
  id: string;
  text: string;
  author: PublicUser | null;
  replyToId: string | null;
  quoteOfId: string | null;
  quote: SerializedPostShape | null;
  imageUrl: string | null;
  imageAlt: string;
  likesCount: number;
  repostsCount: number;
  repliesCount: number;
  viewsCount: number;
  likedByMe: boolean;
  repostedByMe: boolean;
  createdAt: string;
};

export function serializePost(
  post: PostDoc & { _id: Types.ObjectId },
  author: PublicUser | null,
  viewer: { liked: boolean; reposted: boolean },
  quote: SerializedPostShape | null = null,
): SerializedPostShape {
  return {
    id: post._id.toString(),
    text: post.text,
    author,
    replyToId: post.replyToId ? post.replyToId.toString() : null,
    quoteOfId: post.quoteOfId ? post.quoteOfId.toString() : null,
    quote,
    imageUrl: post.imageUrl ?? null,
    imageAlt: post.imageAlt ?? "",
    likesCount: post.likesCount,
    repostsCount: post.repostsCount,
    repliesCount: post.repliesCount,
    viewsCount: post.viewsCount,
    likedByMe: viewer.liked,
    repostedByMe: viewer.reposted,
    createdAt: post.createdAt.toISOString(),
  };
}

export type SerializedPost = SerializedPostShape;

export function serializeFeed(
  feed: FeedDoc & { _id: Types.ObjectId },
  owner: PublicUser | null,
  likedByMe = false,
) {
  return {
    id: feed._id.toString(),
    name: feed.name,
    description: feed.description,
    rules: feed.rules,
    likeCount: feed.likeCount,
    likedByMe,
    owner,
    createdAt: feed.createdAt.toISOString(),
  };
}

export function serializeStarterPack(
  pack: StarterPackDoc & { _id: Types.ObjectId },
  owner: PublicUser | null,
  members: PublicUser[],
  likedByMe = false,
) {
  return {
    id: pack._id.toString(),
    name: pack.name,
    description: pack.description,
    owner,
    members,
    memberCount: pack.memberIds.length,
    likeCount: pack.likeCount ?? 0,
    likedByMe,
    createdAt: pack.createdAt.toISOString(),
  };
}

export function serializeModList(
  list: ModListDoc & { _id: Types.ObjectId },
  members: PublicUser[],
) {
  return {
    id: list._id.toString(),
    name: list.name,
    description: list.description,
    type: list.type,
    members,
    memberCount: list.memberIds.length,
    createdAt: list.createdAt.toISOString(),
  };
}

export function serializeNotification(
  n: NotificationDoc & { _id: Types.ObjectId },
  actor: PublicUser | null,
) {
  return {
    id: n._id.toString(),
    type: n.type,
    actor,
    postId: n.postId ? n.postId.toString() : null,
    read: n.read,
    createdAt: n.createdAt.toISOString(),
  };
}
