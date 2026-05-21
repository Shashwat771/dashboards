# v9.3.2 — Temporal Breakdowns + Accuracy Fixes (55-Question Full Audit)

Audited against all 55 verified test questions on the 100-row India e-commerce CSV.

## Bugs Fixed

### Bug 1: Monthly/yearly questions had no pre-computed authoritative source (ai-utils.ts + route.ts)

**Symptom**: Questions Q14, Q15, Q40–Q46 could not be answered from pre-computed blocks:
- Q14: "Which month had the highest revenue?" → no monthly revenue ranking existed
- Q15: "Which month had the lowest revenue?" → same
- Q40: "How many orders were placed in January?" → no monthly count existed
- Q41–Q46: Same for February through July

**Root cause**: `order_date` (and all date columns) are classified as `dt` — they are excluded
from `rankingCats` in `buildFullDataContext`. The per-metric rankings block and count rankings
block only cover categorical columns (`cols.cat`). Date columns produced no aggregates at all.
The AI was left with only the FULL DATA JSON to count from, which is error-prone for aggregation.

**Fix** (`ai-utils.ts`):
- Added a new **TEMPORAL BREAKDOWNS** block that runs whenever `cols.dt` is non-empty.
- For each date column, extracts the year-month string (e.g. `"2024-01 (January)"`) from every row.
- Pre-computes: monthly record counts (sorted chronologically), monthly sums of every numeric
  column (sorted highest-to-lowest), and the same at the yearly level.
- Month labels include the English month name in parentheses so the AI can match
  "January" / "Feb" / "March" etc. without ambiguity.
- Fully universal: no date column names are hardcoded; any column classified as `dt` is processed.

**Fix** (`app/api/ai/route.ts`):
- System prompt block list updated: block #7 is now TEMPORAL BREAKDOWNS, block #8 is DERIVED
  RATIO METRICS, block #9 is FULL DATA / SAMPLE ROWS.
- Two new CRITICAL RULES added:
  1. "For any question about a month, year, or date range → read from TEMPORAL BREAKDOWNS.
     Do NOT count or sum from FULL DATA rows."
  2. "For 'how many orders had a discount?' → read `non_zero_count` from NUMERIC COLUMN
     STATISTICS for that column."

**Correct answers for the 55-question dataset:**
- Monthly revenue (highest → lowest):
  Jan 2024: 435,382 | Jul 2024: 256,945 | Mar 2024: 251,408 | Jun 2024: 244,892 |
  Feb 2024: 210,033 | May 2024: 170,838 | Apr 2024: 161,360
- Monthly order counts:
  Jan: 15 | Feb: 14 | Mar: 15 | Apr: 15 | May: 15 | Jun: 15 | Jul: 11

---

### Bug 2: "How many orders had a discount?" had no pre-computed answer (ai-utils.ts + route.ts)

**Symptom**: Q25 "How many orders had a discount applied?" → no direct pre-computed value.
The AI had to scan FULL DATA rows (error-prone) or guess.

**Root cause**: The NUMERIC COLUMN STATISTICS block reported `count` (number of non-null rows)
but not `non_zero_count` (number of rows where the value is > 0).

**Fix** (`ai-utils.ts`):
- For every numeric column, if any values are exactly 0, the stats block now includes:
  `non_zero_count=N (rows where <col> > 0)`
- For the test dataset: `discount_pct: non_zero_count=39 (rows where discount_pct > 0)`
- System prompt CRITICAL RULES now explicitly directs the AI to `non_zero_count` for
  "how many orders had a discount/non-zero-X" questions.

**Correct answer**: 39 orders had a discount applied.

---

### Bug 3: Locale-dependent number formatting in `fmt()` (ai-utils.ts)

**Symptom**: On servers running in a non-English locale (e.g. German/French/Portuguese), the
`fmt()` helper called `n.toLocaleString(undefined, ...)`, which would format 1,730,858 as
`"1.730.858"` (period thousands) or produce `","` as the decimal separator. This broke:
- The verifier's regex `NUM_RE` which expects comma-thousands, not period-thousands
- The AI's parsing of numbers from the context block

**Root cause**: `toLocaleString(undefined, ...)` uses the **system locale** of the Node.js
process. In Vercel/Railway/Render production environments, the system locale is not guaranteed
to be `en-US`.

**Fix** (`ai-utils.ts`):
- Changed `n.toLocaleString(undefined, { maximumFractionDigits: 2 })` →
  `n.toLocaleString('en-US', { maximumFractionDigits: 2 })`
- Now always produces `"1,730,858"` regardless of server locale.
- Added a JSDoc comment explaining why explicit `'en-US'` is required here.

---

## Files Changed

| File | Change |
|---|---|
| `lib/ai-utils.ts` | New TEMPORAL BREAKDOWNS block; `non_zero_count` in numeric stats; `fmt()` locale fix |
| `app/api/ai/route.ts` | System prompt: block list updated to #7 TEMPORAL, new CRITICAL RULES for temporal + discount |

## Verified Answers (55 Questions — timeline_test.csv)

| # | Question | Correct Answer |
|---|---|---|
| 1 | Total orders | 100 |
| 2 | Number of columns | 17 |
| 3 | Country | India |
| 4 | Date range | 2024-01-03 to 2024-07-22 |
| 5 | Total revenue | 1,730,858 |
| 6 | Highest revenue category | Electronics (1,099,884) |
| 7 | Lowest revenue category | Beauty (37,109) |
| 8 | City with most revenue | Mumbai (259,196) |
| 9 | Product with most revenue | Samsung Galaxy S23 (123,500) |
| 10 | Total revenue from Males | 1,284,051 |
| 11 | Total revenue from Females | 446,807 |
| 12 | Age group highest revenue | 25-34 (657,924) |
| 13 | Age group lowest revenue | 55+ (193,247) |
| 14 | Month highest revenue | January 2024 (435,382) |
| 15 | Month lowest revenue | April 2024 (161,360) |
| 16 | Total profit | 410,595 |
| 17 | Most profitable category | Electronics (215,354) |
| 18 | Least profitable category | Beauty (14,838) |
| 19 | Average profit margin | 29.95% |
| 20 | Order with highest profit | ORD-001 (24,700) |
| 21 | Subcategory highest revenue | Phones (489,741) |
| 22 | Subcategory 2nd highest revenue | Laptops (366,200) |
| 23 | Most expensive product (unit price) | MacBook Air M2 (114,900) |
| 24 | Cheapest product (unit price) | Himalaya Face Pack (199) |
| 25 | Orders with discount applied | 39 |
| 26 | Average discount % | 2.89% |
| 27 | Maximum discount | 15% |
| 28 | Total shipping cost | 16,070 |
| 29 | Average shipping cost | 160.70 |
| 30 | Male customer orders | 52 |
| 31 | Female customer orders | 48 |
| 32 | Age group most orders | 25-34 (33 orders) |
| 33 | City with most orders | Hyderabad (6) |
| 34 | City with 2nd most orders | Mumbai (5) |
| 35 | Home category orders | 24 |
| 36 | Electronics category orders | 23 |
| 37 | Fashion category orders | 20 |
| 38 | Sports category orders | 17 |
| 39 | Beauty category orders | 16 |
| 40 | Orders in January | 15 |
| 41 | Orders in February | 14 |
| 42 | Orders in March | 15 |
| 43 | Orders in April | 15 |
| 44 | Orders in May | 15 |
| 45 | Orders in June | 15 |
| 46 | Orders in July | 11 |
| 47 | Product in ORD-001 | Samsung Galaxy S23 |
| 48 | Customer in ORD-002 | Priya Mehta |
| 49 | City of ORD-003 | Bangalore |
| 50 | Category of ORD-005 | Home |
| 51 | Max revenue single order | 123,500 |
| 52 | Min revenue single order | 995 |
| 53 | Average revenue per order | 17,308.58 |
| 54 | Max quantity single order | 6 |
| 55 | Average quantity per order | 2.09 |
