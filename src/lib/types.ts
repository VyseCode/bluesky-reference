export type PublicUser = {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarColor: string;
  bannerColor: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  createdAt: string;
};

export type MeUser = PublicUser & {
  email: string;
  mutedIds: string[];
  blockedIds: string[];
  pinnedFeedIds: string[];
  prefs: {
    notifyOnLike: boolean;
    notifyOnReply: boolean;
    notifyOnRepost: boolean;
    notifyOnFollow: boolean;
  };
};

export type SerializedPost = {
  id: string;
  text: string;
  author: PublicUser | null;
  replyToId: string | null;
  quoteOfId: string | null;
  quote: SerializedPost | null;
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

export type FeedRules = {
  keywords: string[];
  keywordMode: "any" | "all";
  includeFollowed: boolean;
  minLikes: number;
  sort: "new" | "top";
};

export type Feed = {
  id: string;
  name: string;
  description: string;
  rules: FeedRules;
  likeCount: number;
  likedByMe?: boolean;
  owner: PublicUser | null;
  mine?: boolean;
  pinned?: boolean;
  createdAt: string;
};

export type StarterPack = {
  id: string;
  name: string;
  description: string;
  owner: PublicUser | null;
  members: PublicUser[];
  memberCount: number;
  likeCount?: number;
  likedByMe?: boolean;
  mine?: boolean;
  alreadyFollowing?: number;
  createdAt: string;
};

export type ModList = {
  id: string;
  name: string;
  description: string;
  type: "mute" | "block";
  members: PublicUser[];
  memberCount: number;
  createdAt: string;
};

export type AppNotification = {
  id: string;
  type: "like" | "reply" | "repost" | "follow" | "quote";
  actor: PublicUser | null;
  postId: string | null;
  read: boolean;
  createdAt: string;
};

export type Paged<T> = { items: T[]; nextCursor: string | null };

export type Analytics = {
  postId: string;
  totals: { likes: number; reposts: number; replies: number; views: number };
  buckets: { label: string; likes: number; reposts: number; replies: number }[];
};
