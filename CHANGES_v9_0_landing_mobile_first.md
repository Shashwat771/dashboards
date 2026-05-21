# v9.0 · Landing Page — Mobile-First Redesign

Drop-in replacement for `components/dataviz/LandingPage.tsx`. No other files
changed. All existing data-testids preserved; new ones added for the mobile
patterns introduced below.

## What changed

### 1. Visual identity = Dashboard identity (1:1)
- **Brand tile**: same 34×34 gradient `D` block (Klein Blue → Indigo violet)
  with 3px brutal shadow as the dashboard `Topbar.tsx` uses.
- **Background**: same fixed colorful gradient mesh (4 drifting blobs in Klein
  Blue / Chartreuse / Cinnabar / Indigo violet) + dot pattern overlay used in
  `Dashboard.tsx`. Lives behind every section so the hero, features and CTA
  all feel like one continuous control room.
- **Status pills, fonts, borders, shadows**: pulled directly from the same
  CSS variables (`--c1`, `--c2`, `--foreground`, `--shadow`) so no new colors
  are introduced — the dashboard and landing share the same palette token-
  for-token.

### 2. Mobile-first navigation
- New **hamburger menu** (`data-testid="mobile-menu-toggle"`) on screens
  below `md`. Opens a full-width brutalist dropdown with 44×44 px+ targets.
- Body scroll is locked while the menu is open.
- Desktop nav unchanged.

### 3. Mobile sticky CTA bar
- New band fixed to the bottom of the viewport on mobile only
  (`data-testid="mobile-cta-bar"`) — visually mirrors the dashboard's brutalist
  status footer. Contains a `FREE` pill + `Upload` + `Sample` actions so the
  primary conversion path is always 1 thumb away.
- Adds `pb-[68px]` to the page so footer content is never occluded.

### 4. Touch-target & legibility audit
- Every interactive element bumped to ≥ 44 px height on mobile
  (`h-[44px]` / `h-[48px]` / `h-[52px]`).
- Hero buttons stack with a comfortable `gap-2.5` on mobile, `gap-3` on sm+.
- Hero headline scales from 36 px → 88 px via `clamp(36px, 10vw, 88px)`
  (was 40 px floor, which clipped on iPhone SE).
- Section headings use a tighter mobile floor (`text-[34px]`) to prevent
  awkward 2-line breaks on 360 px viewports.
- Feature card paddings reduce from `p-6` → `p-4` on mobile to recover space.
- Live demo SVGs scale to `h-24` on mobile (was `h-32`) and KPI text drops
  to `text-base` to avoid horizontal overflow on 360 px.
- Hero "trust pills" become a 2-column grid on mobile instead of wrapping.
- Stats stripe numbers shrink to `text-3xl` on mobile.
- Footer logomark grows to `20vw` on mobile (was `18vw`) to fill width
  without overflowing.
- Sheets connect card: input + interval segmented control + connect button
  now stack vertically on mobile (was a 3-column flex that overflowed
  below 380 px).

### 5. Responsive breakpoints used
| Breakpoint | Layout                                              |
|-----------:|-----------------------------------------------------|
| `< 640`    | Single column. Hamburger nav. Sticky bottom CTA bar.|
| `≥ 640`    | 2-column features. Side-by-side hero buttons.       |
| `≥ 768`    | Desktop nav. 3-column testimonials & how-it-works.  |
| `≥ 1024`   | 4-column features. 12-col hero (copy + dropzone).   |

### 6. New `data-testid`s
- `mobile-menu-toggle`, `mobile-menu`
- `mobile-nav-features`, `mobile-nav-demo`, `mobile-nav-how`,
  `mobile-nav-sample`, `mobile-nav-cta`
- `mobile-cta-bar`, `mobile-sticky-upload`, `mobile-sticky-sample`

## How to verify
```bash
yarn install
yarn dev
# Open http://localhost:3000 and test viewport widths 360 / 414 / 768 / 1280
```

No backend changes. No new dependencies. Tailwind v4 + Next.js 14 stack
identical to v8.9.
