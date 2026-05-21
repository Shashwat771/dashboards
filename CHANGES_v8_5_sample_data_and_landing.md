# v8.5 — Sample Data CTA + Landing Polish

## What changed

### 1. "Try with sample data" CTA
A new first-class CTA that lets anyone demo the full app **without uploading
anything**. Shipped in four places so it's unmissable:

| Location | Label | Style |
|---|---|---|
| Hero buttons (row 1) | **Try with sample data** | Yellow brutalist button (primary emphasis), sits between "Upload your file" and "See live demo" |
| Hero drop-zone (below "Choose a file") | *or try with sample data* | Small blue underlined link |
| Top nav (desktop) | **Try sample** | Inline link with ✨ icon |
| Big CTA footer strip | **Try sample data** | White button sandwiched with Upload + Replay-demo |
| Footer → Resources → Sample CSV | now clickable — loads the dataset | |

Clicking any of them fires the same `handleSample()` handler, which builds
a synthetic `File` in-memory and hands it to the **existing** `loadFile()`
store action — so the sample goes through the real parser, the real column
detector, the real insight scanner, and lights up all 8 dashboards exactly
like a user-uploaded file.

### 2. Sample dataset generator — `lib/sample-data.ts` (new file)

Deterministic retail-sales dataset (seeded mulberry32 PRNG, so every click
produces an identical file → great for demos and caching):

- **1,350 rows · 13 columns · 131 KB** (parses in <50 ms)
- **18 months** of daily transactions (Jan 8 2024 → Jun 30 2025)
- Columns: `order_id, order_date, region, channel, segment, category,
  product, units, unit_price, discount_pct, revenue, cost, profit`
- Built-in **yearly seasonality**, **growth trend** (+32% over 540 days),
  **weekend bias**, per-category margins, and realistic price/unit spreads
- Enough dimensionality for every dashboard: KPIs, Trends + Forecast (dates),
  Correlations (numeric), Rankings (products/regions), Segments (channel
  × segment), Statistics (price/profit distributions), Explorer (pivots)

### 3. Landing-page polish

- **Version chip** updated `v3.0` → `v8.4` (hero + footer) to reflect the
  actual shipped version.
- **New "Said out loud" testimonial band** between Features and Live
  Demo — 3 cards in white / lime / blue, each with a quote, author, role.
  Calls out cross-filter, instant insight speed, and the multilingual
  explainer.
- **Hero meta row** gains a 4th chip — *No signup · instant demo* —
  which reinforces the friction-free promise alongside the sample CTA.
- **Footer's "Sample CSV"** link is now functional (was a dead `<span>`).

## Files changed

| File | Change |
|---|---|
| `lib/sample-data.ts` | **NEW** — deterministic retail-sales CSV generator + `buildSampleFile()` → `File` |
| `components/dataviz/LandingPage.tsx` | Import sample generator · add `handleSample()` · 4 new CTAs (hero / dropzone / nav / big-CTA / footer) · testimonials section · version bumps |

## Not touched (on purpose)

- `lib/dataviz-store.tsx`, `lib/dataviz-utils.ts`, parser → unchanged.
  The sample flows through the same `loadFile(File)` path as a real upload,
  so there is zero risk of a separate "demo mode" diverging from reality.
- All existing test-ids preserved. New test-ids added:
  `hero-sample-btn`, `dropzone-sample-btn`, `nav-sample`,
  `big-cta-sample`, `footer-sample`, `testimonials`, `testimonial-1/2/3`.

## Carries forward from v8.4

- Chart Explanation fix (Gemini 1.5 models retired → now on 2.5-flash family).
  See `CHANGES_v8_4_explain_chart_fix.md`.
