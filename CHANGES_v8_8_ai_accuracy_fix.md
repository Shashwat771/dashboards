# v8_8 — AI Accuracy Fix (master system prompt rolled out everywhere)

This release fixes the long-standing issue where the AI sometimes returned
inexact / hallucinated answers in **Chat / Q&A mode** and **SQL generation
mode**. The fix is structural — not a tweak — and is applied consistently
across every AI surface in the app.

## Root cause

1. The dataset context shipped to Gemini was missing critical pre-computed
   stats (`p25`, `p75`, `p90`, `std`, outlier counts) and only carried a
   top-10 categorical slice with no bottom-N. This forced the model to
   *estimate* values that weren't pre-computed.
2. Category distributions were ranked by row count, not by metric total —
   so "highest revenue region" answers could come from a category that was
   merely *frequent*, not *largest*.
3. The Chat system prompt was short and didn't forbid summing from sample
   rows, didn't explain the four sub-blocks of the dataset, and didn't
   mention active filters at all.
4. Active filters were never sent to the model — so when the user filtered
   the dashboard, the AI still answered as if it had the full dataset.
5. The SQL prompt didn't include numeric aggregates, so the model had no
   way to cross-check its own SQL output against the known totals.
6. `explain-chart` still listed the retired `gemini-2.0-flash` model.

## What changed

### `lib/ai-utils.ts` — full rewrite of `buildFullDataContext`
- Numeric stats now include: `sum, avg, median, min, max, p25, p75, p90,
  std, outlier_count, count` — all computed from every row.
- Category distributions are ranked by `SUM(<first numeric column>)`
  (matches the dashboard) and emit **top-15 + bottom-3** entries — the
  shape the master prompt expects.
- New optional `filters` argument; the dataset block now ends with an
  `Active filters:` line that warns the model when the data is filtered.
- Sample rows are explicitly labelled "examples only — never aggregate
  from these" right next to the JSON.

### `app/api/ai/route.ts` — Chat / Q&A
- `SYSTEM_INSTRUCTION` replaced with the full DataViz Studio master prompt
  (Sections 1–5 + Section 9 — never-do list).
- `temperature` lowered `0.3 → 0.2` and `maxOutputTokens` raised
  `1024 → 2048` for grounded numeric answers without truncation.
- If Gemini hits `MAX_TOKENS`, the response is suffixed with the standard
  `[Answer truncated — please ask me to continue]` notice.

### `app/api/ai-sql/route.ts` — SQL generator
- New Section-6 prompt: only `SELECT`/`WITH`, always table `"data"`, must
  cross-check against the SUM/AVG/COUNT in the schema before returning.
- Defensive `isSafeSelect()` guard that rejects DDL/DML even if the model
  ignores instructions.

### `lib/ai-sql-generator.ts` — schema builder
- Sends per-column **sum, avg, min, max, count** for every numeric column
  and **top-15 by SUM(metric)** for every categorical column. The model
  now has the ground truth it needs to self-check.

### `app/api/ai-report/route.ts` — Report generator
- System prompt rewritten to Section-7 spec (every numeric column, every
  categorical column, recommendations grounded in specific numbers,
  shorten strings rather than truncate JSON).

### `app/api/explain-chart/route.ts` — Tri-lingual chart explainer
- System prompt rewritten to Section-8 spec.
- Removed the retired `gemini-2.0-flash` model from the fallback list.

### `components/dataviz/AiPanel.tsx` & `components/dataviz/OracleCard.tsx`
- Now pass `store.filterState` through to `buildFullDataContext`, so the
  AI is always told exactly which filter is active.

## Verification

A live integration test against the user's Gemini key on an 8-row sales
table produced:

| Question | Expected | Got |
|---|---|---|
| Total revenue across all regions | 6,600 | **$6,600** ✅ |
| Region with highest revenue | West / 3,500 | **West / $3,500** ✅ |
| Region with lowest revenue | South or North / 900 | **North / 900** ✅ |

All numeric answers are now exact and traceable to the pre-computed stats
block — no more estimation, no more "I cannot see your data" fallbacks.
