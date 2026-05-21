# v8.1 — Tooltip clarity + DuckDB fix

## Bug fixes

### 1. `lib/duckdb-client.ts` — RuntimeError: "loadingPromise is not defined"
Two issues in the original file:
- `loadingPromise` and `registeredFileHandle` were referenced inside `loadDataset()` but **never declared** at module scope.
- A duplicate / orphaned trailing block (`}}` + a second `resetDuckDB`) caused TypeScript parse errors.

Fix:
- Added the missing top-level `let loadingPromise: Promise<void> | null = null` and `let registeredFileHandle: string | null = null`.
- Removed the trailing duplicate block; kept a single canonical `resetDuckDB()` that resets both `loadedSignature` and `loadingPromise`.

Result: `Failed to load data into DuckDB: loadingPromise is not defined` is resolved. Datasets now load into DuckDB on first run, and reloading the same dataset is correctly idempotent / concurrent-safe.

## Labeling improvements

### 2. Tooltip: no more "Units Sold / Units Sold" duplicate (the screenshot bug)
When the bar's category label and the series dataKey were the same (small-multiples / "metric vs value" charts), the tooltip showed both, e.g.:

> **Units Sold**
> ▢ Units Sold: 51.683

The body row is now suppressed when the series name matches the category label — only the formatted value is shown. Tooltip is also given a `min-w-[140px]` so it doesn't squash on short numbers.

### 3. `smartFormat` now detects more percent-ish columns
Adds detection for:
- Literal `%` anywhere in the column name (e.g. `CV%`, `Margin %`).
- Stat acronyms / suffixes: `cv`, `coeff`, `coefficient_of_variation`, `_pct`, `_percent`, `_rate`.
- Currency: extra keywords (`earnings`, `income`, `expense`) and a leading `$`.

So `CV%: 51.683` now formats as `CV% 51.7%` (and "51.683" was the raw value being mis-formatted).

### 4. `prettyLabel()` for tooltips, table headers, x-axis ticks
- `units_sold` → `Units Sold`
- `avg_price` → `Avg Price`
- `CV%` → `CV%` (acronyms ≤ 6 chars stay untouched)
- `AOV` → `AOV`

Applied in: tooltip header + body, table column headers, bar chart x-axis ticks.

## Files touched
- `components/dataviz/AiSqlResult.tsx`
- `lib/duckdb-client.ts`

## Files NOT touched
- `lib/dataviz-store.tsx`, `lib/ai-sql-generator.ts`, `lib/ai-chart-picker.ts`
- All dashboards, AI panel, topbar, modals.
- API routes / SQL pipeline.

## Verification
- `tsc --noEmit` → **0 errors** across the entire codebase (was 2 in `duckdb-client.ts`).
