# DataViz Studio — Fixes Summary

## What was fixed

### 🤖 1. AI 429 Errors — RESOLVED
**Root cause:** The frontend was calling Google's Gemini API directly from the browser, hitting per-IP rate limits very quickly (free tier ~10 req/min).

**Fix applied:**
- Added a server-side Next.js API route at **`app/api/ai/route.ts`** that proxies all AI requests
- API key now lives **server-side only** (`GEMINI_API_KEY`) — no longer exposed in browser bundle
- **Auto-fallback chain**: tries `gemini-2.5-flash` → falls back to `gemini-2.5-flash-lite` (which has a much higher free quota) on 429
- **Exponential backoff retry** (1.5s) for transient 5xx errors
- Friendly error messages for rate-limit, invalid key, or quota errors
- Oracle card has a **local fallback analyzer** that answers basic questions even when Gemini is unavailable
- Users can still paste their own key in the UI as an override

### 📅 2. Timeline — REWRITTEN to match HTML reference
- 4 granularities: **day / month / quarter / year**
- 3 view modes: **Absolute / % Change / Cumulative**
- Toggleable overlays: **Average line, 5-period Forecast, Anomaly markers (>2σ)**
- KPIs: Time Periods, Peak value+date, Net Change, Avg/Period
- Period-vs-Period comparison (current half vs previous half)
- Records-over-time volume chart
- Smart insights cards (peak, net change, volatility, trend)

### 🔍 3. Explorer — REWRITTEN
- Fixed crash: `columns.map()` was called on an object — now uses `columns.all`
- Working **scatter plot** with optional categorical colour-coding (up to 8 colours)
- **Bar mode** with auto-aggregation by X axis
- **Distribution histogram** (15 bins)
- Searchable, paginated **data table** with all columns visible
- KPI strip (rows, columns, numeric, categorical)

### 📤 4. Export — REWRITTEN
- 4 formats: **CSV / JSON / PNG / PDF**
- PNG: high-res (2x) image of the active dashboard
- PDF: multi-page A4 landscape, auto-paginates tall dashboards
- CSV/JSON: optional headers, proper escaping
- Captures the whole active tab including charts, KPIs, and tables

### 🐛 5. Bonus bug fixed
`DataVizApp.tsx` referenced a non-existent `data` field on the store — replaced with `filteredData`. Build now passes `tsc --noEmit` and `next build` cleanly.

---

## How to run

```bash
# 1. Install dependencies
yarn install     # or npm install / pnpm install

# 2. Set the Gemini key (free at https://aistudio.google.com/apikey)
cp .env.local.example .env.local
# Edit .env.local and set GEMINI_API_KEY=your_key_here

# 3. Dev server
yarn dev

# 4. Production build
yarn build && yarn start
```

App will run on **http://localhost:3000**.

## Tech stack
- Next.js 16 (App Router) + React 19 + TypeScript 5.7
- Tailwind CSS 4
- Chart.js 4 + react-chartjs-2 5
- html2canvas + jsPDF for export
- Server-side Gemini proxy via Next.js Route Handlers
