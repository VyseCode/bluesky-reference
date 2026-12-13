# Atmos — Anatomy Map (Bluesky-web-inspired, fictional brand)

Studied from Bluesky web desktop layout. Recreated with original CSS tokens and
inline SVG icons; no copied logos, artwork, or assets.

## Layout (desktop ≥1024px)

- **Left rail (~275px, fixed):** Atmos wordmark + butterfly-ish geometric mark (original
  simple SVG: two arcs + body dot), nav items (Home, Search, Notifications, Feeds,
  Lists, Starter Packs, Profile, Settings, More), big primary "Post" button,
  bottom profile chip (avatar, name, handle, overflow). Nav item: 24px icon + 20px
  label, 12px vertical padding, hover = light gray pill background, active = bold.
- **Center column (~600px, bordered left/right 1px):** sticky header with feed tabs
  (For You / Following / pinned custom feeds) underlined accent for active tab;
  composer at top (avatar + textarea + char ring + Post button); post cards.
- **Right rail (~350px):** search input (pill, gray bg), "What's happening" trends
  panel, "Who to follow" panel, footer links. Panels: light gray bg (#f7f9fa),
  16px radius, 16px padding.
- **Post card:** avatar 40px, name (bold 15px) + handle (gray 15px) + time, text
  15px/1.4, optional quote embed (bordered rounded box), action row: reply, repost,
  like, views, analytics — gray icons, hover tint (blue/green/pink), counts 13px.
- **Profile header:** banner 200px (solid token color), avatar 128px overlapping,
  Follow/Following pill button, bio, joined date, follower/following counts.
- **Modals:** centered, 16px radius, backdrop rgba(0,0,0,.4), scale/fade 150ms.

## Breakpoints

- ≥1024px: three columns as above.
- 768–1023px: left rail collapses to icons (72px), right rail hidden.
- <768px: single column, top bar with avatar + logo, bottom nav bar (Home, Search,
  Notifications, Profile), floating compose button.

## Typography

System sans stack (`-apple-system, "Segoe UI", Roboto, Helvetica, Arial`).
Scale: 13px meta, 15px body, 17px nav labels, 20px page titles (bold).
Weights: 400 body, 700 names/titles. Handles/meta in muted gray.

## Color tokens (light theme, sky-blue accent)

- `--bg-app: #ffffff`, `--bg-panel: #f7f9fa`, `--bg-hover: #f2f4f6`,
  `--bg-active: #e8eef3`, `--border-subtle: #e3e8ee`
- `--text-primary: #0f1419`, `--text-secondary: #536471`, `--text-muted: #8a99a8`
- `--accent: #0085ff` (Atmos sky blue), `--accent-hover: #0070dd`
- `--like: #f91880`, `--repost: #00ba7c`, `--danger: #f4212e`

Separation mechanism: white surfaces + 1px borders + light-gray panels (no shadows
except menus/modals).

## Iconography

Inline SVG, 24px grid, 1.8px stroke, round caps, `currentColor`. Sizes: 20px nav,
18px action row, 16px inline. No emoji as UI icons (emoji only inside post text).

## Signature interactions

- Tab underline slides (accent, 4px radius bottom).
- Like heart fills pink with 150ms scale pop; repost turns green.
- Hover on post card: `--bg-hover` wash.
- Composer char ring fills accent → amber >260 → red at 300.
- Follow button: accent fill → outlined "Following" on hover shows "Unfollow".
- Menus/modals: 120–180ms ease-out fade+scale; `prefers-reduced-motion` collapses.
