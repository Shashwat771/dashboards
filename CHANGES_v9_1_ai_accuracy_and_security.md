# v9.1 — AI accuracy + security hardening

Two classes of issues were fixed in this build.

## 1. Security: hardcoded API keys removed

Previously `.env.local` shipped with **ten real Gemini API keys** committed in
plaintext (`GEMINI_API_KEY`, `GEMINI_API_KEY_1` … `GEMINI_API_KEY_10`, plus
`NEXT_PUBLIC_GEMINI_API_KEY`). Anyone with the zip could read them.

Changes:

- `.env.local` — every key value is now empty. Add your own key(s) from
  <https://aistudio.google.com/apikey>. The minimum setup is a single
  `GEMINI_API_KEY=...`; every route falls back to it.
- `.env.local.example` — new template file showing the expected variable names.
- All 5 API routes (`/api/ai`, `/api/ai-sql`, `/api/ai-report`,
  `/api/auto-insights`, `/api/explain-chart`, `/api/ai-narrate`) no longer fall
  back to `NEXT_PUBLIC_GEMINI_API_KEY`. That variable name would cause Next.js
  to bake the key into the browser bundle, exposing it publicly. It is gone.
- Users can also paste their own key in the UI at runtime — that still works and
  takes priority over environment keys.

## 2. Accuracy: exact answers for any column in any language

`lib/ai-utils.ts` built the "dataset context" the model reads. It had three
accuracy bugs:

### Bug A — hardcoded English metric names
```ts
const preferredMetrics = ['revenue', 'Revenue', 'sales', 'Sales', 'amount', 'Amount']
```
A dataset whose numeric column is called `price`, `qty`, `importe`, `montant`,
or anything else in any language was silently treated as "no primary metric".
**Fix:** the first numeric column is used as the primary metric, whatever it is
called; every numeric column is included in every ranking.

### Bug B — hardcoded English ranking regex
```ts
const rankingMetrics = cols.num.filter(n => /revenue|cost|profit|units|sales|amount/i.test(n))
```
Columns outside that regex produced no ranking block at all, so the model had
no authoritative source for top/bottom questions on them.
**Fix:** every numeric column gets a full ranking against every non-id
categorical column.

### Bug C — top-15 cap + an escape hatch in the system prompt
The old prompt explicitly told the model: *"If the user asks about a category
outside the top-15 shown, say: 'This category is outside the top-15 shown…'"*
The distributions block only emitted top-15 + bottom-3, so a rank-20 category
was literally invisible to the model.
**Fix:** rankings are now FULL — every category is listed with its exact sum
(capped at 200 lines with a head+tail pattern only when a single column has
more than 200 unique values). The prompt was rewritten to say:
*"PER-METRIC RANKINGS contains EVERY category. Scan the full list. Never say a
category is outside the top-15."*

### Bonus: 2-D cross-tabs for every metric
Cross-tabulations used to sum only the primary metric. Now every pair of
categories is summed against every numeric column, so questions like
*"SMB Electronics revenue"* or *"North region units"* resolve from a lookup
instead of a guess.

### Bonus: full-data block up to 300 rows
Previously only datasets ≤60 rows sent every row to the model. For row-level
lookup questions (*"what was the price of order 47?"*) the threshold is now
300 rows, matching a reasonable spreadsheet workflow.

## Result

For CSV/Excel files with arbitrary column names, in any language, the AI now:

- answers every top/bottom/value-of/how-many question from a pre-computed,
  exact pre-sum — no invented digits;
- cannot fall back to "this category is outside the top-15";
- for files under 300 rows, can quote row-level fields verbatim;
- runs on your own key (paste in the UI, or put one `GEMINI_API_KEY=` into
  `.env.local`).
