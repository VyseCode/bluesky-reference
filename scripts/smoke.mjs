const BASE = process.env.BASE_URL || "http://127.0.0.1:4008";

let cookie = "";
let passed = 0;

function assert(cond, label, extra = "") {
  if (!cond) {
    console.error(`FAIL: ${label} ${extra}`);
    process.exit(1);
  }
  passed += 1;
  console.log(`ok ${passed} - ${label}`);
}

async function req(method, path, body, useCookie = true) {
  const headers = { "Content-Type": "application/json" };
  if (useCookie && cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) {
    const m = setCookie.match(/atmos_session=([^;]*)/);
    if (m) cookie = `atmos_session=${m[1]}`;
  }
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

function assertNoLeak(text, label) {
  assert(!text.includes("passwordHash"), `${label}: no passwordHash leak`);
  assert(!text.includes("$2"), `${label}: no bcrypt hash leak`);
  assert(!text.includes("JWT_SECRET"), `${label}: no secret leak`);
}

async function main() {
  // Health
  let r = await req("GET", "/api/health", undefined, false);
  assert(r.status === 200 && r.json?.data?.status === "ok", "health 200");

  // Unauthenticated /me returns null user (200)
  r = await req("GET", "/api/auth/me", undefined, false);
  assert(r.status === 200 && r.json?.data?.user === null, "me unauthenticated -> null user");

  // Wrong password 401
  r = await req("POST", "/api/auth/login", { email: "maya@atmos.test", password: "wrong-password" }, false);
  assert(r.status === 401, "wrong password 401", `got ${r.status}`);

  // Login maya
  r = await req("POST", "/api/auth/login", { email: "maya@atmos.test", password: "Demo1234!" }, false);
  assert(r.status === 200 && r.json?.data?.user?.handle === "maya.atmos.test", "login maya 200");
  assertNoLeak(r.text, "login");
  const mayaId = r.json.data.user.id;

  // Register duplicate email 409
  r = await req("POST", "/api/auth/register", {
    email: "maya@atmos.test",
    password: "Demo1234!",
    handle: "maya2.atmos.test",
    displayName: "Copy",
  }, false);
  assert(r.status === 409, "duplicate email 409", `got ${r.status}`);

  // Weak password 400
  r = await req("POST", "/api/auth/register", {
    email: "weak@atmos.test",
    password: "short",
    handle: "weak.atmos.test",
    displayName: "Weak",
  }, false);
  assert(r.status === 400, "weak password 400", `got ${r.status}`);

  // Timeline following
  r = await req("GET", "/api/timeline?feed=following&limit=5");
  assert(r.status === 200 && Array.isArray(r.json.data.items), "following timeline 200");
  assert(r.json.data.items.length > 0, "following timeline non-empty");
  const firstPost = r.json.data.items[0];
  assert(firstPost.author && firstPost.author.handle, "post has author");

  // Discover
  r = await req("GET", "/api/timeline?feed=discover&limit=5");
  assert(r.status === 200 && r.json.data.items.length > 0, "discover timeline non-empty");

  // Create post
  const stamp = Date.now();
  r = await req("POST", "/api/posts", { text: `Smoke post ${stamp} #smoke`, clientMutationId: `smoke-${stamp}` });
  assert(r.status === 201 && r.json.data.post.text.includes("Smoke post"), "create post 201", `got ${r.status} ${r.text}`);
  const myPostId = r.json.data.post.id;

  // Empty post 400
  r = await req("POST", "/api/posts", { text: "   " });
  assert(r.status === 400, "empty post 400");

  // Like + unlike
  r = await req("POST", `/api/posts/${myPostId}/like`);
  assert(r.status === 200 && r.json.data.liked === true, "like post");
  r = await req("POST", `/api/posts/${myPostId}/like`);
  assert(r.status === 200 && r.json.data.liked === false, "unlike post");

  // Repost + unrepost
  r = await req("POST", `/api/posts/${myPostId}/repost`);
  assert(r.status === 200 && r.json.data.reposted === true, "repost post");
  r = await req("POST", `/api/posts/${myPostId}/repost`);
  assert(r.status === 200 && r.json.data.reposted === false, "unrepost post");

  // Reply
  r = await req("POST", "/api/posts", { text: "Smoke reply", replyToId: myPostId });
  assert(r.status === 201, "create reply 201");
  const replyId = r.json.data.post.id;

  // Post detail + replies
  r = await req("GET", `/api/posts/${myPostId}`);
  assert(r.status === 200 && r.json.data.post.id === myPostId, "get post detail");
  r = await req("GET", `/api/posts/${myPostId}/replies`);
  assert(r.status === 200 && r.json.data.items.some((p) => p.id === replyId), "reply appears in thread");

  // Analytics
  r = await req("GET", `/api/posts/${myPostId}/analytics`);
  assert(r.status === 200 && r.json.data.analytics.totals, "analytics 200");
  assert(Array.isArray(r.json.data.analytics.buckets) && r.json.data.analytics.buckets.length === 8, "analytics buckets");

  // Quote post
  r = await req("POST", "/api/posts", { text: "Quoting myself for the smoke test", quoteOfId: myPostId });
  assert(r.status === 201 && r.json.data.post.quoteOfId === myPostId, "quote post 201");
  const quoteId = r.json.data.post.id;

  // Delete someone else's post -> 404 (ownership hiding). Use firstPost if not mine.
  if (firstPost.author.id !== mayaId) {
    r = await req("DELETE", `/api/posts/${firstPost.id}`);
    assert(r.status === 404, "delete other's post 404 (hidden)", `got ${r.status}`);
  }

  // Delete own quote post
  r = await req("DELETE", `/api/posts/${quoteId}`);
  assert(r.status === 200, "delete own post 200");
  r = await req("GET", `/api/posts/${quoteId}`);
  assert(r.status === 404, "deleted post 404");

  // Custom feed create + preview + pin + posts
  r = await req("POST", "/api/feeds/preview", {
    rules: { keywords: ["photography"], keywordMode: "any", includeFollowed: false, minLikes: 0, sort: "new" },
    limit: 5,
  });
  assert(r.status === 200 && Array.isArray(r.json.data.items), "feed preview 200");

  r = await req("POST", "/api/feeds", {
    name: `Smoke feed ${stamp}`,
    description: "Created by smoke test",
    rules: { keywords: ["photography", "film"], keywordMode: "any", includeFollowed: false, minLikes: 0, sort: "new" },
  });
  assert(r.status === 201, "create custom feed 201", `got ${r.status} ${r.text}`);
  const feedId = r.json.data.feed.id;

  r = await req("GET", `/api/feeds/${feedId}/posts?limit=5`);
  assert(r.status === 200 && Array.isArray(r.json.data.items), "custom feed posts 200");

  r = await req("POST", `/api/feeds/${feedId}/pin`);
  assert(r.status === 200 && r.json.data.pinned === true, "pin feed");
  r = await req("POST", `/api/feeds/${feedId}/pin`);
  assert(r.status === 200 && r.json.data.pinned === false, "unpin feed");

  // Feed likes (issue #12): toggle, count moves, likedByMe hydrates, top ranking.
  r = await req("POST", `/api/feeds/${feedId}/like`);
  assert(r.status === 200 && r.json.data.liked === true && r.json.data.likeCount === 1, "like feed", `got ${r.status} ${r.text}`);
  r = await req("GET", `/api/feeds/${feedId}`);
  assert(r.json.data.feed.likedByMe === true && r.json.data.feed.likeCount === 1, "feed detail shows likedByMe + count");
  r = await req("GET", "/api/feeds/top?limit=5");
  assert(r.status === 200 && Array.isArray(r.json.data.feeds), "top feeds 200");
  assert(r.json.data.feeds.some((f) => f.id === feedId && f.recentLikes >= 1), "liked feed appears in top feeds this week");
  r = await req("POST", `/api/feeds/${feedId}/like`);
  assert(r.status === 200 && r.json.data.liked === false && r.json.data.likeCount === 0, "unlike feed (count floored at 0)");
  r = await req("POST", "/api/feeds/507f1f77bcf86cd799439099/like");
  assert(r.status === 404, "like missing feed 404", `got ${r.status}`);

  // Starter-pack likes (issue #12): toggle + hydrated state on list.
  r = await req("GET", "/api/starter-packs");
  const packForLike = r.json.data.packs[0];
  const packBefore = packForLike.likeCount ?? 0;
  const packWasLiked = Boolean(packForLike.likedByMe);
  r = await req("POST", `/api/starter-packs/${packForLike.id}/like`);
  assert(r.status === 200 && typeof r.json.data.liked === "boolean", "toggle starter pack like");
  assert(r.json.data.likeCount === packBefore + (packWasLiked ? -1 : 1), "pack likeCount moves by one");
  r = await req("POST", `/api/starter-packs/${packForLike.id}/like`);
  assert(r.status === 200 && r.json.data.likeCount === packBefore, "pack like toggles back");

  // Feed with no rules 400
  r = await req("POST", "/api/feeds", {
    name: "Empty rules",
    description: "",
    rules: { keywords: [], keywordMode: "any", includeFollowed: false, minLikes: 0, sort: "new" },
  });
  assert(r.status === 400, "feed without rules 400");

  // Starter packs: list, follow-all
  r = await req("GET", "/api/starter-packs");
  assert(r.status === 200 && r.json.data.packs.length >= 2, "starter packs listed");
  const pack = r.json.data.packs.find((p) => p.name.includes("photographers")) || r.json.data.packs[0];
  r = await req("POST", `/api/starter-packs/${pack.id}/follow-all`);
  assert(r.status === 200 && typeof r.json.data.followed === "number", "starter pack follow-all 200", `got ${r.status} ${r.text}`);
  console.log(`  follow-all result: followed=${r.json.data.followed} skipped=${r.json.data.skipped} total=${r.json.data.total}`);

  // Moderation: mute effect on discover
  r = await req("GET", "/api/timeline?feed=discover&limit=50");
  const beforeAuthors = new Set(r.json.data.items.map((p) => p.author?.handle));
  const target = [...beforeAuthors].find((h) => h && h !== "maya.atmos.test");
  assert(Boolean(target), "found a discover author to mute");
  r = await req("POST", `/api/users/${encodeURIComponent(target)}/mute`);
  assert(r.status === 200 && r.json.data.muted === true, "mute user");
  r = await req("GET", "/api/timeline?feed=discover&limit=50");
  const afterAuthors = new Set(r.json.data.items.map((p) => p.author?.handle));
  assert(!afterAuthors.has(target), `muted author ${target} gone from discover`);
  r = await req("POST", `/api/users/${encodeURIComponent(target)}/mute`);
  assert(r.status === 200 && r.json.data.muted === false, "unmute user");

  // Moderation list create + add member
  r = await req("POST", "/api/lists", { name: `Smoke list ${stamp}`, description: "smoke", type: "mute" });
  assert(r.status === 201, "create mod list 201");
  const listId = r.json.data.list.id;
  r = await req("POST", `/api/lists/${listId}/members`, { handle: target });
  assert(r.status === 200 && r.json.data.list.memberCount === 1, "add list member");
  r = await req("DELETE", `/api/lists/${listId}/members`, { handle: target });
  assert(r.status === 200 && r.json.data.list.memberCount === 0, "remove list member");
  r = await req("DELETE", `/api/lists/${listId}`);
  assert(r.status === 200, "delete mod list");

  // Search people + posts + did-you-mean
  r = await req("GET", "/api/search?q=maya&type=people");
  assert(r.status === 200 && r.json.data.items.length > 0, "search people");
  r = await req("GET", "/api/search?q=photography&type=posts");
  assert(r.status === 200 && r.json.data.items.length > 0, "search posts");
  r = await req("GET", "/api/search?q=myya&type=people");
  assert(r.status === 200, "search typo 200");
  assert(Array.isArray(r.json.data.suggestions), "search returns suggestions array");
  console.log(`  did-you-mean for 'myya': ${JSON.stringify(r.json.data.suggestions)}`);
  r = await req("GET", "/api/search?q=.*&type=posts");
  assert(r.status === 200, "regex injection search handled");

  // Profile + follow toggle
  r = await req("GET", "/api/users/leo.atmos.test");
  assert(r.status === 200 && r.json.data.profile.user.handle === "leo.atmos.test", "get profile");
  r = await req("GET", "/api/users/leo.atmos.test/posts?tab=posts&limit=3");
  assert(r.status === 200 && Array.isArray(r.json.data.items), "profile posts");

  // Notifications
  r = await req("GET", "/api/notifications?limit=5");
  assert(r.status === 200 && Array.isArray(r.json.data.items), "notifications list");
  r = await req("GET", "/api/notifications/unread-count");
  assert(r.status === 200 && typeof r.json.data.count === "number", "unread count");
  r = await req("POST", "/api/notifications/read-all");
  assert(r.status === 200, "mark all read");

  // Trends + suggestions
  r = await req("GET", "/api/trends?limit=5");
  assert(r.status === 200 && Array.isArray(r.json.data.trends), "trends");
  r = await req("GET", "/api/suggestions?limit=3");
  assert(r.status === 200 && Array.isArray(r.json.data.suggestions), "suggestions");

  // Settings patch: locked field 400, valid patch 200
  r = await req("PATCH", "/api/users/me", { handle: "evil.atmos.test" });
  assert(r.status === 400, "locked field patch 400", `got ${r.status}`);
  r = await req("PATCH", "/api/users/me", { bio: "Smoke bio" });
  assert(r.status === 200 && r.json.data.user.bio === "Smoke bio", "update bio 200");

  // Unauthenticated mutation 401
  const savedCookie = cookie;
  cookie = "";
  r = await req("POST", "/api/posts", { text: "should fail" }, false);
  assert(r.status === 401, "unauthenticated post 401");
  cookie = savedCookie;

  // Cleanup: delete smoke feed + smoke post
  r = await req("DELETE", `/api/feeds/${feedId}`);
  assert(r.status === 200, "delete smoke feed");
  r = await req("DELETE", `/api/posts/${myPostId}`);
  assert(r.status === 200, "delete smoke post");

  // Logout then reuse -> /me null
  r = await req("POST", "/api/auth/logout");
  assert(r.status === 200, "logout 200");
  r = await req("GET", "/api/auth/me");
  assert(r.status === 200 && r.json.data.user === null, "me null after logout");

  console.log(`\nSMOKE PASSED: ${passed} assertions`);
}

main().catch((err) => {
  console.error("Smoke crashed:", err);
  process.exit(1);
});
