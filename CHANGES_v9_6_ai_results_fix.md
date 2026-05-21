# v9.6 — AI SQL & Text result fix

## What was broken
- "AI response missing required fields. Could not extract valid SQL and chart specifications from the response." appeared whenever you asked anything in **SQL + Chart** mode.
- The **Text Summary** mode could end up with a blank answer card when Gemini returned no tokens.

## Root cause
`app/api/ai-sql/route.ts` was using a Gemini `responseSchema` whose top-level fields
(`sql`, `chart`, `title`, `explanation`, `charts`) were ALL `nullable` with no `required`
list. Gemini 2.5 Flash, when given this kind of "everything is optional" schema,
sometimes returns `{}` or `{sql:null, chart:null, charts:null}` — perfectly valid
against the schema but useless to the validator below it. The route's loop
`if (!c?.sql || !c?.chart || !c?.title) continue` then dropped every row and
returned the misleading "missing required fields" error.

## Fix
1. **Dropped `responseSchema`.** Switched to `responseMimeType: 'application/json'`
   only and tightened the prompt with an explicit JSON shape and worked example.
2. **Robust JSON extractor.** Handles markdown fences (```json … ```), prose
   prefixes/suffixes, and finds the first balanced `{…}` block.
3. **Multi-part text concatenation.** Streams that split the JSON across
   `parts[]` are now joined before parsing.
4. **Last-resort recovery.** If JSON parsing fails entirely, the route now
   scans the raw response for the first `SELECT` / `WITH` statement and runs
   that as a `table` chart instead of erroring.
5. **Both legacy shapes accepted.** Top-level single-chart and `charts[]` array
   responses both work, as before.
6. **User key now retries the fallback model.** A user-pasted Gemini key used
   to fail hard on the first model error; it now also tries `gemini-2.5-flash-lite`
   before giving up.
7. **Higher token budget for text mode** (`maxOutputTokens: 1024 → 4096`) so
   long markdown answers no longer get truncated mid-sentence.
8. **Empty-stream safety net.** If the streaming endpoint produces zero text
   (Gemini safety filter, etc.), a clear error event is sent and the empty
   placeholder turn is removed from the chat.

## Files changed
- `app/api/ai-sql/route.ts`           — rewritten parser, prompt, and error path
- `app/api/ai/route.ts`               — token bump + empty-stream guard
- `components/dataviz/AiPanel.tsx`    — drop empty placeholder turn on stream end

No env var changes. Drop the folder in, `yarn`, `yarn dev` — your existing
`GEMINI_API_KEY*` keys keep working.
