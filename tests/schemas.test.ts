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
import { publicUser, meUser, serializePost } from "../src/lib/serialize";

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

describe("bookmark serialization stays private (issue #2)", () => {
  const fakePost = {
    _id: { toString: () => "507f1f77bcf86cd799439012" },
    text: "saved for later",
    authorId: { toString: () => "507f1f77bcf86cd799439011" },
    replyToId: null,
    quoteOfId: null,
    imageUrl: null,
    imageAlt: "",
    likesCount: 4,
    repostsCount: 1,
    repliesCount: 2,
    viewsCount: 9,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  } as never;

  it("exposes bookmarkedByMe to the owner viewer only via the viewer flag", () => {
    const mine = serializePost(fakePost, null, { liked: false, reposted: false, bookmarked: true });
    assert.equal(mine.bookmarkedByMe, true);
    const theirs = serializePost(fakePost, null, { liked: false, reposted: false });
    assert.equal(theirs.bookmarkedByMe, false);
  });

  it("never exposes a public bookmark count", () => {
    const out = serializePost(fakePost, null, { liked: true, reposted: true, bookmarked: true });
    assert.equal("bookmarksCount" in out, false);
    assert.equal("bookmarkCount" in out, false);
  });
});
