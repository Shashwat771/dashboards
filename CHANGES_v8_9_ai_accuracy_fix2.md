# v8.9 — AI Accuracy Fixes (round 2)

This release closes the remaining accuracy/reliability bugs flagged after v8.8.

## ❌ → ✅  Fixed (CRITICAL)

### 1. Conversation history is now sent to the API
**File:** `components/dataviz/AiPanel.tsx` — `askText()`
The system prompt promised multi-turn memory but `askText()` was sending only the
current question. We now build a `CONVERSATION HISTORY` block from the last 6
text turns and prepend it to the prompt before "Current question:". Follow-ups
like "now break that down" or "what about East?" now resolve against history.

### 2. Gemini API key now persists across refreshes
**File:** `components/dataviz/Dashboard.tsx`
`geminiApiKey` is now hydrated from `localStorage('GEMINI_API_KEY')` on mount and
written back on every change. This is the same key slot `ExplainChartButton`
reads from, so the two components are guaranteed to be in sync.

### 3. DuckDB stale-table bug (filter change with same row count)
**Files:** `lib/duckdb-client.ts`, `components/dataviz/AiPanel.tsx`
`datasetSignature()` now accepts a `filterSig` parameter and includes it in the
cache key. `AiPanel` builds a stable signature from `filterState`, `crossFilter`,
and `outlierExcluded` and passes it to every `loadDataset()` call. Two filters
producing the same row count no longer collide.

## ⚠️ → ✅  Fixed (HIGH)

### 4. Chat temperature lowered to 0.1
**File:** `app/api/ai/route.ts`
`generationConfig.temperature` lowered from 0.2 → 0.1 for stable numeric answers.
`ai-report` and `explain-chart` keep their narrative-friendly temperatures.

### 5. SQL grounding sample raised to 20 rows
**File:** `lib/ai-sql-generator.ts`
`buildSchemaPrompt()` now samples 20 rows (was 5). This gives the model better
visibility into ID formats, date formats, and string casing for `WHERE` clauses.

### 6. Query timeout raised + "Still working…" + Retry button
**Files:** `lib/duckdb-client.ts`, `components/dataviz/AiPanel.tsx`
- `QUERY_TIMEOUT_MS` raised from 5000 → 15000 ms.
- After 3s of loading, the AI panel now shows a "still working, complex queries
  can take a few seconds…" hint.
- On any error the panel now shows a `↻ Retry` button that re-runs the last
  question.

## 🔵 → ✅  Fixed (LOW)

### 7. Auto-Insights `humanized:false` is now visible in the UI
**Files:** `lib/dataviz-store.tsx`, `components/dataviz/IntelligenceBrief.tsx`
The store now tracks `insightHumanized` from the `/api/auto-insights` response.
When it's `false` and insights are visible, the Intelligence Brief shows a
yellow banner: "AI unavailable — showing template insights. Add a Gemini API
key in 'Ask Your Data' to get humanized commentary."

---

## How to test

1. **Conversation memory** — Open Ask Your Data → 💬 Text Summary, ask
   "What's the total revenue?", then ask "now break that down by region".
   The second answer should reference the first total instead of treating it as
   a fresh question.
2. **API-key persistence** — Paste a key into the Gemini Key field, refresh
   the browser, open the panel again — the key should still be there.
   ExplainChartButton on any chart should also now be unlocked.
3. **DuckDB filter cache** — Apply a filter that returns N rows, run a SQL
   question. Apply a *different* filter that happens to return exactly N rows,
   run the same SQL — you should get the new filter's answer (previously got
   the stale answer).
4. **Template insights banner** — Open the app with `GEMINI_API_KEY` blank in
   `.env.local` and no key pasted in the UI. Upload a CSV — the Intelligence
   Brief now shows a yellow ⚠ banner above the cards.
