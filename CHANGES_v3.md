# DataViz Studio v3 — Branded PDF Report

Adds a full-featured **Branded PDF Report** export to DataViz Studio. No existing
behaviour changed: CSV / JSON / PNG / single-view PDF still work exactly as before.

---

## What you get

A new **Report** option in the Export modal generates a multi-page, themed PDF
designed to be handed straight to a manager or client.

The report contains, in order:

| #   | Page                       | Contents                                                                                         |
| --- | -------------------------- | ------------------------------------------------------------------------------------------------ |
| 1   | **Cover**                  | Logo, dataset filename, rows analysed, total rows, column count, generation date, applied filters as pill list, accent footer bar |
| 2   | **Table of Contents**      | Auto-generated entries with dotted leaders + page numbers                                         |
| 3   | **AI Executive Summary**   | One Gemini call that summarises the dataset in 6–8 sentences (model: `gemini-2.5-flash-lite` → `gemini-2.5-flash` fallback, via the existing `/api/ai` route) |
| 4–12 | **Dashboard pages (×9)** | One page per tab — Summary · Overview · Trends · Segments · Statistics · Correlations · Rankings · Explorer · Timeline. Each page has 4 vector KPI boxes + chart screenshot |

### Theming

The PDF automatically follows the **current Light/Dark toggle**:

- **Dark theme:** deep `#04050a` background, accent `#7c3aed`, soft palette for KPIs.
- **Light theme:** clean `#f8f9fc` background, accent `#6d28d9`, deeper KPI palette tuned for paper.

### KPIs as styled boxes (not screenshots)

Every dashboard page renders **four native vector KPI cards** with:

- Coloured top stripe (per-card palette)
- Uppercase mono label
- Bold display value
- Sub-label

KPIs are **computed per tab** (using the same helpers as the dashboard) so the
report shows real numbers — not pixel screenshots that would blur on print.

### Page numbers + branded footer

Every page after the cover ends with `DataViz Studio · {filename}` on the left
and `Page X of Y` on the right, separated by a thin theme-aware divider.

---

## Files added / changed

### New

- `lib/pdf-report.ts` — pure builder. Exports `buildBrandedReport()`,
  `computeKpisForTab()`, `fetchAiExecutiveSummary()`, theme helpers, and types.
  Pages are drawn as **native vector** with `jsPDF`; only the chart area on
  each dashboard page is a captured image.

### Changed

- `components/dataviz/modals/ExportModal.tsx`
  - Added a 5th format button: **Report**.
  - Orchestrates the capture flow:
    1. Saves the currently-active tab.
    2. Iterates through all 9 dashboard tabs, switches the store via
       `setCurrentTab(tab)`, waits 900 ms for React + Chart.js to render, then
       captures with `html2canvas`.
    3. Restores the original tab.
    4. Optionally calls Gemini for the executive summary
       (toggle + optional inline API-key input — falls back to server-side
       `GEMINI_API_KEY` if blank).
    5. Hands everything to `buildBrandedReport()` and saves
       `{filename}_report.pdf`.
  - Live progress indicator (`Capturing Trends (3/9)…`,
    `Generating AI executive summary…`, etc.).
  - Theme detection via `next-themes`' `resolvedTheme` so the PDF matches the UI.

No other files were touched.

---

## Run locally

```bash
yarn install
cp .env.local.example .env.local   # add GEMINI_API_KEY for the AI page
yarn dev                           # http://localhost:3000
yarn build && yarn start           # production build (verified ✓)
```

To generate a report:

1. Upload a CSV / JSON / Excel file.
2. Click **↓ Export** in the topbar.
3. Pick **Report**.
4. (Optional) keep "Include AI Executive Summary" ticked and paste a Gemini key.
5. Click **Generate Report**.

You'll see live progress while each tab is captured; the PDF saves automatically.

---

## Verification

- `npx tsc --noEmit` → 0 errors
- `npx next build` → production build succeeds (3 routes generated)
- Existing CSV / JSON / PNG / single-view PDF exports still work — nothing was
  removed, just an additional format added.
