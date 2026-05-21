# v6 — Auto-Insights on Upload

The moment a CSV / JSON / Excel file finishes uploading, DataViz Studio now runs
a background scan that produces 8–12 "smart insight cards" — each one answers
"why should you look at this?" and links to the exact dashboard tab with the
right filter pre-applied.

## What ships

### 10 local statistical scanners (`lib/insight-scanners.ts`)
All numbers are computed locally — Gemini never invents stats.

| # | Insight | Dashboard tab |
|---|---|---|
| 1 | Top mover (MoM % change) | Trends |
| 2 | Anomaly / spike (z > 3) | Timeline |
| 3 | Outlier rows (IQR) | Explorer |
| 4 | Strongest correlation (\|r\| > 0.7) | Correlations |
| 5 | Top performer (leader of primary metric) | Rankings (auto-filtered) |
| 6 | Biggest gap (segment with widest variance) | Segments (auto-filtered) |
| 7 | Pareto 80/20 dominance | Overview |
| 8 | Seasonality (weekday cycle) | Timeline |
| 9 | Data-quality flag (missingness) | Summary |
| 10 | Linear-trend forecast (next 30 days) | Trends |

### `/api/auto-insights` endpoint
Sends raw facts to Gemini 2.5 Flash-Lite (with strict "do-not-change-numbers"
system instruction) which rewrites them into snappy headlines + evidence.
Falls back to the raw computed copy if Gemini is unavailable.

### `<IntelligenceBrief />` hero strip on the Summary tab
- Brutalist push-shadow cards
- Color-stripe tone-coding (positive=green / warning=yellow / info=blue / critical=red)
- Click any card → jumps to the right tab + applies the proving filter
- Pin (⭐) and Dismiss (×) on each card
- "⟳ Regenerate" button on the brief
- Skeleton loaders while scanning

### Loading screen step
"Finding insights…" appears in the loading sequence after column profiling.

## Files added
- `lib/insight-types.ts`
- `lib/insight-scanners.ts`
- `app/api/auto-insights/route.ts`
- `components/dataviz/InsightCard.tsx`
- `components/dataviz/IntelligenceBrief.tsx`

## Files modified
- `lib/dataviz-store.tsx` — adds `insights[]`, `insightStatus`, `runAutoScan()`,
  `togglePinInsight()`, `dismissInsight()`; runs scan post-upload.
- `components/dataviz/dashboards/SummaryDashboard.tsx` — renders the brief.

## Performance
- 10 scanners run in ~150–400 ms on 50 k rows
- 1 Gemini call (~2 s, ~500 tokens)
- Graceful fallback if API key missing or rate-limited (raw stats are still shown)

## How to run
1. `cp .env.local.example .env.local` and add your `GEMINI_API_KEY`
   (free key: https://aistudio.google.com/apikey)
2. `yarn install`
3. `yarn dev` (or `yarn build && yarn start`)
4. Upload any CSV / Excel / JSON — the Intelligence Brief appears at the
   top of the Summary tab in 2–4 seconds.
