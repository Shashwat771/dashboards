import { DataRow, ColumnInfo, FilterState } from './dataviz-types'

/**
 * Builds the full dataset context sent to Gemini.
 *
 * ACCURACY STRATEGY
 * -----------------
 * Every aggregate (sum, avg, count, top-N, bottom-N, "who is the highest/lowest",
 * "what is the value of X in category Y") is PRE-COMPUTED here from the full
 * filtered dataset. The model is told — in the system prompt — to NEVER compute
 * aggregates from sample rows; it must read the exact number from the pre-computed
 * rankings block below.
 *
 * Blocks emitted (in order):
 *   1. Schema — every column + detected type
 *   2. Numeric column statistics — sum, avg, median, min, max, p25/p75/p90, std, outliers, count
 *      Plus: "count of non-zero rows" for numeric columns that have zeros (e.g. discount_pct)
 *   3. Category distributions — count + all numeric sums per category, FULLY ranked
 *      (capped at 200 lines for huge cardinalities with a middle "…" marker)
 *   4. Per-metric × per-category rankings — FULL list, sorted, every numeric × every
 *      non-id category. This is the authoritative source the model quotes from.
 *   5. Count rankings — "most records by X" full list per category
 *   6. 2-D cross-tabs — every pair of categories × every numeric metric (capped)
 *   7. TEMPORAL BREAKDOWNS — when date columns exist: monthly/yearly record counts
 *      and sums of every numeric column. Authoritative source for "which month had
 *      the highest/lowest X" and "how many orders in <month>".
 *   8. DERIVED RATIO METRICS — pre-computed average per-row ratios (e.g. avg profit margin)
 *   9. Rows — full data if ≤300 rows, otherwise first/mid/last sample
 *  10. Active filters
 *
 * Column-name heuristics are language-agnostic: we do NOT hard-code "revenue" /
 * "sales" / "amount". Every numeric column is treated as a valid metric.
 */
export function buildFullDataContext(
  data: DataRow[],
  cols: ColumnInfo,
  fileName: string,
  filters?: FilterState
): string {
  const rows = data.length
  const allCols = cols.all || []

  // ---- Schema ----
  const schema = allCols.map(c => `\n  - ${c} (${detectColType(c, data, cols)})`).join('')

  // ---- Numeric stats (full distribution) ----
  const numStats = cols.num.map(c => {
    const vals = data.map(r => parseFloat(String(r[c]))).filter(v => Number.isFinite(v))
    if (!vals.length) return ''
    const sorted = [...vals].sort((a, b) => a - b)
    const n = sorted.length
    const sum = vals.reduce((a, b) => a + b, 0)
    const avg = sum / n
    const median = pct(sorted, 50)
    const p25 = pct(sorted, 25)
    const p75 = pct(sorted, 75)
    const p90 = pct(sorted, 90)
    const min = sorted[0]
    const max = sorted[n - 1]
    const std = Math.sqrt(vals.reduce((a, b) => a + (b - avg) ** 2, 0) / n)
    const iqr = p75 - p25
    const lo = p25 - 1.5 * iqr
    const hi = p75 + 1.5 * iqr
    const outliers = vals.filter(v => v < lo || v > hi).length
    // Count of non-zero rows — important for columns like discount_pct where many rows are 0
    const nonZeroCount = vals.filter(v => v !== 0).length
    const nonZeroNote = (nonZeroCount < n)
      ? `, non_zero_count=${nonZeroCount} (rows where ${c} > 0)`
      : ''
    return `\n  ${c}: sum=${fmt(sum)}, avg=${fmt(avg)}, median=${fmt(median)}, min=${fmt(min)}, max=${fmt(max)}, p25=${fmt(p25)}, p75=${fmt(p75)}, p90=${fmt(p90)}, std=${fmt(std)}, outliers=${outliers}, count=${n}${nonZeroNote}`
  }).filter(Boolean).join('')

  // Non-id category columns (skip primary-key-like columns from rankings — they'd
  // produce one row per record which is useless for aggregates).
  const idLike = (c: string) => /(^|_)id$|^id$|uuid|guid/i.test(c)
  const rankingCats = cols.cat.filter(c => !idLike(c))

  // ---- Category distributions: FULL ranking (language-agnostic metric choice) ----
  // Pick the most business-relevant numeric column as the "primary metric" for
  // ordering the distribution block. Prefer financial value columns (revenue,
  // profit, sales, amount, income, earnings) over count/quantity/price columns
  // so that categories are ranked by value generated, not items sold.
  // Falls back to cols.num[0] for datasets with no recognisable value column.
  const VALUE_METRIC_RX = /revenue|profit|sales|income|earning|turnover|gmv|amount|proceeds/i
  const primaryMetric: string | undefined =
    cols.num.find(c => VALUE_METRIC_RX.test(c)) ?? cols.num[0]

  const catStats = rankingCats.map(c => {
    const groups: Record<string, { count: number; sums: Record<string, number> }> = {}
    for (const r of data) {
      const k = String(r[c] ?? '')
      if (!k) continue
      if (!groups[k]) groups[k] = { count: 0, sums: {} }
      groups[k].count += 1
      for (const num of cols.num) {
        const v = parseFloat(String(r[num]))
        if (Number.isFinite(v)) {
          groups[k].sums[num] = (groups[k].sums[num] || 0) + v
        }
      }
    }
    const entries = Object.entries(groups)
    if (!entries.length) return ''
    const sorted = entries.sort((a, b) => {
      const av = primaryMetric ? (a[1].sums[primaryMetric] || 0) : a[1].count
      const bv = primaryMetric ? (b[1].sums[primaryMetric] || 0) : b[1].count
      return bv - av
    })
    const total = sorted.length
    const fmtRow = ([k, v]: [string, { count: number; sums: Record<string, number> }]) => {
      const parts = cols.num.map(n => `${n}=${fmt(v.sums[n] || 0)}`).join(', ')
      return `${k}: ${parts}, n=${v.count}`
    }
    // Cap extremely high cardinalities to keep the prompt under the token budget.
    const CAP = 200
    let lines: string
    if (total <= CAP) {
      lines = sorted.map(fmtRow).join(' | ')
    } else {
      const head = sorted.slice(0, 150).map(fmtRow).join(' | ')
      const tail = sorted.slice(-30).map(fmtRow).join(' | ')
      lines = `${head} | …(${total - 180} more mid-rank categories omitted)… | ${tail}`
    }
    const orderBy = primaryMetric ? `SUM(${primaryMetric})` : 'count'
    return `\n  ${c} [${total} unique, ranked by ${orderBy}]: ${lines}`
  }).filter(Boolean).join('')

  // ---- Per-metric × per-category FULL rankings (authoritative) ----
  // Each block starts with a QUICK LOOKUP line listing the top-5 entries so the
  // AI can answer "highest", "second highest", "third highest" etc. without
  // having to parse the numbered list and risk off-by-one errors.
  const metricRankings = cols.num.map(metric => {
    return rankingCats.map(c => {
      const groups: Record<string, number> = {}
      for (const r of data) {
        const k = String(r[c] ?? '')
        if (!k) continue
        const v = parseFloat(String(r[metric]))
        if (Number.isFinite(v)) groups[k] = (groups[k] || 0) + v
      }
      const sorted = Object.entries(groups).sort((a, b) => b[1] - a[1])
      // Cap very long rankings.
      const CAP = 200
      let display: [string, number][]
      let note = ''
      if (sorted.length <= CAP) {
        display = sorted
      } else {
        display = [...sorted.slice(0, 150), ...sorted.slice(-30)]
        note = `  …(${sorted.length - 180} mid-rank omitted)…\n`
      }
      // Quick-lookup summary: top 5 with ordinal labels so "second highest" is unambiguous
      const ORDINALS = ['highest','2nd highest','3rd highest','4th highest','5th highest']
      const quickLookup = sorted.slice(0, Math.min(5, sorted.length))
        .map(([k, v], i) => `${ORDINALS[i]}=${k}(${fmt(v)})`)
        .join(', ')
      const lines = display.map(([k, v], i) => {
        const rank = i < 150 ? i + 1 : sorted.length - (display.length - 1 - i)
        return `  ${rank}. ${k}: ${fmt(v)}`
      }).join('\n')
      return `sum of ${metric} by ${c} (${sorted.length} categories) — QUICK LOOKUP: ${quickLookup}\n${note}${lines}`
    }).join('\n\n')
  }).join('\n\n')

  // ---- Count rankings (full, per category) ----
  // Same QUICK LOOKUP prefix so "second most orders" / "third most" is unambiguous.
  const countRankings = rankingCats.map(c => {
    const groups: Record<string, number> = {}
    for (const r of data) {
      const k = String(r[c] ?? '')
      if (!k) continue
      groups[k] = (groups[k] || 0) + 1
    }
    const sorted = Object.entries(groups).sort((a, b) => b[1] - a[1])
    const CAP = 200
    const display = sorted.length <= CAP
      ? sorted
      : [...sorted.slice(0, 150), ...sorted.slice(-30)]
    const note = sorted.length > CAP ? `  …(${sorted.length - 180} mid-rank omitted)…\n` : ''
    // Quick-lookup summary: top 5 with ordinal labels
    const ORDINALS = ['most','2nd most','3rd most','4th most','5th most']
    const quickLookup = sorted.slice(0, Math.min(5, sorted.length))
      .map(([k, v], i) => `${ORDINALS[i]}=${k}(${v})`)
      .join(', ')
    const lines = display.map(([k, v], i) => {
      const rank = i < 150 ? i + 1 : sorted.length - (display.length - 1 - i)
      return `  ${rank}. ${k}: ${v} records`
    }).join('\n')
    return `record count by ${c} (${sorted.length} categories) — QUICK LOOKUP: ${quickLookup}\n${note}${lines}`
  }).join('\n\n')

  // ---- 2-D cross-tabs: every pair × every numeric metric (capped) ----
  const crossTabBlock = (() => {
    if (rankingCats.length < 2 || !cols.num.length) return ''
    const lines: string[] = [
      '\n\n2D CROSS-TABULATIONS (use for any question combining two categorical dimensions — e.g. "SMB Electronics revenue"):',
    ]
    const catCols = rankingCats.slice(0, 5)
    const pairs: [string, string][] = []
    for (let i = 0; i < catCols.length; i++) {
      for (let j = i + 1; j < catCols.length; j++) {
        pairs.push([catCols[i], catCols[j]])
      }
    }
    const MAX_PAIRS = 8
    const MAX_ROWS_PER_PIVOT = 40
    for (const [colA, colB] of pairs.slice(0, MAX_PAIRS)) {
      for (const metric of cols.num) {
        const pivot: Record<string, Record<string, number>> = {}
        for (const r of data) {
          const a = String(r[colA] ?? '')
          const b = String(r[colB] ?? '')
          if (!a || !b) continue
          if (!pivot[a]) pivot[a] = {}
          const v = parseFloat(String(r[metric]))
          if (Number.isFinite(v)) {
            pivot[a][b] = (pivot[a][b] || 0) + v
          }
        }
        lines.push(`\n  ${colA} × ${colB} [SUM of ${metric}]:`)
        const entries = Object.entries(pivot).slice(0, MAX_ROWS_PER_PIVOT)
        for (const [aVal, bMap] of entries) {
          const parts = Object.entries(bMap)
            .sort((x, y) => y[1] - x[1])
            .map(([bVal, sum]) => `${bVal}=${fmt(sum)}`)
            .join(', ')
          lines.push(`    ${aVal}: ${parts}`)
        }
      }
    }
    return lines.join('\n')
  })()

  // ---- TEMPORAL BREAKDOWNS: monthly and yearly aggregates from date columns ----
  // This is the authoritative source for ANY question about a time period:
  //   "which month had the highest revenue?", "how many orders in January?",
  //   "what was the total profit in March?", etc.
  // Date columns are excluded from rankingCats (they'd produce one row per date),
  // so we pre-compute month-level and year-level summaries here.
  const temporalBlock = (() => {
    if (!cols.dt.length || !rows) return ''
    const lines: string[] = ['\n\nTEMPORAL BREAKDOWNS — AUTHORITATIVE source for any question about months, years, or time periods.']
    lines.push('Use these pre-computed values for "which month/year had the highest/lowest X" and "how many records in <period>" questions.')
    lines.push('Do NOT count from FULL DATA rows — always read from here.')

    for (const datCol of cols.dt) {
      // --- Monthly breakdowns ---
      const monthCounts: Record<string, number> = {}
      const monthSums: Record<string, Record<string, number>> = {}
      const yearCounts: Record<string, number> = {}
      const yearSums: Record<string, Record<string, number>> = {}

      for (const r of data) {
        const raw = String(r[datCol] ?? '').trim()
        if (!raw) continue
        const d = new Date(raw)
        if (isNaN(d.getTime())) continue

        // Month key: "YYYY-MM (MonthName)"
        const year = d.getFullYear()
        const month = d.getMonth() + 1
        const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December']
        const monthKey = `${year}-${String(month).padStart(2,'0')} (${monthNames[month-1]})`
        const yearKey = String(year)

        monthCounts[monthKey] = (monthCounts[monthKey] || 0) + 1
        yearCounts[yearKey] = (yearCounts[yearKey] || 0) + 1
        if (!monthSums[monthKey]) monthSums[monthKey] = {}
        if (!yearSums[yearKey]) yearSums[yearKey] = {}

        for (const numCol of cols.num) {
          const v = parseFloat(String(r[numCol]))
          if (Number.isFinite(v)) {
            monthSums[monthKey][numCol] = (monthSums[monthKey][numCol] || 0) + v
            yearSums[yearKey][numCol] = (yearSums[yearKey][numCol] || 0) + v
          }
        }
      }

      const monthEntries = Object.entries(monthCounts).sort(([a], [b]) => a.localeCompare(b))
      const yearEntries = Object.entries(yearCounts).sort(([a], [b]) => a.localeCompare(b))

      if (monthEntries.length > 1) {
        lines.push(`\nMonthly record counts by ${datCol} (sorted chronologically):`)
        for (const [mk, cnt] of monthEntries) {
          lines.push(`  ${mk}: ${cnt} records`)
        }
        for (const numCol of cols.num) {
          const sorted = [...monthEntries].sort((a, b) => (monthSums[b[0]][numCol] || 0) - (monthSums[a[0]][numCol] || 0))
          lines.push(`\nMonthly sum of ${numCol} by ${datCol} (ranked highest to lowest):`)
          for (const [mk] of sorted) {
            lines.push(`  ${mk}: ${fmt(monthSums[mk][numCol] || 0)}`)
          }
        }
      }

      if (yearEntries.length > 1) {
        lines.push(`\nYearly record counts by ${datCol}:`)
        for (const [yk, cnt] of yearEntries) {
          lines.push(`  ${yk}: ${cnt} records`)
        }
        for (const numCol of cols.num) {
          const sorted = [...yearEntries].sort((a, b) => (yearSums[b[0]][numCol] || 0) - (yearSums[a[0]][numCol] || 0))
          lines.push(`\nYearly sum of ${numCol} by ${datCol} (ranked highest to lowest):`)
          for (const [yk] of sorted) {
            lines.push(`  ${yk}: ${fmt(yearSums[yk][numCol] || 0)}`)
          }
        }
      }
    }
    return lines.join('\n')
  })()

  // ---- Row block: full data for small sets, sampled for large ----
  let rowsBlock = ''
  const MAX_FULL = 300
  if (rows <= MAX_FULL) {
    rowsBlock = `\nFULL DATA (all ${rows} rows — use this to answer row-level lookup questions exactly):\n${JSON.stringify(data)}`
  } else {
    const head = data.slice(0, 40)
    const tail = data.slice(-20)
    const mid: DataRow[] = []
    const pool = data.slice(40, rows - 20)
    const targetMid = 40
    const step = Math.max(1, Math.floor(pool.length / targetMid))
    for (let i = 0; i < pool.length && mid.length < targetMid; i += step) mid.push(pool[i])
    rowsBlock =
      `\nSAMPLE ROWS (examples only — first ${head.length}, middle ${mid.length}, last ${tail.length} of ${rows}; ` +
      `do NOT compute totals from these — use the rankings above):\n` +
      `FIRST:\n${JSON.stringify(head)}\nMIDDLE:\n${JSON.stringify(mid)}\nLAST:\n${JSON.stringify(tail)}`
  }

  // ---- Derived ratio metrics (e.g. average profit margin per row) ----
  // Detects pairs of numeric columns where one is a "value" column and another is
  // a "base" column, then computes the average per-row ratio. This is important
  // because "average profit margin" = mean(profit/revenue per row) is different
  // from total_profit/total_revenue — the AI must quote the pre-computed value.
  //
  // Heuristic (fully universal — no column names hardcoded):
  //   numerator candidates: columns whose name suggests a partial value
  //     (profit, margin, earnings, net, gain, income, contribution, gross)
  //   denominator candidates: columns whose name suggests a total base
  //     (revenue, sales, turnover, gmv, amount, proceeds, income, price)
  // For each valid pair both columns must have data in the same rows.
  const numeratorRx  = /profit|margin|earning|net|gain|contribution|gross/i
  const denominatorRx = /revenue|sales|turnover|gmv|amount|proceeds|price/i
  const derivedMetricsLines: string[] = []
  for (const numCol of cols.num.filter(c => numeratorRx.test(c))) {
    for (const denCol of cols.num.filter(c => denominatorRx.test(c) && c !== numCol)) {
      const ratios: number[] = []
      for (const r of data) {
        const n = parseFloat(String(r[numCol]))
        const d = parseFloat(String(r[denCol]))
        if (Number.isFinite(n) && Number.isFinite(d) && d !== 0) {
          ratios.push((n / d) * 100)
        }
      }
      if (ratios.length < 2) continue
      const avgRatio = ratios.reduce((a, b) => a + b, 0) / ratios.length
      const minRatio = Math.min(...ratios)
      const maxRatio = Math.max(...ratios)
      derivedMetricsLines.push(
        `  avg ${numCol}/${denCol} margin (mean of per-row ${numCol}÷${denCol}×100, ${ratios.length} rows): ${fmt(avgRatio)}%` +
        ` [min=${fmt(minRatio)}%, max=${fmt(maxRatio)}%]`
      )
    }
  }
  const derivedBlock = derivedMetricsLines.length
    ? `\n\nDERIVED RATIO METRICS — AUTHORITATIVE source for any "average margin / average rate / average ratio" question.\nDo NOT compute margin as total_profit÷total_revenue — use the per-row average below:\n${derivedMetricsLines.join('\n')}`
    : ''

  // ---- Percentage shares block ----
  // Pre-compute what percentage of the total each category contributes for every
  // numeric column × categorical column pair. This lets the AI quote "63.5%" from
  // a pre-computed fact rather than deriving it (and risking rounding mismatches
  // with the verifier). Shares are rounded to 1 decimal place — matching how the
  // AI naturally expresses percentages — and also stored at 2 dp for the verifier.
  const pctShareLines: string[] = []
  for (const numCol of cols.num) {
    const totalForCol = data.reduce((s, r) => {
      const v = parseFloat(String(r[numCol]))
      return s + (Number.isFinite(v) ? v : 0)
    }, 0)
    if (totalForCol === 0) continue

    for (const catCol of cols.cat.filter(c => !idLike(c))) {
      const groups: Record<string, number> = {}
      for (const r of data) {
        const k = String(r[catCol] ?? '')
        if (!k) continue
        const v = parseFloat(String(r[numCol]))
        groups[k] = (groups[k] ?? 0) + (Number.isFinite(v) ? v : 0)
      }
      const sorted = Object.entries(groups).sort((a, b) => b[1] - a[1])
      if (!sorted.length) continue

      pctShareLines.push(`\n  ${numCol} share by ${catCol}:`)
      for (const [k, v] of sorted) {
        const share1dp = Math.round((v / totalForCol) * 1000) / 10   // 1 dp
        const share2dp = Math.round((v / totalForCol) * 10000) / 100 // 2 dp
        // Emit both so the verifier can match whichever precision the AI uses
        pctShareLines.push(`    ${k}: ${share1dp}% (${share2dp}%) of total ${numCol}`)
      }
    }
  }
  const pctShareBlock = pctShareLines.length
    ? `\n\nPERCENTAGE SHARES — AUTHORITATIVE source for any "what % of total / what share / what proportion" question.\nFor every category column × numeric column, the exact percentage share is listed (rounded to 1 decimal place).\nUse these verbatim — do NOT divide ranking values yourself:${pctShareLines.join('\n')}`
    : ''

  // ---- Active filters block ----
  let filterBlock = '\nActive filters: none'
  if (filters) {
    const entries = Object.entries(filters).filter(([, v]) => v != null && v !== '' && v !== 'all')
    if (entries.length) {
      const pairs = entries.map(([k, v]) => `${k}=${String(v)}`).join(', ')
      filterBlock =
        `\nActive filters: ${pairs}\n` +
        `IMPORTANT: All statistics, distributions, rankings and sample rows above reflect ONLY the filtered subset.`
    }
  }

  return `===DATASET===
File: "${fileName}"
Total rows (after filters): ${rows}
Columns (${allCols.length}):${schema}

NUMERIC COLUMN STATISTICS (computed from ALL ${rows} filtered rows — 100% accurate):${numStats || '\n  (none)'}

CATEGORY DISTRIBUTIONS (computed from ALL ${rows} filtered rows — full ranking):${catStats || '\n  (none)'}

PER-METRIC RANKINGS — AUTHORITATIVE source for any highest/lowest/most/least/top-N/bottom-N/value-of question.
Every category is listed with its exact sum. Quote the exact number from here verbatim:
${metricRankings || '  (no numeric columns to rank)'}

RECORD COUNT RANKINGS — authoritative source for any "how many / most records / least records" question:
${countRankings || '  (no categorical columns to rank)'}
${crossTabBlock}${temporalBlock}${derivedBlock}${pctShareBlock}
${rowsBlock}
${filterBlock}
===END DATASET===`
}

// ---------- helpers ----------

function pct(sortedAsc: number[], p: number): number {
  if (!sortedAsc.length) return 0
  const idx = (p / 100) * (sortedAsc.length - 1)
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  if (lo === hi) return sortedAsc[lo]
  const frac = idx - lo
  return sortedAsc[lo] * (1 - frac) + sortedAsc[hi] * frac
}

/**
 * Format a number for the AI context block.
 * IMPORTANT: Always use 'en-US' locale explicitly — never undefined/system locale.
 * On servers in non-English locales, toLocaleString(undefined) can produce
 * period-separated thousands (e.g. "1.730.858") or comma decimals ("160,70"),
 * which breaks the verifier's number parser and confuses the AI.
 */
function fmt(n: number): string {
  if (!Number.isFinite(n)) return String(n)
  if (Math.abs(n) >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
  if (Number.isInteger(n)) return n.toString()
  return n.toFixed(2)
}

function detectColType(col: string, data: DataRow[], cols?: ColumnInfo): string {
  if (cols) {
    if (cols.num.includes(col)) return 'numeric'
    if (cols.dt.includes(col)) return 'date'
    if (cols.cat.includes(col)) return 'categorical'
  }
  const sample = data.slice(0, 20).map(r => r[col]).filter(v => v != null)
  if (!sample.length) return 'unknown'
  const numCount = sample.filter(v => !isNaN(Number(v))).length
  if (numCount / sample.length > 0.8) return 'numeric'
  const dateCount = sample.filter(v => !isNaN(Date.parse(String(v)))).length
  if (dateCount / sample.length > 0.7) return 'date'
  return 'categorical'
}
