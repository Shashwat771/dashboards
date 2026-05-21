// Pre-computed aggregates for sub-5ms hover tooltip generation.
// Built once per chart from `explainData`, reused for every hover.

import type { ExplainChartData } from '@/components/dataviz/ExplainChartButton'

export interface HoverContext {
  chartType: string
  title: string
  xLabel?: string
  yLabel?: string

  labels: string[]
  values: number[] // primary series
  series?: Array<{ name: string; values: number[] }>

  total: number
  avg: number
  median: number
  std: number
  min: number
  max: number

  // index -> rank (1-based, 1 = highest)
  rankByIndex: number[]
  // index -> next-ranked value (the one immediately above this one)
  nextValueByIndex: number[]
  nextLabelByIndex: string[]

  // Pareto / sorted aggregates
  cumPctByIndex: number[] // cumulative share if data were ranked desc
  topLabel: string
  bottomLabel: string

  // Time-series helpers (computed when chart is line/area/timeline-ish)
  deltaByIndex: number[] // value - previous
  deltaPctByIndex: number[] // (value - previous) / previous * 100
  rollingByIndex: number[] // 7-period EWMA
  zScoreByIndex: number[]
  streakByIndex: number[] // signed; +N consecutive ups, -N consecutive downs

  fmt: (n: number) => string
}

const NUM_FMT = (n: number): string => {
  if (!Number.isFinite(n)) return '—'
  const abs = Math.abs(n)
  if (abs >= 1_000_000_000) return (n / 1_000_000_000).toFixed(2) + 'B'
  if (abs >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M'
  if (abs >= 10_000) return (n / 1000).toFixed(1) + 'k'
  if (abs >= 100) return n.toFixed(0)
  if (abs >= 1) return n.toFixed(2)
  return n.toFixed(3)
}

function clean(arr: (number | null | undefined)[] | undefined): number[] {
  if (!arr) return []
  return arr.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0))
}

function median(sorted: number[]): number {
  const n = sorted.length
  if (n === 0) return 0
  const mid = Math.floor(n / 2)
  return n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

function stddev(values: number[], avg: number): number {
  if (values.length < 2) return 0
  let s = 0
  for (const v of values) s += (v - avg) ** 2
  return Math.sqrt(s / values.length)
}

function ewma(values: number[], alpha = 0.3): number[] {
  const out: number[] = []
  let prev = values[0] ?? 0
  for (let i = 0; i < values.length; i++) {
    prev = i === 0 ? values[i] : alpha * values[i] + (1 - alpha) * prev
    out.push(prev)
  }
  return out
}

function buildStreaks(deltas: number[]): number[] {
  // For each index i, signed run-length of consecutive same-sign deltas ending at i.
  const out: number[] = new Array(deltas.length).fill(0)
  let run = 0
  let sign = 0
  for (let i = 0; i < deltas.length; i++) {
    const d = deltas[i]
    const s = d > 0 ? 1 : d < 0 ? -1 : 0
    if (s === 0) {
      run = 0
      sign = 0
    } else if (s === sign) {
      run += 1
    } else {
      sign = s
      run = 1
    }
    out[i] = sign * run
  }
  return out
}

export function buildHoverContext(d: ExplainChartData): HoverContext {
  const labels = (d.labels || []).map((l) => String(l))
  const values = clean(d.values)
  const series = d.series?.map((s) => ({ name: s.name, values: clean(s.values) }))

  const total = values.reduce((a, b) => a + b, 0)
  const n = values.length
  const avg = n ? total / n : 0
  const sorted = [...values].sort((a, b) => a - b)
  const med = median(sorted)
  const std = stddev(values, avg)
  const min = sorted[0] ?? 0
  const max = sorted[sorted.length - 1] ?? 0

  // Rank: idx -> 1..n (1 = highest)
  const indices = values.map((_, i) => i)
  indices.sort((a, b) => values[b] - values[a])
  const rankByIndex: number[] = new Array(n).fill(0)
  for (let r = 0; r < indices.length; r++) rankByIndex[indices[r]] = r + 1

  // nextValueByIndex / nextLabelByIndex: the rank-(k+1) item below this one
  const nextValueByIndex: number[] = new Array(n).fill(0)
  const nextLabelByIndex: string[] = new Array(n).fill('')
  for (let r = 0; r < indices.length; r++) {
    const i = indices[r]
    const j = indices[r + 1]
    nextValueByIndex[i] = j != null ? values[j] : 0
    nextLabelByIndex[i] = j != null ? labels[j] || '' : ''
  }

  // Cumulative pct in rank order, mapped back to original indices
  const cumPctByIndex: number[] = new Array(n).fill(0)
  let cum = 0
  for (let r = 0; r < indices.length; r++) {
    cum += values[indices[r]]
    cumPctByIndex[indices[r]] = total > 0 ? (cum / total) * 100 : 0
  }

  // Time-series helpers (always computed; cheap)
  const deltaByIndex: number[] = new Array(n).fill(0)
  const deltaPctByIndex: number[] = new Array(n).fill(0)
  for (let i = 1; i < n; i++) {
    const prev = values[i - 1]
    const cur = values[i]
    deltaByIndex[i] = cur - prev
    deltaPctByIndex[i] = prev !== 0 ? ((cur - prev) / Math.abs(prev)) * 100 : 0
  }
  const rollingByIndex = ewma(values, 0.3)
  const zScoreByIndex = values.map((v) => (std > 0 ? (v - avg) / std : 0))
  const streakByIndex = buildStreaks(deltaByIndex)

  const topIdx = indices[0]
  const bottomIdx = indices[indices.length - 1]

  return {
    chartType: d.chartType || 'bar',
    title: d.title,
    xLabel: d.xLabel,
    yLabel: d.yLabel,
    labels,
    values,
    series,
    total,
    avg,
    median: med,
    std,
    min,
    max,
    rankByIndex,
    nextValueByIndex,
    nextLabelByIndex,
    cumPctByIndex,
    topLabel: labels[topIdx] || '',
    bottomLabel: labels[bottomIdx] || '',
    deltaByIndex,
    deltaPctByIndex,
    rollingByIndex,
    zScoreByIndex,
    streakByIndex,
    fmt: NUM_FMT,
  }
}

// ────────────────────────────────────────────────────────────────────
// Global registry: ChartCard registers/deregisters by id; the global
// Chart.js plugin looks up by walking up canvas DOM to find data-dv-hover-id.
// ────────────────────────────────────────────────────────────────────
const REGISTRY = new Map<string, { ctx: HoverContext; accent: string }>()

export function registerHoverContext(id: string, ctx: HoverContext, accent: string): void {
  REGISTRY.set(id, { ctx, accent })
}

export function unregisterHoverContext(id: string): void {
  REGISTRY.delete(id)
}

export function lookupHoverContext(id: string): { ctx: HoverContext; accent: string } | undefined {
  return REGISTRY.get(id)
}
