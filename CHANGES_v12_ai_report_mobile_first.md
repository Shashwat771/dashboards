# v12 — AI Report Mobile-First Redesign

**Date:** Jan 2026
**Scope:** Improve `app/report` (AI Intelligence Report page) UI/UX with a true **mobile-first** approach, scaling up to tablet and desktop.

## What changed

### `app/report/report-styles.css` — Complete rewrite (mobile-first)

Old CSS used `@media (max-width: …)` (desktop-first). The new file is structured as:

1. **Base layer (no media queries) → renders perfectly on a 360–414 px phone**
   * Single-column layouts everywhere
   * Compact 16-px page padding (`--pad-x`)
   * Hero title clamped to `clamp(34px, 9vw, 48px)` so it never overflows on small screens
   * 2-column hero pills / mini-KPIs / outcomes
   * Tables get a horizontal-scroll wrapper with sticky headers
   * Heatmap gets horizontal scroll, cells min-width 48 px
   * Risk / Recommendation cards become 2-row stacks (icon+body, then meta below) with a dashed divider
   * Roadmap dot moves to the top-left corner of each step (no horizontal line)
   * Correlation rows reflow to "pair · r" + "meaning" on a second line
   * Pareto hero stacks vertically
2. **`@media (min-width: 640px)` (tablet)**
   * 4–5 column stat rows return
   * Notes 3-column grid, opportunities 2-column, scenarios 3-column
   * Risk / Recommendation cards return to single horizontal row
   * Roadmap becomes 3-column with the center connecting line
   * Card padding grows to 22 px
3. **`@media (min-width: 1100px)` (desktop)**
   * Two-column hero (1.05 / 1)
   * Two-column section rows (`.dvs-row` becomes 1fr 1fr)
   * Trend section becomes 1.4fr / 1fr
   * Inline desktop nav links re-appear, mobile section rail hides
   * Hero title scales up to `clamp(48px, 6vw, 88px)`
4. **Print rules unchanged** (fully preserved).

### `app/report/page.tsx`

* Added a **mobile-only horizontally-scrolling section rail** below the top nav (`.dvs-nav-rail`) so users on phones can still jump to any of the 8 sections.
* Top-nav buttons shortened on mobile (`←` / `PDF ↓`) and given `aria-label` for accessibility.
* No logic changes — same Gemini API call, same data, same `sessionStorage` payload.

## Touch / accessibility wins

* All interactive elements have **min-height ≥ 36 px** for thumb tapping.
* Section rail uses `-webkit-overflow-scrolling: touch` for inertial scroll.
* `overflow-x: hidden` on the root prevents horizontal page scroll bleed from the hero title.
* Sticky table headers stay visible while scrolling wide tables on mobile.

## Compatibility

* Class names preserved → no regression in the rest of the app.
* Build: `next build` ✓ (Next.js 16.2.4, Turbopack)
* Print / PDF export unchanged.
