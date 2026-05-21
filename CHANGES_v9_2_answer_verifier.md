# v9.2 — answer verifier

Every number in the AI's reply is now cross-checked against the pre-computed
dataset facts before the response is returned to the browser. Any digit the
model invented — including tiny off-by-N errors — is flagged inline next to
the answer, with the specific suspect substrings quoted.

## How it works

1. When the API route is called, the prompt sent to Gemini already contains
   PER-METRIC RANKINGS, RECORD COUNT RANKINGS, 2D CROSS-TABULATIONS,
   NUMERIC COLUMN STATISTICS and (for small datasets) FULL DATA — i.e. every
   legitimate number the AI could possibly quote.
2. `lib/ai-verifier.ts` → `extractValidNumbers(prompt)` parses the prompt into
   a set of canonical numeric fingerprints (two-decimal rounded so `1245330`
   matches `1,245,330`).
3. After Gemini returns, `verifyAnswerNumbers(text, fingerprints)` re-parses
   every number in the reply and checks each one against the fingerprint set.
   - Exact match required for integers / "N.00" values (catches off-by-30 etc.)
   - A very small 0.01 % tolerance is allowed only for numbers with a
     fractional component (divided ratios, percentages)
   - Numbers below 50 and tiny integers <1000 are skipped (ranks, counts in
     prose, dates)
4. If any number is un-matched, `renderVerifierWarning` appends an inline
   "Accuracy check" banner to the response listing the suspects.
5. The structured `{ suspects, verifiedCount, totalChecked }` result is also
   returned in the JSON body under `verifier`, for UI integration.

## Prompt change

The system prompt now tells the model that a verifier is running, and
instructs it to only quote numbers that appear in the pre-computed blocks. For
derived values (ratios, percentages) it must show the arithmetic on source
numbers that ARE in the blocks — the verifier accepts approximate matches
there.

## Smoke tests (scripts/verifier-smoketest.ts)

    ✅ Correct answer                                     → 0 suspects
    ❌ Hallucinated number (777,777 invented)            → flagged
    ⚠️  Derived ratio (41.1 % from two real operands)     → 0 suspects
    ❌ Off-by-30 (1,245,300 vs 1,245,330)                → flagged

Run `npx tsx scripts/verifier-smoketest.ts` to reproduce.

## Files changed

    lib/ai-verifier.ts                (new)
    scripts/verifier-smoketest.ts     (new)
    app/api/ai/route.ts               (import + invoke verifier + prompt note)
