# v9.5 — AI Text Summary upgrade (streaming + brutalist redesign)

Touches **only** these files; SQL mode, charts, and follow-ups behavior are unchanged:

- `app/api/ai/route.ts` — switched to Gemini SSE (`streamGenerateContent?alt=sse`); pipes tokens to the client; emits a final `meta` event with `followUpQuestions`, `entities`, `verifier`, `truncated`. Keeps key rotation across `gemini-2.5-flash` → `gemini-2.5-flash-lite`.
- `components/dataviz/AiTextAnswer.tsx` — **new**. Brutalist cream surface (`#f4f4f0`, 2px ink border, hard `3px 3px 0 0 #111` shadow). `react-markdown` + `remark-gfm` rendering with the palette in the brief. Numeric chips (`/\$?[\d,]+(?:\.\d+)?[KMB%]?/`) inserted into text-only nodes (skips `<code>`/`<pre>`). Long-answer collapse @ 320px + `▾ SHOW FULL ANSWER`. Blinking caret `▋` while streaming.
- `components/dataviz/AiPanel.tsx` — replaces the dark answer block with `<AiTextAnswer />`. Adds:
  - Conversation chips (`Region: East`, `Period: 2024-Q3`, …) parsed by `/api/ai`.
  - Skeleton (3 ink bars + `STREAMING · GEMINI`) until first token.
  - Action toolbar: `↻ Regenerate · 📏 Shorter · 📐 Longer · 📊 Visualize · 📋 Copy · ⬇ MD`.
  - Per-turn `T+12s` timestamp (mono 9px, `0.14em` tracking) at the top-right.
  - Follow-up questions kept (rendered **below** the toolbar in brutalist pills).
- `package.json` — adds `react-markdown@^9` and `remark-gfm@^4`.

## Run locally

```bash
yarn install
yarn dev
```

`/api/ai` reads `GEMINI_API_KEY_1` / `GEMINI_API_KEY_2` (falls back to `GEMINI_API_KEY`), or accepts a per-request `apiKey` in the body. SSE response shape:

```
data: {"type":"token","text":"Total revenue is "}
data: {"type":"token","text":"**$1,245,330**"}
…
data: {"type":"meta","followUpQuestions":[...],"entities":["Region: East","Year: 2024"],"verifier":{...}}
data: {"type":"done"}
```

## data-testids added

`ai-text-answer · ai-text-caret · ai-text-show-full · ai-text-num-chip · ai-text-skeleton-{i} · ai-text-entities-{i} · ai-text-entity-{i}-{j} · ai-text-toolbar-{i} · ai-text-timestamp-{i} · ai-text-regenerate · ai-text-shorter · ai-text-longer · ai-text-visualize · ai-text-copy · ai-text-md`
