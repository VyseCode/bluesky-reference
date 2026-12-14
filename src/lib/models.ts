import { models, model, Schema, type InferSchemaType, type Model } from "mongoose";

const userSchema = new Schema(
  {
    seedKey: { type: String, unique: true, sparse: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    handle: { type: String, required: true, unique: true, lowercase: true, trim: true },
    displayName: { type: String, required: true, trim: true, maxlength: 50 },
    bio: { type: String, default: "", trim: true, maxlength: 160 },
    avatarColor: { type: String, default: "#0085ff" },
    bannerColor: { type: String, default: "#7dd3fc" },
    followersCount: { type: Number, default: 0, min: 0 },
    followingCount: { type: Number, default: 0, min: 0 },
    postsCount: { type: Number, default: 0, min: 0 },
    mutedIds: { type: [Schema.Types.ObjectId], default: [] },
    blockedIds: { type: [Schema.Types.ObjectId], default: [] },
    pinnedFeedIds: { type: [Schema.Types.ObjectId], default: [] },
    prefs: {
      notifyOnLike: { type: Boolean, default: true },
      notifyOnReply: { type: Boolean, default: true },
      notifyOnRepost: { type: Boolean, default: true },
      notifyOnFollow: { type: Boolean, default: true },
    },
  },
  { timestamps: true, strict: true },
);
export type UserDoc = InferSchemaType<typeof userSchema>;
export const User = (models.User as Model<UserDoc>) ?? model<UserDoc>("User", userSchema);

const postSchema = new Schema(
  {
    seedKey: { type: String, unique: true, sparse: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true, trim: true, maxlength: 300 },
    replyToId: { type: Schema.Types.ObjectId, ref: "Post", default: null },
    quoteOfId: { type: Schema.Types.ObjectId, ref: "Post", default: null },
    imageUrl: { type: String, default: null, maxlength: 500 },
    imageAlt: { type: String, default: "", maxlength: 200 },
    likesCount: { type: Number, default: 0, min: 0 },
    repostsCount: { type: Number, default: 0, min: 0 },
    repliesCount: { type: Number, default: 0, min: 0 },
    viewsCount: { type: Number, default: 0, min: 0 },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, strict: true },
);
postSchema.index({ authorId: 1, createdAt: -1, _id: -1 });
postSchema.index({ createdAt: -1, _id: -1 });
postSchema.index({ replyToId: 1, createdAt: 1, _id: 1 });
postSchema.index({ deletedAt: 1, createdAt: -1, _id: -1 });
export type PostDoc = InferSchemaType<typeof postSchema>;
export const Post = (models.Post as Model<PostDoc>) ?? model<PostDoc>("Post", postSchema);

const followSchema = new Schema(
  {
    seedKey: { type: String, unique: true, sparse: true },
    followerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    followingId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, strict: true },
);
followSchema.index({ followerId: 1, followingId: 1 }, { unique: true });
followSchema.index({ followingId: 1, createdAt: -1, _id: -1 });
followSchema.index({ followerId: 1, createdAt: -1, _id: -1 });
export type FollowDoc = InferSchemaType<typeof followSchema>;
export const Follow = (models.Follow as Model<FollowDoc>) ?? model<FollowDoc>("Follow", followSchema);

const likeSchema = new Schema(
  {
    seedKey: { type: String, unique: true, sparse: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
  },
  { timestamps: true, strict: true },
);
likeSchema.index({ userId: 1, postId: 1 }, { unique: true });
likeSchema.index({ postId: 1, createdAt: -1 });
likeSchema.index({ userId: 1, createdAt: -1, _id: -1 });
export type LikeDoc = InferSchemaType<typeof likeSchema>;
export const Like = (models.Like as Model<LikeDoc>) ?? model<LikeDoc>("Like", likeSchema);

const repostSchema = new Schema(
  {
    seedKey: { type: String, unique: true, sparse: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
  },
  { timestamps: true, strict: true },
);
repostSchema.index({ userId: 1, postId: 1 }, { unique: true });
repostSchema.index({ postId: 1, createdAt: -1 });
repostSchema.index({ userId: 1, createdAt: -1, _id: -1 });
export type RepostDoc = InferSchemaType<typeof repostSchema>;
export const Repost = (models.Repost as Model<RepostDoc>) ?? model<RepostDoc>("Repost", repostSchema);

const feedSchema = new Schema(
  {
    seedKey: { type: String, unique: true, sparse: true },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    description: { type: String, default: "", trim: true, maxlength: 200 },
    rules: {
      keywords: { type: [String], default: [] },
      keywordMode: { type: String, enum: ["any", "all"], default: "any" },
      includeFollowed: { type: Boolean, default: false },
      minLikes: { type: Number, default: 0, min: 0, max: 100000 },
      sort: { type: String, enum: ["new", "top"], default: "new" },
    },
    likeCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true, strict: true },
);
feedSchema.index({ ownerId: 1, createdAt: -1, _id: -1 });
feedSchema.index({ likeCount: -1, createdAt: -1, _id: -1 });
export type FeedDoc = InferSchemaType<typeof feedSchema>;
export const Feed = (models.Feed as Model<FeedDoc>) ?? model<FeedDoc>("Feed", feedSchema);

// Feed endorsements (issue #12). Mirrors Like; `likeCount` on Feed is the
// denormalized counter, kept in sync by the toggle service. Timestamps power
// the "top feeds this week" ranking.
const feedLikeSchema = new Schema(
  {
    seedKey: { type: String, unique: true, sparse: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    feedId: { type: Schema.Types.ObjectId, ref: "Feed", required: true },
  },
  { timestamps: true, strict: true },
);
feedLikeSchema.index({ userId: 1, feedId: 1 }, { unique: true });
feedLikeSchema.index({ feedId: 1, createdAt: -1 });
feedLikeSchema.index({ createdAt: -1 });
export type FeedLikeDoc = InferSchemaType<typeof feedLikeSchema>;
export const FeedLike =
  (models.FeedLike as Model<FeedLikeDoc>) ?? model<FeedLikeDoc>("FeedLike", feedLikeSchema);

const starterPackSchema = new Schema(
  {
    seedKey: { type: String, unique: true, sparse: true },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, default: "", trim: true, maxlength: 300 },
    memberIds: { type: [Schema.Types.ObjectId], default: [] },
    likeCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true, strict: true },
);
starterPackSchema.index({ ownerId: 1, createdAt: -1, _id: -1 });
starterPackSchema.index({ likeCount: -1, createdAt: -1, _id: -1 });
export type StarterPackDoc = InferSchemaType<typeof starterPackSchema>;
export const StarterPack =
  (models.StarterPack as Model<StarterPackDoc>) ??
  model<StarterPackDoc>("StarterPack", starterPackSchema);

// Starter-pack endorsements (issue #12) — same pattern as FeedLike.
const starterPackLikeSchema = new Schema(
  {
    seedKey: { type: String, unique: true, sparse: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    packId: { type: Schema.Types.ObjectId, ref: "StarterPack", required: true },
  },
  { timestamps: true, strict: true },
);
starterPackLikeSchema.index({ userId: 1, packId: 1 }, { unique: true });
starterPackLikeSchema.index({ packId: 1, createdAt: -1 });
starterPackLikeSchema.index({ createdAt: -1 });
export type StarterPackLikeDoc = InferSchemaType<typeof starterPackLikeSchema>;
export const StarterPackLike =
  (models.StarterPackLike as Model<StarterPackLikeDoc>) ??
  model<StarterPackLikeDoc>("StarterPackLike", starterPackLikeSchema);

const modListSchema = new Schema(
  {
    seedKey: { type: String, unique: true, sparse: true },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, default: "", trim: true, maxlength: 300 },
    type: { type: String, enum: ["mute", "block"], required: true },
    memberIds: { type: [Schema.Types.ObjectId], default: [] },
  },
  { timestamps: true, strict: true },
);
modListSchema.index({ ownerId: 1, createdAt: -1, _id: -1 });
export type ModListDoc = InferSchemaType<typeof modListSchema>;
export const ModList =
  (models.ModList as Model<ModListDoc>) ?? model<ModListDoc>("ModList", modListSchema);

const notificationSchema = new Schema(
  {
    seedKey: { type: String, unique: true, sparse: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: {
      type: String,
      enum: ["like", "reply", "repost", "follow", "quote"],
      required: true,
    },
    postId: { type: Schema.Types.ObjectId, ref: "Post", default: null },
    read: { type: Boolean, default: false },
  },
  { timestamps: true, strict: true },
);
notificationSchema.index({ userId: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ userId: 1, read: 1 });
export type NotificationDoc = InferSchemaType<typeof notificationSchema>;
export const Notification =
  (models.Notification as Model<NotificationDoc>) ??
  model<NotificationDoc>("Notification", notificationSchema);
