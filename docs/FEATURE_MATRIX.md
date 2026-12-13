# Atmos — Feature Matrix

Brand: **Atmos** — fictional microblogging network inspired by Bluesky web. Handles are
`name.atmos.test`. All people, posts, feeds, and lists are fictional seed data.
Tier 0 = core loop, Tier 1 = product completeness, Tier 2 = depth, Tier 3 = polish.
Creative rows are marked ★ (see README "Creative enhancements").

| # | Feature | Actor | Workflow steps | Data / API | UI surface | Edge cases | Tier |
|---|---------|-------|----------------|------------|------------|------------|------|
| 1 | Register with handle | Guest | Enter display name, handle, email, password → account created, session cookie set | `POST /api/auth/register` | Auth screen (create account) | Duplicate handle/email 409; weak password 400; handle format 400 | 0 |
| 2 | Login / logout | User | Email+password → JWT httpOnly cookie; logout clears it | `POST /api/auth/login`, `POST /api/auth/logout` | Auth screen, profile menu | Wrong password 401; tampered cookie 401 | 0 |
| 3 | Session boot check | App | `GET /me` returns `{user:null}` 200 when signed out | `GET /api/auth/me` | App shell gate | Invalid ObjectId → null user | 0 |
| 4 | Compose post (300 chars) | User | Type → char ring → Post → appears in Following feed | `POST /api/posts` | Composer on home + profile | Empty 400; >300 chars 400; unknown fields 400 | 0 |
| 5 | Reply to post | User | Reply action → composer → thread shows reply | `POST /api/posts` with `replyToId` | Post detail thread | Reply to deleted post 404 | 0 |
| 6 | Quote post | User | Quote action → composer with embedded original | `POST /api/posts` with `quoteOfId` | Post card embed | Quote of deleted post 404 | 0 |
| 7 | Like / unlike | User | Heart toggles; count updates; notification to author | `POST /api/posts/[id]/like` | Post card action bar | Self-like allowed, no self-notification | 0 |
| 8 | Repost / un-repost | User | Repost toggles; repost appears in followers' Following feed | `POST /api/posts/[id]/repost` | Post card action bar | Double repost idempotent | 0 |
| 9 | Delete own post | Author | Menu → Delete → post gone from feeds/profile | `DELETE /api/posts/[id]` | Post overflow menu | Non-author 404 (ownership hiding) | 0 |
| 10 | Post detail + thread | User | Click post → detail page with replies, views increment | `GET /api/posts/[id]`, `GET .../replies` | `/post/[id]` | Missing post 404 page | 0 |
| 11 | Following feed | User | Home tab: own + followed posts and reposts, newest first, cursor paging | `GET /api/timeline?feed=following` | Home center column | Empty following → empty state | 0 |
| 12 | Discover feed | User | Home tab: all public posts ranked by engagement+recency | `GET /api/timeline?feed=discover` | Home center column | Muted/blocked authors excluded | 0 |
| 13 | Follow / unfollow | User | Follow button on profile/suggestions → counts update | `POST /api/users/[handle]/follow` | Profile header, right rail | Self-follow 400; blocked user 403 | 0 |
| 14 | Profile page | Visitor | Header (banner, avatar, bio, counts) + tabs Posts/Replies/Media/Likes | `GET /api/users/[handle]`, `GET .../posts` | `/profile/[handle]` | Unknown handle 404 | 0 |
| 15 | Edit profile | Owner | Settings → display name, bio, banner color → saved | `PATCH /api/users/me` | Settings → Profile | Empty PATCH 400; locked fields 400 | 1 |
| 16 | Followers / following lists | Visitor | Click counts → paginated member lists | `GET /api/users/[handle]/followers|following` | Profile sub-pages (modal lists) | Blocked users hidden | 1 |
| 17 | Custom feeds CRUD | User | Create feed (name, description, rules) → edit/delete own | `POST/PATCH/DELETE /api/feeds`, `GET /api/feeds/[id]` | Feeds page, feed tabs | Non-owner edit 404 | 1 |
| 18 | Custom feed preview ★ | Creator | While building, live preview of matching posts before saving | `POST /api/feeds/preview` | Feed builder | No rules → 400 | 1 ★ |
| 19 | Feed builder rules ★ | Creator | Keywords (any/all), include followed accounts, min likes, sort | Feed `rules` object | Feed builder form | Invalid rule combos 400 | 1 ★ |
| 20 | Pinned feeds | User | Pin/unpin feed → appears in home tab bar | `POST /api/feeds/[id]/pin` | Home tabs, feeds page | Pin limit none; idempotent | 1 |
| 21 | Feed posts endpoint | User | Pinned/custom feed tab loads rule-matched posts | `GET /api/feeds/[id]/posts` | Home feed tab | Deleted feed 404 | 1 |
| 22 | Starter packs | Creator | Create pack (name, description, members) → shareable page | `POST /api/starter-packs` | Starter packs page | Member not found 400 | 1 |
| 23 | Starter pack follow-all ★ | Visitor | One click follows every member with live progress | `POST /api/starter-packs/[id]/follow-all` | Pack detail page | Already-following skipped, counted | 1 ★ |
| 24 | Mute user | User | Profile menu → Mute → their posts vanish from all feeds | `POST /api/users/[handle]/mute` | Profile menu, settings | Muting self 400 | 1 |
| 25 | Block user | User | Profile menu → Block → both directions hidden, unfollows both ways | `POST /api/users/[handle]/block` | Profile menu, settings | Blocked user profile 404 for blocker | 1 |
| 26 | Moderation lists CRUD | User | Create list (mute/block type), add/remove members | `POST /api/lists`, `POST /api/lists/[id]/members` | Lists page | Non-owner mutate 404 | 1 |
| 27 | List feed effect ★ | User | Applying a mute list visibly filters Following/Discover | Timeline excludes list members | Lists page "apply" toggle | Empty list no-op | 1 ★ |
| 28 | Search people | User | Query → people tab with follow buttons | `GET /api/search?type=people` | Search page | `q=".*"` escaped, no dump | 1 |
| 29 | Search posts | User | Query → posts tab, newest first | `GET /api/search?type=posts` | Search page | Min 2 chars 400 | 1 |
| 30 | "Did you mean" suggestions ★ | User | Typo query → nearest handle/topic suggestions | `GET /api/search` returns `suggestions` | Search page banner | No near match → omitted | 2 ★ |
| 31 | Notifications | User | Like/reply/repost/follow events listed, unread badge | `GET /api/notifications`, `.../unread-count` | Bell nav, notifications page | Self-actions never notify | 1 |
| 32 | Mark notifications read | User | Open page → mark all read; single read on click | `POST /api/notifications/read-all` | Notifications page | Idempotent | 1 |
| 33 | Trends (right rail) | User | Top hashtags from recent posts with counts | `GET /api/trends` | Right rail | No posts → empty panel | 2 |
| 34 | Who to follow | User | Suggested accounts (not followed, not blocked) | `GET /api/suggestions` | Right rail | Excludes self/muted/blocked | 2 |
| 35 | Post analytics ★ | Author/anyone | Sparkline of likes/replies/reposts over time + totals | `GET /api/posts/[id]/analytics` | Post detail panel | Deleted post 404 | 2 ★ |
| 36 | Settings: account | User | Change display name, bio, banner color | `PATCH /api/users/me` | Settings page | Validation 400s | 1 |
| 37 | Settings: moderation | User | Lists of muted/blocked users with unmute/unblock | `GET /api/users/me` (mutedIds/blockedIds) | Settings → Moderation | Empty state shown | 1 |
| 38 | Settings: preferences | User | Notification toggles persisted | `PATCH /api/users/me` prefs | Settings → Preferences | Unknown keys 400 | 2 |
| 39 | Views counter | System | Post detail increments views atomically | `POST /api/posts/[id]` view bump in service | Post card/detail | Author views count too (simple) | 2 |
| 40 | Cursor pagination | Client | Infinite scroll walks pages with no dupes/gaps | `cursor` param on all lists | Feed "Load more" | Tampered cursor 400 | 1 |
| 41 | Ownership-hiding 404s | Server | Non-owner mutate/delete → 404 not 403 | Services | — | Existence never leaks | 1 |
| 42 | Error envelope | Server | All failures `{error:{code,message}}` with mapped status | `lib/api.ts` | Toasts/inline errors | No stack/secret leakage | 1 |
| 43 | Health check | Ops | `GET /api/health` 200 when DB reachable | `GET /api/health` | — | DB down → 503 | 2 |
| 44 | Keyboard: `/` focuses search, `n` new post | User | Global shortcuts on app shell | Client | App shell | Ignored while typing | 3 |
| 45 | Toasts + optimistic like/repost | User | Instant heart fill, reconciled on response | Client state | Post cards | Failure rolls back + toast | 3 |
| 46 | Skeletons / empty / error states | User | Every list has loading skeleton, empty CTA, error retry | Client | All pages | — | 3 |
| 47 | Responsive layout | User | ≥1024 full 3-col; 768–1023 icon rail; <768 single pane + bottom bar | CSS tokens | App shell | No horizontal scroll | 2 |
| 48 | Seed idempotence | Ops | `npm run seed` twice = identical counts, zero dupes | `scripts/seed.ts` seedKey upserts | — | Wrong DB name refused | 1 |

Rows 1–48. Tier 0/1 all implemented and smoke-verified; Tier 2/3 implemented where marked.
