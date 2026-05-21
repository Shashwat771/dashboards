// 10 local statistical scanners — all pure functions.
// They produce InsightFact[] in <500ms. Gemini never touches the numbers.

import { DataRow, ColumnInfo } from './dataviz-types'
import { InsightFact, InsightKind } from './insight-types'
import {
  sumCol, avgCol, stdCol, groupBy, getNum, getCat, getDate,
  pearson, detectOutliers, countNonNull, fmtNum,
} from './dataviz-utils'

// ───────────────────────── helpers ─────────────────────────
const numVals = (rows: DataRow[], col: string): number[] =>
  rows.map(r => parseFloat(String(r[col]))).filter(v => !isNaN(v) && isFinite(v))

const parseDate = (v: unknown): Date | null => {
  if (v == null) return null
  const d = new Date(String(v))
  return isNaN(d.getTime()) ? null : d
}

const fmtPct = (frac: number, signed = true): string => {
  const v = frac * 100
  const sign = signed && v > 0 ? '+' : ''
  return `${sign}${v.toFixed(v >= 10 ? 0 : 1)}%`
}

const fmtMult = (x: number): string => `${x.toFixed(x >= 10 ? 0 : 1)}×`

// ─────────────────── 1. Top Mover (MoM / WoW) ───────────────────
function scanTopMover(data: DataRow[], cols: ColumnInfo): InsightFact | null {
  if (!cols.dt.length || !cols.num.length) return null
  const dateCol = getDate(cols)
  const metric = getNum(cols, 0)

  // Bucket by month-key (YYYY-MM)
  const buckets: Record<string, number> = {}
  for (const r of data) {
    const d = parseDate(r[dateCol])
    if (!d) continue
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const v = parseFloat(String(r[metric]))
    if (isNaN(v)) continue
    buckets[key] = (buckets[key] || 0) + v
  }
  const keys = Object.keys(buckets).sort()
  if (keys.length < 2) return null
  const latest = buckets[keys[keys.length - 1]]
  const prev = buckets[keys[keys.length - 2]]
  if (!prev) return null
  const change = (latest - prev) / Math.abs(prev)
  if (Math.abs(change) < 0.05) return null // ignore tiny moves

  const tone = change > 0 ? 'positive' : 'critical'
  return {
    kind: 'top_mover',
    tone,
    metric,
    value: change,
    valueLabel: fmtPct(change),
    context: `${keys[keys.length - 1]} vs ${keys[keys.length - 2]}`,
    targetTab: 'trends',
    fallbackHeadline: `${metric} ${change > 0 ? 'up' : 'down'} ${fmtPct(change)} vs last month`,
    fallbackEvidence: `${keys[keys.length - 2]}: ${fmtNum(prev)} → ${keys[keys.length - 1]}: ${fmtNum(latest)}`,
    emoji: change > 0 ? '📈' : '📉',
  }
}

// ─────────────────── 2. Anomaly Spike (z > 3) ───────────────────
function scanAnomaly(data: DataRow[], cols: ColumnInfo): InsightFact | null {
  if (!cols.dt.length || !cols.num.length) return null
  const dateCol = getDate(cols)
  const metric = getNum(cols, 0)

  // Daily aggregates
  const daily: Record<string, number> = {}
  for (const r of data) {
    const d = parseDate(r[dateCol])
    if (!d) continue
    const key = d.toISOString().slice(0, 10)
    const v = parseFloat(String(r[metric]))
    if (isNaN(v)) continue
    daily[key] = (daily[key] || 0) + v
  }
  const entries = Object.entries(daily)
  if (entries.length < 5) return null

  const vals = entries.map(([, v]) => v)
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length
  const std = Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length)
  if (!std) return null

  let best: { date: string; v: number; z: number } | null = null
  for (const [date, v] of entries) {
    const z = (v - mean) / std
    if (!best || Math.abs(z) > Math.abs(best.z)) best = { date, v, z }
  }
  if (!best || Math.abs(best.z) < 3) return null

  const mult = mean ? best.v / mean : 0
  return {
    kind: 'anomaly',
    tone: 'warning',
    metric,
    value: best.z,
    valueLabel: fmtMult(mult),
    context: best.date,
    targetTab: 'timeline',
    fallbackHeadline: `${best.date} was ${fmtMult(mult)} the normal daily ${metric}`,
    fallbackEvidence: `Z-score ${best.z.toFixed(1)} (mean ${fmtNum(mean)}, value ${fmtNum(best.v)})`,
    emoji: '⚠️',
  }
}

// ─────────────────── 3. Outlier Rows (IQR) ───────────────────
function scanOutliers(data: DataRow[], cols: ColumnInfo): InsightFact | null {
  if (!cols.num.length) return null
  const metric = getNum(cols, 0)
  const { count } = detectOutliers(data, metric)
  if (count < 3) return null
  const pct = count / data.length
  return {
    kind: 'outliers',
    tone: 'warning',
    metric,
    value: count,
    valueLabel: `${count} rows`,
    secondary: pct,
    secondaryLabel: fmtPct(pct, false),
    targetTab: 'explorer',
    fallbackHeadline: `${count} outlier rows in ${metric}`,
    fallbackEvidence: `${fmtPct(pct, false)} of dataset · IQR method (1.5×)`,
    emoji: '🔍',
  }
}

// ─────────────────── 4. Strongest Correlation ───────────────────
function scanCorrelation(data: DataRow[], cols: ColumnInfo): InsightFact | null {
  if (cols.num.length < 2) return null
  let best: { a: string; b: string; r: number } | null = null
  for (let i = 0; i < cols.num.length; i++) {
    for (let j = i + 1; j < cols.num.length; j++) {
      const a = cols.num[i], b = cols.num[j]
      const xs: number[] = [], ys: number[] = []
      for (const row of data) {
        const x = parseFloat(String(row[a]))
        const y = parseFloat(String(row[b]))
        if (!isNaN(x) && !isNaN(y)) { xs.push(x); ys.push(y) }
      }
      if (xs.length < 5) continue
      const r = pearson(xs, ys)
      if (!best || Math.abs(r) > Math.abs(best.r)) best = { a, b, r }
    }
  }
  if (!best || Math.abs(best.r) < 0.7) return null
  const strength = Math.abs(best.r) > 0.9 ? 'very strong' : 'strong'
  return {
    kind: 'correlation',
    tone: 'info',
    metric: `${best.a} ↔ ${best.b}`,
    value: best.r,
    valueLabel: `r = ${best.r.toFixed(2)}`,
    targetTab: 'correlations',
    fallbackHeadline: `${best.a} ↔ ${best.b}: ${strength} ${best.r > 0 ? 'positive' : 'negative'}`,
    fallbackEvidence: `Pearson r = ${best.r.toFixed(2)} across ${data.length} rows`,
    emoji: '🔗',
  }
}

// ─────────────────── 5. Top Performer ───────────────────
function scanTopPerformer(data: DataRow[], cols: ColumnInfo): InsightFact | null {
  if (!cols.num.length || !cols.cat.length) return null
  const metric = getNum(cols, 0)
  const dim = getCat(cols, 0)
  const groups = groupBy(data, dim)
  const totals = Object.entries(groups).map(([k, rows]) => ({ k, v: sumCol(rows, metric) }))
  totals.sort((a, b) => b.v - a.v)
  if (!totals.length) return null
  const total = totals.reduce((s, t) => s + t.v, 0)
  if (!total) return null
  const top = totals[0]
  const share = top.v / total
  return {
    kind: 'top_performer',
    tone: 'positive',
    metric,
    value: top.v,
    valueLabel: fmtNum(top.v),
    secondary: share,
    secondaryLabel: fmtPct(share, false),
    context: `${dim} = ${top.k}`,
    targetTab: 'rankings',
    filterCol: dim,
    filterVal: top.k,
    fallbackHeadline: `${top.k} tops ${metric} at ${fmtNum(top.v)}`,
    fallbackEvidence: `${fmtPct(share, false)} of total · grouped by ${dim}`,
    emoji: '🏆',
  }
}

// ─────────────────── 6. Biggest Gap (variance) ───────────────────
function scanBiggestGap(data: DataRow[], cols: ColumnInfo): InsightFact | null {
  if (!cols.num.length || !cols.cat.length) return null
  const metric = getNum(cols, 0)
  let bestDim: { dim: string; ratio: number; topGroup: string; topStd: number; otherStd: number } | null = null
  for (const dim of cols.cat.slice(0, 3)) {
    const groups = groupBy(data, dim)
    const stds = Object.entries(groups)
      .map(([k, rows]) => ({ k, std: stdCol(rows, metric), n: rows.length }))
      .filter(g => g.n >= 3)
    if (stds.length < 2) continue
    stds.sort((a, b) => b.std - a.std)
    const top = stds[0]
    const others = stds.slice(1)
    const avgOther = others.reduce((s, x) => s + x.std, 0) / others.length
    if (!avgOther) continue
    const ratio = top.std / avgOther
    if (!bestDim || ratio > bestDim.ratio) {
      bestDim = { dim, ratio, topGroup: top.k, topStd: top.std, otherStd: avgOther }
    }
  }
  if (!bestDim || bestDim.ratio < 2) return null
  return {
    kind: 'biggest_gap',
    tone: 'warning',
    metric,
    value: bestDim.ratio,
    valueLabel: fmtMult(bestDim.ratio),
    context: `${bestDim.dim} = ${bestDim.topGroup}`,
    targetTab: 'segments',
    filterCol: bestDim.dim,
    filterVal: bestDim.topGroup,
    fallbackHeadline: `${bestDim.dim}=${bestDim.topGroup} has ${fmtMult(bestDim.ratio)} the variance of others`,
    fallbackEvidence: `Std dev ${fmtNum(bestDim.topStd)} vs avg ${fmtNum(bestDim.otherStd)} elsewhere`,
    emoji: '⚡',
  }
}

// ─────────────────── 7. Pareto (80/20) ───────────────────
function scanPareto(data: DataRow[], cols: ColumnInfo): InsightFact | null {
  if (!cols.num.length || !cols.cat.length) return null
  const metric = getNum(cols, 0)
  const dim = getCat(cols, 0)
  const groups = groupBy(data, dim)
  const totals = Object.entries(groups).map(([k, rows]) => sumCol(rows, metric)).sort((a, b) => b - a)
  if (totals.length < 4) return null
  const total = totals.reduce((s, v) => s + v, 0)
  if (!total) return null

  let cum = 0
  let n80 = 0
  for (let i = 0; i < totals.length; i++) {
    cum += totals[i]
    if (cum / total >= 0.8) { n80 = i + 1; break }
  }
  if (!n80) return null
  const share = cum / total
  // Only flag if Pareto-ish (top ≤ 30% of categories drive ≥80%)
  if (n80 / totals.length > 0.4) return null

  return {
    kind: 'pareto',
    tone: 'info',
    metric,
    value: n80,
    valueLabel: `Top ${n80}`,
    secondary: share,
    secondaryLabel: fmtPct(share, false),
    context: dim,
    targetTab: 'overview',
    fallbackHeadline: `Top ${n80} ${dim} = ${fmtPct(share, false)} of ${metric}`,
    fallbackEvidence: `Pareto pattern detected (${n80} of ${totals.length} categories)`,
    emoji: '◈',
  }
}

// ─────────────────── 8. Seasonality (weekday cycle) ───────────────────
function scanSeasonality(data: DataRow[], cols: ColumnInfo): InsightFact | null {
  if (!cols.dt.length || !cols.num.length) return null
  const dateCol = getDate(cols)
  const metric = getNum(cols, 0)
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const totals: number[] = [0, 0, 0, 0, 0, 0, 0]
  const counts: number[] = [0, 0, 0, 0, 0, 0, 0]
  for (const r of data) {
    const d = parseDate(r[dateCol])
    if (!d) continue
    const v = parseFloat(String(r[metric]))
    if (isNaN(v)) continue
    totals[d.getDay()] += v
    counts[d.getDay()] += 1
  }
  const avgs = totals.map((t, i) => (counts[i] ? t / counts[i] : 0))
  const meanAvg = avgs.reduce((a, b) => a + b, 0) / 7
  if (!meanAvg) return null
  let bestIdx = 0
  for (let i = 1; i < 7; i++) if (avgs[i] > avgs[bestIdx]) bestIdx = i
  const ratio = avgs[bestIdx] / meanAvg
  if (ratio < 1.4) return null
  return {
    kind: 'seasonality',
    tone: 'info',
    metric,
    value: ratio,
    valueLabel: fmtMult(ratio),
    context: days[bestIdx],
    targetTab: 'timeline',
    fallbackHeadline: `${days[bestIdx]}s are ${fmtMult(ratio)} the average day`,
    fallbackEvidence: `Avg ${metric} on ${days[bestIdx]}: ${fmtNum(avgs[bestIdx])} vs overall ${fmtNum(meanAvg)}`,
    emoji: '📅',
  }
}

// ─────────────────── 9. Data Quality (missingness) ───────────────────
function scanDataQuality(data: DataRow[], cols: ColumnInfo): InsightFact | null {
  let worst: { col: string; pct: number } | null = null
  for (const c of cols.all) {
    const filled = countNonNull(data, c)
    const empty = data.length - filled
    const pct = empty / data.length
    if (!worst || pct > worst.pct) worst = { col: c, pct }
  }
  if (!worst || worst.pct < 0.05) return null
  return {
    kind: 'data_quality',
    tone: 'warning',
    metric: worst.col,
    value: worst.pct,
    valueLabel: fmtPct(worst.pct, false),
    targetTab: 'summary',
    fallbackHeadline: `${worst.col} column is ${fmtPct(worst.pct, false)} empty`,
    fallbackEvidence: `Affects ${Math.round(worst.pct * data.length)} of ${data.length} rows`,
    emoji: '⚠️',
  }
}

// ─────────────────── 10. Forecast (linear trend) ───────────────────
function scanForecast(data: DataRow[], cols: ColumnInfo): InsightFact | null {
  if (!cols.dt.length || !cols.num.length) return null
  const dateCol = getDate(cols)
  const metric = getNum(cols, 0)

  const pts: { t: number; v: number }[] = []
  for (const r of data) {
    const d = parseDate(r[dateCol])
    if (!d) continue
    const v = parseFloat(String(r[metric]))
    if (isNaN(v)) continue
    pts.push({ t: d.getTime(), v })
  }
  if (pts.length < 10) return null
  pts.sort((a, b) => a.t - b.t)

  // Linear regression on time → value
  const n = pts.length
  const meanT = pts.reduce((s, p) => s + p.t, 0) / n
  const meanV = pts.reduce((s, p) => s + p.v, 0) / n
  let num = 0, den = 0
  for (const p of pts) { num += (p.t - meanT) * (p.v - meanV); den += (p.t - meanT) ** 2 }
  if (!den) return null
  const slope = num / den               // value per ms
  const intercept = meanV - slope * meanT
  const lastT = pts[n - 1].t
  const proj30 = slope * (lastT + 30 * 86400000) + intercept
  const lastV = pts[n - 1].v
  if (!lastV) return null
  const change = (proj30 - lastV) / Math.abs(lastV)
  if (Math.abs(change) < 0.05) return null
  return {
    kind: 'forecast',
    tone: change > 0 ? 'positive' : 'warning',
    metric,
    value: change,
    valueLabel: fmtPct(change),
    context: 'next 30 days',
    targetTab: 'trends',
    fallbackHeadline: `Linear trend projects ${fmtPct(change)} in next 30 days`,
    fallbackEvidence: `Slope-based forecast on ${n} data points`,
    emoji: change > 0 ? '↗' : '↘',
  }
}

// ───────────────── orchestrator ─────────────────
type Scanner = (data: DataRow[], cols: ColumnInfo) => InsightFact | null

const SCANNERS: { kind: InsightKind; fn: Scanner }[] = [
  { kind: 'top_mover',     fn: scanTopMover },
  { kind: 'anomaly',       fn: scanAnomaly },
  { kind: 'outliers',      fn: scanOutliers },
  { kind: 'correlation',   fn: scanCorrelation },
  { kind: 'top_performer', fn: scanTopPerformer },
  { kind: 'biggest_gap',   fn: scanBiggestGap },
  { kind: 'pareto',        fn: scanPareto },
  { kind: 'seasonality',   fn: scanSeasonality },
  { kind: 'data_quality',  fn: scanDataQuality },
  { kind: 'forecast',      fn: scanForecast },
]

export function runScanners(data: DataRow[], cols: ColumnInfo): InsightFact[] {
  const facts: InsightFact[] = []
  for (const { fn } of SCANNERS) {
    try {
      const f = fn(data, cols)
      if (f) facts.push(f)
    } catch {
      // a single scanner failing must never block the others
    }
  }
  return facts
}
