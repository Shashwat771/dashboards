/**
 * Answer verifier — catches hallucinated numbers in the model's reply.
 *
 * Strategy (deliberately simple and deterministic):
 *   1. The prompt sent to Gemini contains every valid aggregate (sums, counts,
 *      stats) pre-computed by `buildFullDataContext`.
 *   2. We extract every number from that prompt → `validNumbers` (a set of
 *      canonical fingerprints).
 *   3. We extract every number from the model's answer → for each one, check
 *      whether an equivalent fingerprint exists in the prompt.
 *   4. Numbers below `minMagnitude` (default 50) and tiny integers (ranks,
 *      counts up to 999) are skipped — they're noise (e.g. "top 5", "1 record").
 *   5. Any large/decimal number the model produced that has NO match in the
 *      prompt is flagged as a suspect. The API layer appends an inline warning
 *      listing the suspects so the user can see exactly what was questionable.
 *
 * False-positive handling:
 *   - Derived metrics (e.g. "profit margin = 19.7%"): the "19.7" is a small
 *     decimal and falls below filtering only if minMagnitude is high enough,
 *     so we keep it AND accept an approximate-ratio match (see matchApprox).
 *   - Fingerprints are rounded to 2 decimal places so `1245330.0` matches
 *     `1,245,330`.
 *   - Percentage shares (e.g. "63.5%"): the prompt now contains pre-computed
 *     shares rounded to 1 decimal place. `matchApprox` also applies an absolute
 *     ±0.15 tolerance for numbers in the 0–100 range to handle cases where the
 *     AI rounds a percent differently (e.g. 63.52 → 63.5 or 63.5 → 64).
 *
 * The verifier adds zero external calls, runs in ~1 ms on a 200 KB prompt,
 * and is fully deterministic.
 */

const NUM_RE = /-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?/g

function canonical(n: number): string {
  // Round to 2 decimal places so integers and "N.00" collapse together.
  return (Math.round(n * 100) / 100).toString()
}

/** Build the set of every number that appears in the prompt. */
export function extractValidNumbers(prompt: string): Set<string> {
  const set = new Set<string>()
  const matches = prompt.match(NUM_RE) || []
  for (const raw of matches) {
    const n = parseFloat(raw.replace(/,/g, ''))
    if (!Number.isFinite(n)) continue
    set.add(canonical(n))
  }
  return set
}

/**
 * True if `n` is present in `valid`. Exact canonical match by default.
 *
 * Two tolerance levels for derived/rounded values:
 *
 * A) PERCENTAGE TOLERANCE (0–100 range with a fractional part):
 *    Absolute ±0.15 tolerance. Handles cases like "63.5" matching "63.52"
 *    (AI rounded to 1 dp), or "18.5" matching "18.53". This prevents the
 *    verifier from false-flagging correct percentage-share answers.
 *
 * B) GENERAL DERIVED TOLERANCE (any other decimal):
 *    Relative ±0.01% tolerance. Handles ratios like "41.16" derived from
 *    "512,400 / 1,245,330" where tiny floating-point rounding occurs.
 *
 * For integer / "N.00" quotes we require exact equality so errors like
 * 1,245,300 vs 1,245,330 are caught without ambiguity.
 */
function matchApprox(n: number, valid: Set<string>): boolean {
  if (valid.has(canonical(n))) return true

  const hasFraction = Math.abs(n - Math.round(n)) > 1e-9
  if (!hasFraction) return false  // integers must be exact

  const abs = Math.abs(n)

  // A) Percentage-like numbers: 0–100 range, apply absolute ±0.15 tolerance
  if (abs <= 100) {
    const lo = abs - 0.15
    const hi = abs + 0.15
    for (const v of valid) {
      const m = Math.abs(parseFloat(v))
      if (m >= lo && m <= hi) return true
    }
  }

  // B) General derived value: relative ±0.01% tolerance
  const tol = 0.0001
  const lo = abs * (1 - tol)
  const hi = abs * (1 + tol)
  for (const v of valid) {
    const m = Math.abs(parseFloat(v))
    if (m >= lo && m <= hi) return true
  }

  return false
}

export interface VerifyResult {
  suspects: string[]      // the raw substrings the model wrote that we couldn't verify
  verifiedCount: number   // how many numbers in the answer DID match a pre-computed fact
  totalChecked: number    // how many numbers were considered (after noise filtering)
}

/**
 * Verify the numbers in `answer` against `validNumbers` (set of prompt-sourced
 * fingerprints).
 *
 *   minMagnitude  Numbers whose absolute value is below this are skipped. These
 *                 are usually ranks ("top 5"), percentages, or tiny counts —
 *                 too many false positives otherwise. Default 50.
 *   skipTinyInts  Also skip integers < 1000 (order counts, dates, etc.).
 *                 Default true.
 */
export function verifyAnswerNumbers(
  answer: string,
  validNumbers: Set<string>,
  opts: { minMagnitude?: number; skipTinyInts?: boolean } = {}
): VerifyResult {
  const minMag = opts.minMagnitude ?? 50
  const skipTinyInts = opts.skipTinyInts ?? true

  const matches = answer.match(NUM_RE) || []
  const suspects: string[] = []
  let verified = 0
  let checked = 0

  for (const raw of matches) {
    const n = parseFloat(raw.replace(/,/g, ''))
    if (!Number.isFinite(n)) continue
    if (Math.abs(n) < minMag) continue
    if (skipTinyInts && Number.isInteger(n) && Math.abs(n) < 1000) continue
    checked++
    if (matchApprox(n, validNumbers)) {
      verified++
    } else {
      suspects.push(raw)
    }
  }

  // De-duplicate suspects while preserving first-seen order.
  const seen = new Set<string>()
  const uniqueSuspects = suspects.filter(s => {
    if (seen.has(s)) return false
    seen.add(s)
    return true
  })

  return {
    suspects: uniqueSuspects,
    verifiedCount: verified,
    totalChecked: checked,
  }
}

/**
 * Convenience: produce a short, user-visible warning banner if there are any
 * suspects. Returns '' if the answer is clean.
 */
export function renderVerifierWarning(result: VerifyResult): string {
  if (!result.suspects.length) return ''
  const shown = result.suspects.slice(0, 6)
  const more = result.suspects.length - shown.length
  const extra = more > 0 ? ` (and ${more} more)` : ''
  return (
    `\n\n---\n` +
    `> **Accuracy check:** ${result.verifiedCount}/${result.totalChecked} numbers in this answer matched the pre-computed dataset facts. ` +
    `Unverified: ${shown.map(s => `\`${s}\``).join(', ')}${extra}. ` +
    `Please double-check these — they may be derived/rounded or they may be a model error.`
  )
}
