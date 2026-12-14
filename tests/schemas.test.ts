import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  registerSchema,
  loginSchema,
  createPostSchema,
  createFeedSchema,
  feedPreviewSchema,
  createStarterPackSchema,
  createModListSchema,
  updateMeSchema,
  handleSchema,
} from "../src/lib/schemas";
import { encodeCursor, decodeCursor, clampLimit, escapeRegex } from "../src/lib/pagination";
import { publicUser, meUser, serializeFeed, serializeStarterPack } from "../src/lib/serialize";

describe("handle schema", () => {
  it("accepts dotted handles", () => {
    assert.equal(handleSchema.parse("maya.atmos.test"), "maya.atmos.test");
    assert.equal(handleSchema.parse("  Leo.Park "), "leo.park");
  });
  it("rejects handles without a dot", () => {
    assert.throws(() => handleSchema.parse("maya"));
  });
  it("rejects spaces and bad chars", () => {
    assert.throws(() => handleSchema.parse("maya chen.atmos.test"));
    assert.throws(() => handleSchema.parse("maya!.atmos.test"));
  });
});

describe("register schema", () => {
  it("accepts a valid payload", () => {
    const v = registerSchema.parse({
      email: "  Maya@Example.TEST ",
      password: "Demo1234!",
      handle: "maya.atmos.test",
      displayName: "Maya Chen",
    });
    assert.equal(v.email, "maya@example.test");
  });
  it("rejects weak passwords", () => {
    assert.throws(() =>
      registerSchema.parse({ email: "a@b.test", password: "short", handle: "a.b.test", displayName: "A" }),
    );
  });
  it("rejects unknown fields (strict)", () => {
    assert.throws(() =>
      registerSchema.parse({
        email: "a@b.test",
        password: "Demo1234!",
        handle: "a.b.test",
        displayName: "A",
        isAdmin: true,
      }),
    );
  });
});

describe("login schema", () => {
  it("accepts valid login", () => {
    assert.equal(loginSchema.parse({ email: "maya@atmos.test", password: "x" }).email, "maya@atmos.test");
  });
  it("rejects bad email", () => {
    assert.throws(() => loginSchema.parse({ email: "nope", password: "x" }));
  });
});

describe("create post schema", () => {
  it("accepts a 300-char post", () => {
    assert.equal(createPostSchema.parse({ text: "x".repeat(300) }).text.length, 300);
  });
  it("rejects 301 chars", () => {
    assert.throws(() => createPostSchema.parse({ text: "x".repeat(301) }));
  });
  it("rejects empty text", () => {
    assert.throws(() => createPostSchema.parse({ text: "   " }));
  });
  it("rejects bad reply id", () => {
    assert.throws(() => createPostSchema.parse({ text: "hi", replyToId: "nope" }));
  });
});

describe("feed schemas", () => {
  it("accepts keyword rules", () => {
    const v = createFeedSchema.parse({
      name: "Photo",
      description: "",
      rules: { keywords: ["film"], keywordMode: "any", includeFollowed: false, minLikes: 0, sort: "new" },
    });
    assert.deepEqual(v.rules.keywords, ["film"]);
  });
  it("rejects feeds with no rules", () => {
    assert.throws(() =>
      createFeedSchema.parse({
        name: "Empty",
        description: "",
        rules: { keywords: [], keywordMode: "any", includeFollowed: false, minLikes: 0, sort: "new" },
      }),
    );
  });
  it("preview requires a rule too", () => {
    assert.throws(() =>
      feedPreviewSchema.parse({
        rules: { keywords: [], keywordMode: "any", includeFollowed: false, minLikes: 0, sort: "new" },
      }),
    );
  });
  it("rejects bad sort enum", () => {
    assert.throws(() =>
      createFeedSchema.parse({
        name: "X",
        description: "",
        rules: { keywords: ["a"], keywordMode: "any", includeFollowed: false, minLikes: 0, sort: "random" },
      }),
    );
  });
});

describe("starter pack + mod list schemas", () => {
  it("accepts a pack with handles", () => {
    const v = createStarterPackSchema.parse({
      name: "Photo",
      description: "",
      memberHandles: ["leo.atmos.test"],
    });
    assert.equal(v.memberHandles.length, 1);
  });
  it("rejects empty pack members", () => {
    assert.throws(() => createStarterPackSchema.parse({ name: "X", description: "", memberHandles: [] }));
  });
  it("accepts mute list, rejects bad type", () => {
    assert.equal(createModListSchema.parse({ name: "L", description: "", type: "mute" }).type, "mute");
    assert.throws(() => createModListSchema.parse({ name: "L", description: "", type: "shadowban" }));
  });
});

describe("updateMe schema locks identity fields", () => {
  it("accepts bio-only patch", () => {
    assert.equal(updateMeSchema.parse({ bio: "hello" }).bio, "hello");
  });
  it("rejects empty patch", () => {
    assert.throws(() => updateMeSchema.parse({}));
  });
  it("rejects handle/email/passwordHash injection", () => {
    assert.throws(() => updateMeSchema.parse({ handle: "evil.atmos.test" }));
    assert.throws(() => updateMeSchema.parse({ email: "evil@test.test" }));
    assert.throws(() => updateMeSchema.parse({ passwordHash: "x" }));
    assert.throws(() => updateMeSchema.parse({ followersCount: 9999 }));
  });
  it("rejects bad banner color", () => {
    assert.throws(() => updateMeSchema.parse({ bannerColor: "blue" }));
  });
});

describe("pagination helpers", () => {
  it("clamps limits", () => {
    assert.equal(clampLimit("500"), 100);
    assert.equal(clampLimit("0"), 1);
    assert.equal(clampLimit(null), 20);
    assert.equal(clampLimit("abc"), 20);
    assert.equal(clampLimit("7"), 7);
  });
  it("cursor round-trips", () => {
    const d = new Date("2026-01-01T00:00:00.000Z");
    const id = "507f1f77bcf86cd799439011";
    const decoded = decodeCursor(encodeCursor(d, id));
    assert.equal(decoded?.id, id);
    assert.equal(decoded?.createdAt.toISOString(), d.toISOString());
  });
  it("rejects tampered cursors", () => {
    assert.throws(() => decodeCursor("!!!not-base64!!!"));
    assert.throws(() => decodeCursor(Buffer.from(JSON.stringify({ c: "x", i: "y" })).toString("base64url")));
  });
  it("escapeRegex neutralizes wildcards", () => {
    assert.equal(escapeRegex(".*"), "\\.\\*");
    assert.equal(escapeRegex("a+b?"), "a\\+b\\?");
  });
});

describe("serialization never leaks secrets", () => {
  const fakeUser = {
    _id: { toString: () => "507f1f77bcf86cd799439011" },
    email: "maya@atmos.test",
    password: "hashed-secret",
    handle: "maya.atmos.test",
    displayName: "Maya Chen",
    bio: "",
    avatarColor: "#0085ff",
    bannerColor: "#7dd3fc",
    followersCount: 3,
    followingCount: 2,
    postsCount: 5,
    mutedIds: [],
    blockedIds: [],
    pinnedFeedIds: [],
    prefs: { notifyOnLike: true, notifyOnReply: true, notifyOnRepost: true, notifyOnFollow: true },
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date(),
  } as never;

  it("publicUser omits password and email", () => {
    const pub = publicUser(fakeUser);
    assert.equal("password" in pub, false);
    assert.equal("email" in pub, false);
    assert.equal(pub.handle, "maya.atmos.test");
  });
  it("meUser includes email but never password", () => {
    const me = meUser(fakeUser);
    assert.equal(me.email, "maya@atmos.test");
    assert.equal("password" in me, false);
  });
});

describe("feed + starter-pack like serialization (issue #12)", () => {
  const fakeFeed = {
    _id: { toString: () => "507f1f77bcf86cd799439013" },
    name: "Photography finds",
    description: "",
    rules: { keywords: ["film"], keywordMode: "any", includeFollowed: false, minLikes: 0, sort: "new" },
    likeCount: 7,
    ownerId: { toString: () => "507f1f77bcf86cd799439011" },
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  } as never;

  it("serializeFeed carries likeCount and likedByMe", () => {
    const liked = serializeFeed(fakeFeed, null, true);
    assert.equal(liked.likeCount, 7);
    assert.equal(liked.likedByMe, true);
    const plain = serializeFeed(fakeFeed, null);
    assert.equal(plain.likedByMe, false);
  });

  it("serializeStarterPack carries likeCount and likedByMe", () => {
    const fakePack = {
      _id: { toString: () => "507f1f77bcf86cd799439014" },
      name: "Indie photographers",
      description: "",
      ownerId: { toString: () => "507f1f77bcf86cd799439011" },
      memberIds: [],
      likeCount: 3,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    } as never;
    const out = serializeStarterPack(fakePack, null, [], true);
    assert.equal(out.likeCount, 3);
    assert.equal(out.likedByMe, true);
    assert.equal(out.memberCount, 0);
  });
});
