'use client'

import { useMemo, useState, useEffect } from 'react'
import { Line, Bar } from 'react-chartjs-2'
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement, PointElement, Filler, Tooltip, Legend } from 'chart.js'
import { useDataViz } from '@/lib/dataviz-store'
import { fmtNum } from '@/lib/dataviz-utils'
import { alpha } from '@/lib/dataviz-types'
import { KPIRow } from '../KPICard'
import { ChartCard, ChartGrid, SectionLabel, InsightBox, InsightsGrid } from '../ChartCard'

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Filler, Tooltip, Legend)

type Grain = 'day' | 'month' | 'quarter' | 'year'

function tlGrainKey(dateStr: unknown, grain: Grain): string {
  if (dateStr == null || dateStr === '') return '(blank)'
  const s = String(dateStr).trim()
  let yr: number | null = null, mo: number | null = null, dy: number | null = null

  let m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/)
  if (m) { yr = +m[1]; mo = +m[2]; dy = +m[3] }
  if (!yr) { m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/); if (m) { dy = +m[1]; mo = +m[2]; yr = +m[3] } }
  if (!yr) { m = s.match(/^(\d{4})[-\/.](\d{1,2})$/); if (m) { yr = +m[1]; mo = +m[2]; dy = 1 } }
  if (!yr) { m = s.match(/^(\d{4})$/); if (m) { yr = +m[1]; mo = 1; dy = 1 } }
  if (!yr) { const dt = new Date(s); if (!isNaN(dt.getTime())) { yr = dt.getFullYear(); mo = dt.getMonth() + 1; dy = dt.getDate() } }
  if (!yr) return s

  if (grain === 'year') return String(yr)
  if (grain === 'quarter') return `${yr}-Q${Math.ceil((mo || 1) / 3)}`
  if (grain === 'month') return `${yr}-${String(mo).padStart(2, '0')}`
  return `${yr}-${String(mo).padStart(2, '0')}-${String(dy || 1).padStart(2, '0')}`
}

export function TimelineDashboard() {
  const { filteredData, columns } = useDataViz()
  const numericColumns = columns.num
  const dateColumns = columns.dt.length ? columns.dt : [...columns.cat, ...columns.all].filter((v, i, a) => a.indexOf(v) === i).slice(0, 10)

  const [dateCol, setDateCol] = useState('')
  const [metric, setMetric] = useState('')
  const [grain, setGrain] = useState<Grain>('month')
  const [mode, setMode] = useState<'abs' | 'pct' | 'cum'>('abs')
  const [showAvg, setShowAvg] = useState(true)
  const [showForecast, setShowForecast] = useState(false)
  const [showAnomaly, setShowAnomaly] = useState(true)

  useEffect(() => {
    if (!dateCol && dateColumns.length) setDateCol(dateColumns[0])
    if (!metric && numericColumns.length) setMetric(numericColumns[0])
  }, [dateColumns, numericColumns, dateCol, metric])

  const tl = useMemo(() => {
    if (!dateCol || !metric || !filteredData.length) return null

    const map = new Map<string, { sum: number; count: number }>()
    filteredData.forEach(r => {
      const k = tlGrainKey(r[dateCol], grain)
      if (k === '(blank)') return
      const v = Number(r[metric]) || 0
      const ex = map.get(k) || { sum: 0, count: 0 }
      map.set(k, { sum: ex.sum + v, count: ex.count + 1 })
    })

    const sorted = [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    const labels = sorted.map(([k]) => k)
    const sums = sorted.map(([, v]) => v.sum)
    const counts = sorted.map(([, v]) => v.count)

    let vals = sums
    if (mode === 'pct') vals = sums.map((v, i) => i === 0 ? 0 : (sums[i - 1] ? ((v - sums[i - 1]) / Math.abs(sums[i - 1])) * 100 : 0))
    else if (mode === 'cum') { let s = 0; vals = sums.map(v => (s += v)) }

    return { labels, sums, vals, counts }
  }, [filteredData, dateCol, metric, grain, mode])

  const stats = useMemo(() => {
    if (!tl) return null
    const { sums, vals, counts } = tl
    const totalSum = sums.reduce((a, b) => a + b, 0)
    const totalCount = counts.reduce((a, b) => a + b, 0)
    const periods = sums.length
    const mean = vals.reduce((a, b) => a + b, 0) / (vals.length || 1)
    const std = Math.sqrt(vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / (vals.length || 1))
    const peak = vals.length ? Math.max(...vals) : 0
    const peakIdx = vals.indexOf(peak)
    const netChg = vals.length > 1 && vals[0] ? ((vals[vals.length - 1] - vals[0]) / Math.abs(vals[0])) * 100 : 0
    return { totalSum, totalCount, periods, mean, std, peak, peakIdx, netChg }
  }, [tl])

  const mainChart = useMemo(() => {
    if (!tl || !stats) return null
    const { labels, vals } = tl

    // Forecast (linear regression)
    const fPts = 5
    const n = vals.length
    let sX = 0, sY = 0, sXY = 0, sX2 = 0
    vals.forEach((y, x) => { sX += x; sY += y; sXY += x * y; sX2 += x * x })
    const slope = n * sX2 - sX * sX !== 0 ? (n * sXY - sX * sY) / (n * sX2 - sX * sX) : 0
    const intercept = (sY - slope * sX) / (n || 1)
    const fVals = showForecast ? Array.from({ length: fPts }, (_, i) => Math.max(0, slope * (n + i) + intercept)) : []
    const fKeys = Array.from({ length: fPts }, (_, i) => `+${i + 1}`)

    const allLabels = showForecast ? [...labels, ...fKeys] : labels
    const mainData = showForecast ? [...vals, ...Array(fPts).fill(null)] : vals
    const fcData = showForecast ? [...Array(Math.max(0, n - 1)).fill(null), vals[n - 1], ...fVals] : []
    const avgLine = showAvg ? allLabels.map(() => stats.mean) : []
    const anomalyData = showAnomaly
      ? allLabels.map((_, i) => i < n && Math.abs(vals[i] - stats.mean) > 2 * stats.std ? vals[i] : null)
      : []

    const datasets: Record<string, unknown>[] = [
      {
        label: metric, data: mainData,
        borderColor: '#5b8dee', backgroundColor: alpha('#5b8dee', 0.18),
        fill: true, tension: 0.4, pointRadius: labels.length > 40 ? 0 : 3, borderWidth: 2.5,
      },
    ]
    if (showAvg) datasets.push({ label: 'Average', data: avgLine, borderColor: '#f5c542', backgroundColor: 'transparent', fill: false, tension: 0, pointRadius: 0, borderWidth: 1.5, borderDash: [6, 4] })
    if (showForecast) datasets.push({ label: 'Forecast', data: fcData, borderColor: '#9b7ff4', backgroundColor: alpha('#9b7ff4', 0.12), fill: true, tension: 0.35, pointRadius: 4, borderWidth: 2, borderDash: [5, 3] })
    if (showAnomaly && anomalyData.some(v => v != null)) datasets.push({ label: 'Anomaly', data: anomalyData, borderColor: '#f2506a', backgroundColor: alpha('#f2506a', 0.8), fill: false, showLine: false, pointRadius: 7, pointStyle: 'triangle' })

    return { labels: allLabels, datasets }
  }, [tl, stats, metric, showAvg, showForecast, showAnomaly])

  const pvpChart = useMemo(() => {
    if (!tl || tl.vals.length < 4) return null
    const { labels, vals } = tl
    const half = Math.floor(vals.length / 2)
    const cur = vals.slice(half), prev = vals.slice(0, half)
    return {
      labels: labels.slice(half),
      datasets: [
        { label: 'Current', data: cur, borderColor: '#5b8dee', backgroundColor: alpha('#5b8dee', 0.18), fill: true, tension: 0.4, pointRadius: 2, borderWidth: 2 },
        { label: 'Previous', data: prev.slice(0, cur.length), borderColor: '#f5c542', backgroundColor: alpha('#f5c542', 0.1), fill: true, tension: 0.4, pointRadius: 2, borderWidth: 2, borderDash: [4, 3] },
      ],
    }
  }, [tl])

  const countChart = useMemo(() => {
    if (!tl) return null
    return {
      labels: tl.labels,
      datasets: [{ label: 'Records', data: tl.counts, backgroundColor: alpha('#2dd4aa', 0.7), borderRadius: 5 }],
    }
  }, [tl])

  const baseOpts = {
    responsive: true, maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      legend: { display: true, labels: { color: '#6d7f9e', font: { size: 10 }, boxWidth: 8, usePointStyle: true } },
      tooltip: { backgroundColor: '#101520', titleColor: '#e2eaf8', bodyColor: '#6d7f9e', borderColor: 'rgba(255,255,255,0.07)', borderWidth: 1, padding: 10, cornerRadius: 9 },
    },
    scales: {
      x: { grid: { color: 'rgba(255,255,255,0.025)' }, ticks: { color: '#2e3a50', font: { size: 10 }, maxRotation: 35, maxTicksLimit: 14 } },
      y: { grid: { color: 'rgba(255,255,255,0.025)' }, ticks: { color: '#2e3a50', font: { size: 10 }, callback: (v: number | string) => fmtNum(Number(v)) } },
    },
  }

  if (!tl || !stats || !mainChart) {
    return (
      <div data-testid="timeline-empty" className="bg-[var(--surface)] border border-[var(--border-2)] rounded-[var(--radius-2)] p-8 text-center">
        <div className="text-[14px] text-[var(--foreground-dim)] font-mono">
          Pick a date column and a numeric metric to view your timeline.
        </div>
      </div>
    )
  }

  const kpis = [
    { label: 'Time Periods', value: stats.periods.toString(), sub: `unique ${grain}s` },
    { label: `Peak ${metric}`, value: fmtNum(stats.peak), sub: tl.labels[stats.peakIdx] || '—' },
    { label: 'Net Change', value: stats.netChg.toFixed(1) + '%', sub: 'first → last' },
    { label: 'Avg / Period', value: fmtNum(stats.mean), sub: `mean of ${grain}` },
    { label: 'Records', value: stats.totalCount.toLocaleString(), sub: 'total rows' },
    { label: 'Volatility', value: stats.std > 0 ? fmtNum(stats.std) : '—', sub: 'std deviation' },
  ]

  return (
    <div data-testid="timeline-dashboard" className="dashboard-content animate-section-in">
      {/* Controls */}
      <div className="bg-[linear-gradient(145deg,var(--surface),var(--surface-2))] border border-[var(--border-2)] rounded-[var(--radius-2)] p-4 mb-4">
        <div className="font-display text-[13px] font-bold text-[var(--foreground)] mb-3">Timeline Controls</div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <Sel label="Date Column" value={dateCol} onChange={setDateCol} options={dateColumns} testId="tl-date" />
          <Sel label="Metric" value={metric} onChange={setMetric} options={numericColumns} testId="tl-metric" />
          <Sel label="Granularity" value={grain} onChange={(v) => setGrain(v as Grain)} options={['day', 'month', 'quarter', 'year']} testId="tl-grain" />
          <Sel label="Mode" value={mode} onChange={(v) => setMode(v as 'abs' | 'pct' | 'cum')} options={['abs', 'pct', 'cum']} labelMap={{ abs: 'Absolute', pct: '% Change', cum: 'Cumulative' }} testId="tl-mode" />
          <div className="flex flex-col gap-1">
            <label className="block font-mono text-[9px] uppercase tracking-wider text-[var(--foreground-dim)] mb-1">Toggles</label>
            <div className="flex gap-2 flex-wrap">
              <Toggle label="Avg" on={showAvg} onClick={() => setShowAvg(!showAvg)} />
              <Toggle label="Forecast" on={showForecast} onClick={() => setShowForecast(!showForecast)} />
              <Toggle label="Anomaly" on={showAnomaly} onClick={() => setShowAnomaly(!showAnomaly)} />
            </div>
          </div>
        </div>
      </div>

      <KPIRow kpis={kpis.slice(0, 4)} />

      <ChartGrid columns={1}>
        <ChartCard
          title={`${metric} over Time (${grain})`}
          subtitle={`${dateCol} · ${mode === 'abs' ? 'Absolute' : mode === 'pct' ? '% Change' : 'Cumulative'} · ${tl.labels.length} periods`}
          tag="line"
          height={320}
          explainData={{
            title: `${metric} over Time (${grain})`,
            chartType: 'line / time-series',
            xLabel: dateCol,
            yLabel: metric,
            labels: tl.labels,
            values: tl.vals,
            extra: {
              mode,
              peakPeriod: tl.labels[stats.peakIdx],
              peakValue: stats.peak,
              netChangePct: stats.netChg,
            },
          }}
        >
          <Line data={mainChart as never} options={baseOpts as never} />
        </ChartCard>
      </ChartGrid>

      <ChartGrid columns={2}>
        {pvpChart && (
          <ChartCard title="Period vs Period" subtitle="current half vs previous half" tag="comparison" height={240}>
            <Line data={pvpChart as never} options={baseOpts as never} />
          </ChartCard>
        )}
        {countChart && (
          <ChartCard title="Records over Time" subtitle="row count per period" tag="volume" height={240}>
            <Bar data={countChart} options={{ ...baseOpts, plugins: { ...baseOpts.plugins, legend: { display: false } } } as never} />
          </ChartCard>
        )}
      </ChartGrid>

      <SectionLabel>Timeline Insights</SectionLabel>
      <InsightsGrid>
        <InsightBox type="pos" head="Peak Period">
          <strong>{tl.labels[stats.peakIdx] || '—'}</strong> had the highest value: <strong>{fmtNum(stats.peak)}</strong>.
        </InsightBox>
        <InsightBox type="info" head="Net Change">
          From <strong>{fmtNum(tl.vals[0] || 0)}</strong> to <strong>{fmtNum(tl.vals[tl.vals.length - 1] || 0)}</strong> — a net change of <strong>{stats.netChg.toFixed(1)}%</strong>.
        </InsightBox>
        <InsightBox type="warn" head="Volatility">
          Standard deviation: <strong>{fmtNum(stats.std)}</strong>. {stats.std > stats.mean * 0.5 ? 'High variability across periods.' : 'Relatively stable trend.'}
        </InsightBox>
        <InsightBox type="crit" head="Trend">
          {stats.netChg >= 5 ? 'Strong upward trend' : stats.netChg <= -5 ? 'Declining trend' : 'Flat / sideways trend'} over <strong>{stats.periods}</strong> periods.
        </InsightBox>
      </InsightsGrid>
    </div>
  )
}

function Sel({ label, value, onChange, options, labelMap, testId }: { label: string; value: string; onChange: (v: string) => void; options: string[]; labelMap?: Record<string, string>; testId?: string }) {
  return (
    <div>
      <label className="block font-mono text-[9px] uppercase tracking-wider text-[var(--foreground-dim)] mb-1.5">{label}</label>
      <select
        data-testid={testId}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full bg-[var(--surface-2)] border border-[var(--border)] rounded-[var(--radius)] px-3 py-2 text-[12px] text-[var(--foreground)] outline-none focus:border-[var(--c1)]"
      >
        {options.map(o => <option key={o} value={o} className="bg-[var(--surface)]">{labelMap?.[o] ?? o}</option>)}
      </select>
    </div>
  )
}

function Toggle({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`px-2.5 py-1 rounded-[var(--radius)] font-mono text-[10px] border transition-all ${on
        ? 'bg-[rgba(91,141,238,0.15)] border-[var(--c1)] text-[var(--c1)]'
        : 'bg-[var(--surface-2)] border-[var(--border)] text-[var(--foreground-dim)]'}`}
    >
      {label}
    </button>
  )
}
