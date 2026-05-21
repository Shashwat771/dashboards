# DataViz Studio v8.2 — Tri-Lingual Chart Explainer

> Released: January 2026 — Adds the **💡 Explain** button to every chart with on-the-fly explanations in **English / हिन्दी / Hinglish**.

## What's new

### 1. 💡 "Explain" button on every chart
Every `<ChartCard>` in every dashboard (Overview, Rankings, Trends, Timeline, Summary, Statistics, Segments, Correlations, Explorer, Custom Views) now shows a small **💡 Explain** button in the chart header next to the copy button.

Click it and you get a popover with three language tabs:

| Tab | Language | Script |
| --- | --- | --- |
| **English** | English | Latin |
| **Hinglish** | Hindi written in Roman script (mixed with English business terms) | Latin |
| **हिन्दी** | Pure Hindi | Devanagari |

The explanation is produced by Gemini 2.5 (flash-lite → flash fallback) and contains 3-5 short bullets covering:

- What the chart shows in one line
- Top value with its exact number
- Lowest value with its exact number  
- A trend / ratio / comparison ("X is 2.3× higher than Y")
- One actionable takeaway

### 2. Smart caching
The first click on any chart's Explain button triggers an LLM call. Subsequent clicks on the **same chart** (with the same data signature) reuse the cached response — no extra cost, instant render. Switching language tabs is instant; the three languages are produced together in a single API call.

### 3. Data-rich prompts
For the Overview, Rankings, Trends, Timeline, and Summary dashboards, the actual chart labels & values are passed to the LLM so the explanation cites real numbers. Other dashboards fall back to title + subtitle + chart-type, which still produces a useful generic explanation.

### 4. New backend route
`POST /api/explain-chart`

Body:
```json
{
  "chart": {
    "title": "Sales by Region",
    "subtitle": "Top categories",
    "chartType": "bar",
    "xLabel": "region",
    "yLabel": "sales",
    "labels": ["Mumbai", "Delhi", "Bangalore"],
    "values": [45200, 38100, 29400]
  },
  "apiKey": "optional-user-supplied-key"
}
```

Response (success):
```json
{
  "english": "• Bar chart of sales by region.\n• Mumbai leads with 45,200.\n• Bangalore is lowest at 29,400.\n• Mumbai is 1.5× Bangalore.\n• Focus growth budget on Bangalore.",
  "hindi":   "• क्षेत्र-वार बिक्री का बार चार्ट।\n• मुंबई शीर्ष पर — 45,200।\n• ...",
  "hinglish":"• Region-wise sales ka bar chart.\n• Mumbai sabse upar — 45,200.\n• ..."
}
```

If the model returns malformed JSON, the route falls back to `{ english: <raw>, hindi: "", hinglish: "" }` with a `warning` field — UI still renders.

## Files added

| File | Purpose |
| --- | --- |
| `app/api/explain-chart/route.ts` | New tri-lingual explainer endpoint |
| `components/dataviz/ExplainChartButton.tsx` | Button + popover with language tabs and in-memory cache |
| `CHANGES_v8_2_chart_explainer.md` | This file |

## Files modified

| File | Change |
| --- | --- |
| `components/dataviz/ChartCard.tsx` | New optional `explainData` prop; always renders the Explain button (auto-fallback when no data is supplied) |
| `components/dataviz/dashboards/OverviewDashboard.tsx` | Wires real chart data to all 4 chart cards |
| `components/dataviz/dashboards/RankingsDashboard.tsx` | Wires Pareto + Top-10 data |
| `components/dataviz/dashboards/TrendsDashboard.tsx` | Wires time-series + forecast data |
| `components/dataviz/dashboards/TimelineDashboard.tsx` | Wires the main time-series data + peak/net-change context |
| `components/dataviz/dashboards/SummaryDashboard.tsx` | Wires per-column sum + mean data |

## Configuration

The explainer reuses the existing Gemini API key. Provide it via either:

- `NEXT_PUBLIC_GEMINI_API_KEY` in `.env.local` (recommended for dev), **or**
- Paste your free key in the AI panel — the button reads it from `localStorage.GEMINI_API_KEY`.

Get a free key at <https://aistudio.google.com/apikey>.

## How it works (under the hood)

1. User clicks **💡 Explain** on a chart.
2. Component computes a stable cache key from `title + chartType + labels + values`.
3. Cache hit → instant render.
4. Cache miss → POST to `/api/explain-chart` with the chart payload + API key.
5. Server prompts Gemini with `responseMimeType: application/json` so the model returns a clean `{ english, hindi, hinglish }` object.
6. Server parses, falls back gracefully if parsing fails, and returns to the UI.
7. UI renders the active language; switching tabs is instant.

## Testing tips

- Upload any CSV → land on Overview → click **💡 Explain** on the first bar chart.
- Switch between **English / Hinglish / हिन्दी** tabs — they should all be populated.
- Click Explain on the **same chart** again — should be instant (cached).
- Click Explain on a different chart — should make a fresh call.

## Build & run

```bash
yarn install
yarn dev
# open http://localhost:3000
```

No new dependencies were added — everything runs on the existing Gemini integration.
