# DataViz Studio v5 — Dark Luxury Intelligence Report

## What's new
A brand-new **AI Intelligence Report** generator that produces a 12-section, board-grade analytical report rendered in a "Dark Luxury Intelligence" design system (Bloomberg Terminal × McKinsey × Apple).

### Highlights
- **New topbar action**: `✦ Report` button (gold gradient) launches the configurator.
- **Configurator modal** captures Report Title, Primary Metric, Currency ($/€/£/₹/¥), Tone (Executive / Analyst / Simple), User Goal, Date Range, and an optional Gemini key.
- **New API route** `POST /api/ai-report` builds a deterministic dataset context (numeric stats, categorical distributions, Pearson r, time buckets, sample rows) and calls Gemini 2.5 Flash with a strict JSON-only mega-prompt for all 12 sections.
- **New page** `/report` renders the structured response with full Dark Luxury design — Syne / Epilogue / JetBrains Mono fonts, gold accents, glass nav, scroll-progress bar, KPI shimmer, animated risk pulses, correlation heatmap, what-if scenario cards, 30/60/90-day timeline, north-star metric.
- **Print-to-PDF**: built-in `Download PDF` button (browser native print) with bespoke `@media print` styles that flip the report to a clean light theme suitable for Fortune-500 distribution.

### 12 Sections rendered
1. Executive Summary (with bolded key numbers)
2. Dataset Fingerprint (confidence score + reasoning)
3. Statistical Deep Dive (every numeric column · totals, percentiles, std dev, CV, skew, IQR outliers)
4. Trend & Time-Series (MoM growth, trajectory, peak/trough, projection, inflection points)
5. Segment Performance (every categorical column, ranked, with LEADER/STRONG/AVERAGE/WEAK/CRITICAL badges and progress bars)
6. Pareto & Concentration (80/20 + risk score)
7. Correlation Matrix (color-graded heatmap with Pearson r per pair)
8. Anomaly & Risk Detection (severity-ranked, pulsing CRITICAL items, quantified impact)
9. Opportunity Matrix (top 5 with priority score)
10. Benchmarking & What-If Scenarios (Conservative · Realistic · Aggressive cards)
11. Strategic Recommendations (exactly 6, P0/P1/P2 badges, structured What/Why/How/Impact/Timeframe/RiskIfIgnored)
12. Conclusion + 30-60-90 day plan + north-star metric + analysis confidence rating

## Files
**New**
- `app/api/ai-report/route.ts`
- `app/report/page.tsx`
- `app/report/report-styles.css`
- `components/dataviz/AiReportModal.tsx`
- `lib/ai-report-types.ts`
- `lib/ai-report-utils.ts`

**Modified**
- `components/dataviz/Topbar.tsx` (new `✦ Report` button)
- `components/dataviz/Dashboard.tsx` (mount the new modal)

## Setup
Same as before — set `GEMINI_API_KEY` in `.env.local` (or paste a key in the modal). The report uses Gemini 2.5 Flash by default and falls back to Flash-Lite on rate-limit. Output is constrained to JSON via `responseMimeType: "application/json"` and `maxOutputTokens: 8192`.
