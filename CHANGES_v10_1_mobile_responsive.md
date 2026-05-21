# v10.1 — Mobile Responsive Pass

## What changed

### 1. Topbar (`components/dataviz/Topbar.tsx`)
- Added a **hamburger button** on mobile (`< 640px`) that opens a **left slide-in drawer**.
- Drawer (86% width, max 340px) contains everything the desktop topbar shows plus
  proper tap targets:
  - Current file chip
  - Live Sheet sync status with Pause / Resume / Retry actions
  - Filtered / Total row counters as cards
  - Tools: AI Report, Formula Builder, New file
  - Export: Filtered Data CSV, Full Dataset CSV
  - Theme toggle row
  - Footer brand line
- Mobile header is now compact: `[≡]  D · DataViz.   …spacer…   [AI] [Export]`
- Buttons on mobile use 40 px height for comfortable tapping; desktop unchanged at 34 px.
- Body scroll is locked while the drawer is open.
- All actions have unique `data-testid`s.

### 2. Explain Chart popover (`components/dataviz/ExplainChartButton.tsx`)
- On mobile (`< 640px`) the popover is now rendered as a **fixed bottom sheet**
  (full-width, max 88vh, drag-handle pill, slide-up animation, body-scroll lock,
  backdrop tap to dismiss).
- Desktop popover behaviour (anchored to button, click-outside to close) is unchanged.
- Language tab buttons and the API-key input have larger vertical padding on mobile
  for easier tapping.
- Close button is now a 28×28 square — much easier hit area.

### 3. ChartCard header (`components/dataviz/ChartCard.tsx`)
- Header now stacks on mobile: the **title row** sits above a separate
  **action row** (chart-type tag + Explain + Copy).
- Prevents the title from being squashed into a single line with the buttons.
- Chart card padding reduced to `p-3.5` on mobile for more chart room, `p-5` on desktop.

### 4. Tabs bar (`components/dataviz/TabsBar.tsx`)
- Added `snap-x snap-mandatory` so swiping snaps to a tab cleanly.
- Each tab now has `min-height: 44px` (Apple HIG-compliant touch target).
- Wrapped in `.tabs-fade-edges` which adds gradient edge fades hinting that
  there are more tabs to scroll horizontally.

### 5. Filter strip (`components/dataviz/FilterStrip.tsx`)
- On mobile, filter selects + active filter chips now scroll **horizontally**
  (instead of stacking into a tall column).
- Selects are 8 px tall vertically (vs 6 px desktop) for finger taps.
- Active filter "×" remove button bumped from 16 → 18 px.

### 6. Dashboard (`components/dataviz/Dashboard.tsx`)
- Footer is now compact on mobile: chips scroll horizontally if they overflow,
  brand text hidden on small screens.
- Reduced footer vertical padding on mobile to give the FAB more breathing room.
- Main content `pb-28` on mobile (was 32) so footer + FAB don't cover content.

### 7. Global CSS (`app/globals.css`)
- New keyframe animations: `aurora-slide-in-left`, `aurora-slide-in-up`, `aurora-fade-in`.
- New utility classes for the drawer + bottom-sheet motion.
- `.tabs-fade-edges` gradient hints (hidden on `≥ 1024px`).
- Mobile FAB lowered to bottom 72px so it sits cleanly above the slim footer.
- Mobile chart cards rounded to 14 px and explain/copy buttons enforced to 32 px tall.

## Test IDs added
- `topbar-hamburger-btn`
- `topbar-drawer`, `topbar-drawer-backdrop`, `topbar-drawer-close`
- `drawer-report-btn`, `drawer-formula-btn`, `drawer-new-btn`
- `drawer-export-filtered-btn`, `drawer-export-full-btn`

## Behaviour preserved
- Desktop (`≥ 640px`) layout, theme, fonts, animations, all chart logic, AI panel,
  Sheet polling, and every existing action are untouched.
- All previous `data-testid`s remain valid.
