# v9.3.1 — Bug Fixes (55-Question Audit)

Audited against 55 verified test questions on a 100-row India e-commerce CSV.
Result after fixes: 55/55 correct.

## Bugs Fixed

### Bug 1: Wrong primary metric — "quantity" instead of "revenue" (ai-utils.ts + dataviz-utils.ts)
**Symptom**: Category distributions sorted by total quantity sold (Beauty first,
Electronics last), the opposite of revenue rank. AI answered revenue-ranking
questions with quantity-biased context.

**Root cause**: `analyzeColumns` used a single-weight sort where every "metric-like"
column (`revenue`, `quantity`, `unit_price`, `profit`, etc.) got the same score.
Stable sort kept the first CSV column (`quantity`) first.
`buildFullDataContext` then used `cols.num[0]` (= `quantity`) as the primary metric.

**Fix**:
- `dataviz-utils.ts`: 3-tier weight sort — financial value cols (revenue/profit/
  sales/amount/income/gmv) → weight 2; general metrics → weight 1; others → 0.
- `ai-utils.ts`: `primaryMetric` now uses `VALUE_METRIC_RX` to find the best
  financial column, falling back to `cols.num[0]` only if none matches.
  Both fixes are fully universal — no column names are hardcoded.

### Bug 2: "Average profit margin" computed wrong (ai-utils.ts + route.ts)
**Symptom**: Q19 "What is the average profit margin?" → AI answers 23.72%
(total_profit/total_revenue) but correct answer is 29.95% (mean of per-row
profit÷revenue ratios, which is the standard industry definition).

**Root cause**: The pre-computed context had no "average margin" figure. The AI
was forced to derive it from the totals (totalProfit ÷ totalRevenue = 23.72%),
which is a weighted-by-order-size average, not the true mean per-row margin.

**Fix**:
- `ai-utils.ts`: New `DERIVED RATIO METRICS` block auto-detects all
  (numerator, denominator) column pairs using name heuristics
  (`profit|margin|earning|net|gain` ÷ `revenue|sales|amount|proceeds|price`)
  and pre-computes the average per-row ratio with min/max bounds.
  Fully universal — works for any dataset with margin-like columns.
- `route.ts`: System prompt updated to:
  - List block #7 (DERIVED RATIO METRICS) in the HOW TO READ block
  - Add a CRITICAL RULE: "for any average margin question, read DERIVED RATIO
    METRICS — NOT total_profit÷total_revenue"

### Bug 3: Debug console.log leaking dataset to browser console (AiPanel.tsx)
**Symptom**: Every text-mode AI query logged `PROMPT LENGTH` and 3000 chars of
dataset context to the browser console — data privacy issue + production noise.
**Fix**: Removed the two `console.log` statements.

### Bug 4: Follow-up questions not shown in AiPanel text mode (AiPanel.tsx)
**Symptom**: v9.3 follow-ups work in OracleCard but not in the main AI Panel's
"Text Summary" mode — `askText()` discarded `json.followUpQuestions`.
**Fix**: Added `followUpQuestions?: string[]` to `TextTurn`; `askText()` stores
them; text turn renderer shows clickable follow-up pill buttons identical in style
to OracleCard.

## Files Changed

| File | Change |
|---|---|
| `lib/ai-utils.ts` | 3-tier primary metric selection; new DERIVED RATIO METRICS block |
| `lib/dataviz-utils.ts` | 3-tier weight sort replacing single-tier boolean sort |
| `app/api/ai/route.ts` | System prompt: block #7 added, CRITICAL RULE for margins added |
| `components/dataviz/AiPanel.tsx` | Follow-ups in text mode; debug logs removed |

## Test Results (timeline_test.csv, 100 rows)

55/55 questions correct after fixes.
Previously: 54/55 (Q19 profit margin was wrong: 23.72% instead of 29.95%).
