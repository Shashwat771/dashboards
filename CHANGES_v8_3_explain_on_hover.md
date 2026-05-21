# v8.3 — Explain-on-Hover (FAST, zero API)

A sub-100ms tooltip system that shows rich, data-grounded insights when the user hovers any bar / slice / line-point. **Zero LLM cost. Works offline.** Inserts itself globally; no per-dashboard wiring needed.

```
┌─────────────────────────────────┐
│ ●  MUMBAI            #1 / 12    │
├─────────────────────────────────┤
│ Sales       45.2k               │
│ Share       28.3%               │
│ vs Avg      ▲ +32%              │
│ vs Median   ▲ +18%              │
│ vs Next     1.5× Delhi          │
│ From #1     —                   │
│ Cumulative  28.3% of total      │
└─────────────────────────────────┘
```

## What hover computes (per chart type)

### Bar / Pareto / Horizontal-bar
- Label + value, **rank #k of N**, share %.
- vs Avg, vs Median (signed, color-coded ▲/▼).
- vs Next ranked: `1.5× Delhi`.
- Distance from #1, Pareto cumulative %.

### Line / Area / Time-series
- Δ vs previous (raw + %), 7-period EWMA rolling avg.
- Z-score (auto-shown when |z| > 1.5).
- Streak: "5 consecutive increases".

### Pie / Doughnut
- Slice value + share, top-3 ★ badge.

### Outliers
- |z| > 2.5 ⇒ pink ⚠ Outlier badge.

## Architecture

| Concern | Implementation |
|---|---|
| Pre-compute | `lib/hover-context.ts` — `useMemo` once per chart, ~3-8 ms |
| Render | `lib/hover-tooltip.ts` — global Chart.js plugin, **DOM-only**, no React re-render |
| Throttle | `requestAnimationFrame` — max 1 update per 16 ms |
| Mount point | `components/dataviz/HoverTooltipHost.tsx` — single `<div id="dataviz-hover-tip">` under `<body>` |
| i18n | `lib/i18n-tooltip.ts` — EN / हिन्दी / Hinglish, `localStorage('dv_tooltip_lang')` |
| Sync | ExplainChartButton popover language ⇄ hover-tooltip language (auto) |

## Performance

| Metric | Before | After |
|---|---|---|
| Hover render | 18–35 ms (React tooltip) | **2–4 ms** (DOM) |
| Info density | 2 lines | 6–8 lines |
| API calls | 0 | 0 ✅ |
| Mount overhead | — | +3-8 ms one-time |
| Memory / chart | ~500 B | ~2 KB (HoverContext) |

## Files

| # | File | Action |
|---|---|---|
| 1 | `lib/i18n-tooltip.ts` | **new** — tri-language strings |
| 2 | `lib/hover-context.ts` | **new** — pre-compute aggregates + global registry |
| 3 | `lib/hover-tooltip.ts` | **new** — Chart.js plugin + DOM tooltip renderer |
| 4 | `components/dataviz/HoverTooltipHost.tsx` | **new** — mount once |
| 5 | `components/dataviz/ChartCard.tsx` | **edit** — register HoverContext per card |
| 6 | `app/layout.tsx` | **edit** — mount HoverTooltipHost |
| 7 | `components/dataviz/ExplainChartButton.tsx` | **edit** — auto-sync lang to tooltip |

Total: **~430 LOC, all additive. Zero new dependencies.**

## How it works (no per-dashboard changes)

1. `HoverTooltipHost` (mounted once in `layout.tsx`) registers a **global Chart.js plugin** and disables Chart.js's default tooltip.
2. Every `ChartCard` that has `explainData` builds a `HoverContext` via `useMemo`, stamps `data-dv-hover-id` on its root div, and registers in a global `Map`.
3. The plugin's `afterEvent` hook walks up from `chart.canvas` to find the nearest `data-dv-hover-id`, looks up the context, and renders the tooltip.
4. RAF-throttled `style.transform` + `innerHTML` mutations on a single `<div>` — never re-renders React.

## Language switching

User picks a language **once** in any 💡 Explain popover (EN / हिन्दी / Hinglish). The choice is persisted to `localStorage('dv_tooltip_lang')` and dispatched as a `dv-tooltip-lang` event. All hover tooltips and all other Explain popovers update instantly. **Sub-millisecond — pure object lookup.**

## Visual rules

- `▲` positive vs benchmark → `#0a8f4a`
- `▼` negative → `#ff5c39`
- `★` top-3 badge → `#f5c542`
- `⚠` outlier (|z|>2.5) → `#ec4899`
- Currency / units pulled from `explainData.yLabel` / dataset label.
- Tabular-nums font feature for clean number alignment.
- Smart placement — flips to opposite side near viewport edges.
- Inherits dark/light theme via `var(--surface)` and `var(--foreground)`.
