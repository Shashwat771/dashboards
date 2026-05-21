// Smoke test for the verifier — runs with ts-node / tsx.
// node --loader=ts-node/esm /app/work/verifier-smoketest.ts
// (or compile & run; we'll just use tsx below)

import { extractValidNumbers, verifyAnswerNumbers, renderVerifierWarning } from '../lib/ai-verifier'

const MOCK_PROMPT = `
PER-METRIC RANKINGS:
sum of revenue by region (5 categories):
  1. North: 1,245,330
  2. South: 987,412
  3. East: 654,201
  4. West: 432,100
  5. Central: 210,005

RECORD COUNT RANKINGS:
record count by category (3 categories):
  1. Electronics: 420 records
  2. Apparel: 310 records
  3. Food: 180 records

2D CROSS-TABULATIONS:
  category × region [SUM of revenue]:
    Electronics: North=512,400, South=312,100, East=210,000
    Apparel:     North=410,200, South=280,000
`

const valid = extractValidNumbers(MOCK_PROMPT)
console.log(`Extracted ${valid.size} valid fingerprints from prompt`)

const CASES: { name: string; answer: string }[] = [
  {
    name: '✅ CORRECT — every number is from the rankings',
    answer: 'Total revenue in North is **1,245,330**. Electronics in North is 512,400.',
  },
  {
    name: '❌ HALLUCINATED — model invented 777,777',
    answer: 'Top region is North at 1,245,330. The second-place region makes 777,777.',
  },
  {
    name: '⚠️ DERIVED — computed ratio, operands are in prompt',
    answer: 'Electronics share of North revenue = 512,400 / 1,245,330 = 41.1%.',
  },
  {
    name: '❌ WRONG TOTAL — 1,245,300 instead of 1,245,330',
    answer: 'North revenue is **1,245,300** (off by 30).',
  },
]

for (const c of CASES) {
  const r = verifyAnswerNumbers(c.answer, valid)
  console.log('\n' + '='.repeat(60))
  console.log(c.name)
  console.log('  answer:', c.answer)
  console.log('  checked:', r.totalChecked, '| verified:', r.verifiedCount, '| suspects:', r.suspects)
  const w = renderVerifierWarning(r)
  if (w) console.log('  warning:', w.split('\n').slice(0, 2).join(' '))
}
