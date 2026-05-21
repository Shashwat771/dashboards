# v9.3 — Suggested Follow-up Questions

After every Oracle answer, the AI now appends 3 context-aware follow-up
questions that the user can click to instantly ask next — no typing required.

## How it works

1. The system prompt in `app/api/ai/route.ts` now instructs Gemini to append
   exactly 3 follow-up questions at the end of every response using markers:
   ```
   FOLLOWUP_1: <question>
   FOLLOWUP_2: <question>
   FOLLOWUP_3: <question>
   ```
2. The server parses these lines via `parseFollowUps()` before returning the
   response, strips them from the displayed answer text, and returns them
   separately as `followUpQuestions: string[]` in the JSON body.
3. `OracleCard.tsx` reads `json.followUpQuestions` and renders clickable
   pill buttons below the answer. Clicking any one immediately fires `ask()`
   with that question — behaves identically to typing and pressing Ask AI.

## Follow-up question rules (enforced via system prompt)

- Specific to the actual columns and values in the dataset (no generic placeholders)
- Each digs deeper into the answer or explores a related angle
- Never repeats the original question
- Max 80 characters each

## Files changed

| File | Change |
|---|---|
| `app/api/ai/route.ts` | Added `FOLLOWUP_1/2/3` instruction block to system prompt; added `parseFollowUps()` helper; returns `followUpQuestions` in JSON response |
| `components/dataviz/OracleCard.tsx` | Added `followUps` state; renders follow-up chips below the answer with `data-testid="oracle-followup-{i}"` |

## No breaking changes

- All existing exports, types, and API fields are preserved
- The `verifier` field still works unchanged
- If Gemini omits the FOLLOWUP lines (e.g. on a very short answer or error),
  `followUpQuestions` is simply an empty array and nothing is rendered
- `analyzeLocally()` fallback is unchanged (no follow-ups on local fallback)
