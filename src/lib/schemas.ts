import { z } from "zod";

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id.");

export const handleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9_-]*(\.[a-z0-9][a-z0-9_-]*)+$/,
    "Handle must look like name.atmos.test (letters, numbers, dots, dashes).",
  )
  .max(40);

export const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(120),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72, "Password is too long."),
    handle: handleSchema,
    displayName: z.string().trim().min(1, "Display name is required.").max(50),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Enter a valid email address."),
    password: z.string().min(1, "Password is required."),
  })
  .strict();

export const createPostSchema = z
  .object({
    text: z.string().trim().min(1, "Post text is required.").max(300, "Posts are limited to 300 characters."),
    replyToId: objectId.optional(),
    quoteOfId: objectId.optional(),
    imageUrl: z.string().trim().url("Image URL must be a valid URL.").max(500).optional(),
    imageAlt: z.string().trim().max(200).optional(),
    clientMutationId: z.string().max(80).optional(),
  })
  .strict();

export const feedRulesSchema = z
  .object({
    keywords: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
    keywordMode: z.enum(["any", "all"]).default("any"),
    includeFollowed: z.boolean().default(false),
    minLikes: z.number().int().min(0).max(100000).default(0),
    sort: z.enum(["new", "top"]).default("new"),
  })
  .strict();

export const createFeedSchema = z
  .object({
    name: z.string().trim().min(1, "Feed name is required.").max(40),
    description: z.string().trim().max(200).default(""),
    rules: feedRulesSchema,
  })
  .strict()
  .refine(
    (v) =>
      v.rules.keywords.length > 0 || v.rules.includeFollowed || v.rules.minLikes > 0,
    "Add at least one rule: a keyword, followed accounts, or a minimum like count.",
  );

export const updateFeedSchema = z
  .object({
    name: z.string().trim().min(1).max(40).optional(),
    description: z.string().trim().max(200).optional(),
    rules: feedRulesSchema.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");

export const feedPreviewSchema = z
  .object({
    rules: feedRulesSchema,
    limit: z.coerce.number().int().min(1).max(50).optional(),
  })
  .strict()
  .refine(
    (v) =>
      v.rules.keywords.length > 0 || v.rules.includeFollowed || v.rules.minLikes > 0,
    "Add at least one rule to preview.",
  );

export const createStarterPackSchema = z
  .object({
    name: z.string().trim().min(1, "Pack name is required.").max(60),
    description: z.string().trim().max(300).default(""),
    memberHandles: z.array(handleSchema).min(1, "Add at least one member.").max(50),
  })
  .strict();

export const createModListSchema = z
  .object({
    name: z.string().trim().min(1, "List name is required.").max(60),
    description: z.string().trim().max(300).default(""),
    type: z.enum(["mute", "block"]),
  })
  .strict();

export const addListMemberSchema = z
  .object({
    handle: handleSchema,
  })
  .strict();

export const updateMeSchema = z
  .object({
    displayName: z.string().trim().min(1).max(50).optional(),
    bio: z.string().trim().max(160).optional(),
    bannerColor: z
      .string()
      .regex(/^#[0-9a-f]{6}$/i, "Banner color must be a hex color like #7dd3fc.")
      .optional(),
    prefs: z
      .object({
        notifyOnLike: z.boolean().optional(),
        notifyOnReply: z.boolean().optional(),
        notifyOnRepost: z.boolean().optional(),
        notifyOnFollow: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");

export const timelineQuerySchema = z.object({
  feed: z.enum(["following", "discover"]).default("following"),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().optional(),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().min(2, "Search needs at least 2 characters.").max(100),
  type: z.enum(["people", "posts"]).default("posts"),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().optional(),
});
