# v8.4 — Chart Explanation Fix

## Bug

Clicking the **"💡 Explain"** button on any chart showed an error
(`Failed to explain` / `api_error` / 404 from Google), so the multilingual
(English / Hindi / Hinglish) chart explanation never loaded.

## Root Cause

`app/api/explain-chart/route.ts` was pinned to the old Gemini 1.5 family:

```ts
const models = ["gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-flash-8b"]
```

Google **retired** `gemini-1.5-flash` and `gemini-1.5-flash-8b` on
**September 24, 2025**. Calls to them now return:

```
404 NOT_FOUND
models/gemini-1.5-flash is not found for API version v1beta
```

All the other routes in this app (`/api/ai`, `/api/ai-report`,
`/api/ai-sql`, `/api/auto-insights`) had already been updated to the
`gemini-2.5-flash` family — only `explain-chart` was missed.

## Fix

1. **Updated model list** to the current generation, matching the rest
   of the app:

   ```ts
   const models = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"]
   ```

2. **Increased `maxOutputTokens`** from `900` → `2048`.
   `gemini-2.5-flash` uses internal "thinking tokens" that count against
   the budget; 900 was occasionally leaving no room to emit the final
   JSON after the model finished reasoning.

3. **Hardened the JSON parser** (`tryParseLanguages` +
   `coerceToBulletString`). Gemini sometimes returns the three languages
   as arrays of bullets instead of a single newline-joined string. The
   old code did `String(arr)` which produced ugly comma-joined text.
   Now arrays are joined with `\n` and each item is prefixed with `• `
   if missing.

4. **Tightened the system prompt** to explicitly require a single string
   (not an array) for each language, reducing the chance of hitting the
   fallback path above.

## Files changed

- `app/api/explain-chart/route.ts`

## Verified

- `POST /api/explain-chart` now returns `{ english, hindi, hinglish }`
  populated for bar / line / pie chart payloads.
- Tested against the user's own Gemini API key
  (`AIzaSy…Hawnj4`) — 200 OK, valid multilingual bullets.
- UI `"Failed to explain"` / warning banner no longer appears on first
  click of the 💡 Explain button.
