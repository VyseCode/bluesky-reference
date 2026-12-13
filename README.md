# Atmos — Bluesky-inspired reference clone

**Atmos** is an independent, fictional microblogging reference implementation inspired by Bluesky web. It is **not affiliated with or endorsed by Bluesky** (or any real product). All brands, people, posts, feeds, and lists are invented demo data; no real logos, artwork, photos, or avatar images are used. Handles look like `name.atmos.test` (simulated domain).

The UI mirrors Bluesky web's anatomy — left nav rail, center feed column with tabs, right search/trends/who-to-follow rail, light theme with a sky-blue accent — built from CSS-variable design tokens and inline SVG icons (no emoji as UI icons; emoji may appear only inside post text).

## Features

### Core loop
- Register with a `name.atmos.test` handle, log in/out (jose JWT in an httpOnly cookie, bcryptjs password hashing)
- Compose posts (300-char limit with character ring), replies, quote posts, optional image URL
- Like/unlike and repost/un-repost with optimistic UI and server reconciliation
- Delete your own posts (ownership-hiding 404 for everyone else's)
- Post detail thread with replies and an atomic views counter

### Feeds
- **Following** timeline (own + followed authors, newest first, cursor pagination)
- **Discover** timeline (engagement-weighted ranking over the last 30 days)
- **Custom feeds**: create/edit/delete rule-based feeds, pin them to your home tab bar, browse others' feeds
- Server-side feed composition from rules (keywords any/all, include followed, minimum likes, newest/top sort)

### Profiles & social graph
- Profile pages with banner color, avatar, bio, counts, and Posts / Replies / Media / Likes tabs
- Follow/unfollow, followers/following lists (blocked accounts hidden)
- Edit profile (display name, bio, banner color) and notification preferences in Settings

### Starter packs & moderation
- Create starter packs from handles; one-click **follow-all** with followed/skipped counts
- Mute and block users (blocking severs follows both ways; blocked profiles 404 for the blocker)
- Moderation lists (mute/block type) — adding a member applies the mute/block immediately, so feeds visibly filter

### Discovery & inbox
- Search people and posts (regex-escaped, length-clamped) with "did you mean" handle suggestions
- Trends (top hashtags) and Who-to-follow suggestions in the right rail
- Notifications for likes, replies, reposts, quotes, and follows, with unread badge and mark-all-read

## Creative enhancements

Beyond the core Bluesky feature set, Atmos adds:

1. **Feed builder with live preview** — compose a custom feed from rules (keywords with any/all matching, include-followed toggle, minimum-likes threshold, newest/top sort) and preview matching posts *before* saving (`POST /api/feeds/preview`). The builder UI renders real `PostCard`s in a live preview pane.
2. **Moderation lists with visible feed effect** — mute/block lists are not just labels: adding a member immediately applies the underlying mute/block, and every timeline (Following, Discover, custom feeds, search) excludes those authors. Removing a member un-applies it. The effect is verifiable in one click.
3. **Starter-pack follow-all with progress accounting** — one click follows every pack member, skipping yourself, already-followed, muted, and blocked accounts, and reports `{ followed, skipped, total }` so the result is auditable.
4. **Post analytics sparkline** — every post exposes an analytics panel (chart icon on any post card) with totals (likes/reposts/replies/views) and three sparklines bucketing engagement over time, derived from real Like/Repost/reply timestamps.
5. **"Did you mean" search suggestions** — when a people search misses, Levenshtein distance over handles suggests the nearest accounts (e.g. `leoo` → `leo.atmos.test`), shown as a banner on the search page.

## Scalability notes

- **Modular monolith**: thin route handlers (validate → session → service → envelope); services own business logic and authorization; repositories are the Mongoose models; UI never touches the DB.
- **Indexes match queries**: compound `{authorId, createdAt, _id}` feed cursors, unique `{followerId, followingId}` / `{userId, postId}` pairs, `{userId, createdAt, _id}` notification paging, partial visibility via `deletedAt: null` filters.
- **Cursor pagination everywhere** (opaque base64 `{createdAt, _id}`), server-clamped limits (1–100), `limit+1` lookahead for `nextCursor` — no deep offsets.
- **Lean + batched hydration**: every query uses `.lean()` with field projections; authors, quotes, and viewer reactions are loaded with single `$in` queries and `Map` lookups (≤5 queries/request, ≤3 for lists). No `.populate()` on hot paths.
- **Atomic counters** (`$inc`) for likes/reposts/replies/views and follower/following/post counts; seed recomputes them from source collections as a repair path.
- **Stateless auth**: sessions are JWTs in httpOnly cookies — the app tier holds no server memory and scales horizontally.
- **Event seam**: mutations publish event-shaped payloads via `lib/events.ts#publish` (currently a logged no-op); a future SSE/WebSocket gateway subscribes there without touching services or routes.
- **Production changes**: swap `lib/db.ts` connection for Atlas/sharding, add real rate limiting and object storage for images, and fan out `publish()` to a gateway/workers.

## Setup

Prerequisites: Node 20+, a local MongoDB on `127.0.0.1:27017`.

```bash
npm install
cp .env.example .env.local   # then edit JWT_SECRET (≥32 chars)
npm run seed                 # idempotent — safe to re-run
npm run build
npm run start                # http://127.0.0.1:4008
```

For development: `npm run dev` (same port 4008).

## Environment

| Variable | Required | Example | Purpose |
|----------|----------|---------|---------|
| `PORT` | No (default 4008) | `4008` | Port the app listens on (pinned for this clone) |
| `MONGODB_URI` | Yes | `mongodb://127.0.0.1:27017/bluesky_ref` | Mongo connection string; DB name must end in `_ref` for seeding |
| `JWT_SECRET` | Yes | `replace-with-a-random-secret-at-least-32-characters-long` | HS256 signing secret for session cookies (≥32 chars) |

`.env.example` is committed; the real `.env.local` is git-ignored and never committed.

## Demo accounts

All seeded accounts share the password **`Demo1234!`** (bcrypt-hashed in the DB).

| Email | Handle | Role / what to try first |
|-------|--------|--------------------------|
| `maya@atmos.test` | `maya.atmos.test` | Power user — follows 10 people, has a pinned custom feed, a demo mute list, and unread notifications. Start here. |
| `leo@atmos.test` | `leo.atmos.test` | Photographer — owns the "Photography finds" feed and the "Indie photographers" starter pack. |
| `priya@atmos.test` | `priya.atmos.test` | Data journalist — owns the "Science & climate" feed (top-sorted, min-likes rule). |

Seeded world (verified by `npm run seed`): **18 users, 106 posts** (56 top-level + 50 replies), **51 follows, 196 likes, 61 reposts, 3 custom feeds, 2 starter packs, 1 moderation list, 3 notifications**.

## Checks

The full verification gate, in order:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run seed   # record per-collection counts
npm run seed   # counts must be identical (idempotence proof)
npm run start &  # on port 4008
BASE_URL=http://127.0.0.1:4008 npm run smoke
```

Unit tests (`node:test`, no DB) cover every Zod schema (boundaries, strict unknown-field rejection, locked PATCH fields), cursor encode/decode and tamper rejection, limit clamping, regex escaping, and serialization leak checks. The smoke script drives the production server with a manual cookie jar: auth failures, CRUD, like/repost toggles, reply/quote/delete ownership hiding, custom-feed preview/pin, starter-pack follow-all, mute effect on Discover, moderation-list membership, search (including `q=".*"`), notifications, settings locking, and leak assertions.

## API

All responses use the envelope `{ ok: true, data }` / `{ ok: false, error: { code, message } }`. Errors map to 400 validation, 401 unauthenticated, 403 forbidden (visible resource), 404 not found **or hidden by ownership**, 409 conflict, 503 DB unavailable.

| Method | Path | Auth | Summary |
|--------|------|------|---------|
| GET | `/api/health` | No | DB reachability |
| POST | `/api/auth/register` | No | Create account (201, sets cookie) |
| POST | `/api/auth/login` | No | Log in (sets httpOnly cookie) |
| POST | `/api/auth/logout` | Yes | Clear session cookie |
| GET | `/api/auth/me` | Optional | `{user}` or `{user:null}` (200 either way) |
| GET/PATCH | `/api/users/me` | Yes | Read/update own profile + prefs (locked fields → 400) |
| GET | `/api/users/[handle]` | Yes | Public profile (+ following/muted/blocked flags) |
| GET | `/api/users/[handle]/posts?tab=` | Yes | Posts/Replies/Media/Likes tabs, cursor-paged |
| GET | `/api/users/[handle]/followers\|following` | Yes | Paginated member lists |
| POST | `/api/users/[handle]/follow` | Yes | Toggle follow |
| POST | `/api/users/[handle]/mute` | Yes | Toggle mute |
| POST | `/api/users/[handle]/block` | Yes | Toggle block (severs follows) |
| POST | `/api/posts` | Yes | Create post/reply/quote (201) |
| GET/DELETE | `/api/posts/[id]` | Optional/Yes | Detail (bumps views) / delete own (404 for others) |
| GET | `/api/posts/[id]/replies` | Yes | Thread replies, oldest first |
| POST | `/api/posts/[id]/like` | Yes | Toggle like → `{liked, likesCount}` |
| POST | `/api/posts/[id]/repost` | Yes | Toggle repost → `{reposted, repostsCount}` |
| GET | `/api/posts/[id]/analytics` | Yes | Totals + 8 engagement buckets |
| GET | `/api/timeline?feed=following\|discover` | Yes | Home timelines, cursor-paged |
| GET/POST | `/api/feeds` | Yes | List (mine + discover) / create custom feed |
| GET/PATCH/DELETE | `/api/feeds/[id]` | Yes | Read / edit own / delete own |
| GET | `/api/feeds/[id]/posts` | Yes | Rule-matched posts for a feed |
| POST | `/api/feeds/[id]/pin` | Yes | Toggle pin to home tabs |
| POST | `/api/feeds/preview` | Yes | Preview rule-matched posts without saving |
| GET/POST | `/api/starter-packs` | Yes | List / create from handles |
| GET | `/api/starter-packs/[id]` | Yes | Pack detail (+ already-following count) |
| POST | `/api/starter-packs/[id]/follow-all` | Yes | Follow every member → `{followed, skipped, total}` |
| GET/POST | `/api/lists` | Yes | List own moderation lists / create |
| DELETE | `/api/lists/[id]` | Yes | Delete own list |
| POST/DELETE | `/api/lists/[id]/members` | Yes | Add/remove member (applies/un-applies mute/block) |
| GET | `/api/notifications` | Yes | Inbox, cursor-paged |
| GET | `/api/notifications/unread-count` | Yes | Unread badge count |
| POST | `/api/notifications/read-all` | Yes | Mark all read |
| GET | `/api/search?q=&type=people\|posts` | Yes | Escaped search + did-you-mean suggestions |
| GET | `/api/trends` | Yes | Top hashtags (7 days) |
| GET | `/api/suggestions` | Yes | Who-to-follow candidates |

## Simulation boundary

- **Real**: authentication (bcrypt + JWT cookie), authorization (ownership-hiding 404s enforced in services), posts/likes/reposts/follows/feeds/lists/notifications CRUD, cursor pagination, counters, search escaping, seeding.
- **Simulated**: the `atmos.test` handle domain (no real DNS/AT Protocol), image URLs (stored as strings, rendered directly — no upload/storage service), trends/discover ranking (in-process scoring over Mongo reads), and realtime (polling + the `publish()` event seam; no WebSocket gateway). Each seam is isolated (`lib/db.ts`, `lib/events.ts`, feed scoring in `lib/services/feeds.ts`) so a real adapter drops in without touching routes or UI.
- No button claims a simulated external action succeeded: every control works end-to-end against Mongo.

## Known limitations

- No realtime push: feeds refresh on navigation/interaction; the `publish()` seam is ready for SSE/WebSocket later.
- Discover and custom-feed "top" sorting score in memory over a bounded recent window (30 days / rule matches) rather than a precomputed ranking index — fine at reference scale, needs a materialized ranker at 10×.
- Images are remote URLs only (no upload, resizing, or moderation pipeline); broken URLs render as broken images.
- No direct messages, no post editing, no drafts, no account deletion, no password reset (email is simulated).
- Views increment on every detail fetch, including the author's own — intentionally simple.
- Single-instance MongoDB assumed; no read replicas, caching layer, or rate limiting beyond input clamping.
