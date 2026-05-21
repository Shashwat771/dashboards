'use client'

import { useMemo, useState, useEffect } from 'react'
import { Bar, Scatter } from 'react-chartjs-2'
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement, PointElement, Filler, Tooltip, Legend } from 'chart.js'
import { useDataViz } from '@/lib/dataviz-store'
import { fmtNum } from '@/lib/dataviz-utils'
import { CHART_COLORS, alpha } from '@/lib/dataviz-types'
import { KPIRow } from '../KPICard'
import { ChartCard, ChartGrid } from '../ChartCard'

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Filler, Tooltip, Legend)

export function ExplorerDashboard() {
  const { filteredData, columns } = useDataViz()
  const numericColumns = columns.num
  const categoricalColumns = columns.cat
  const allColumns = columns.all

  const [xAxis, setXAxis] = useState<string>('')
  const [yAxis, setYAxis] = useState<string>('')
  const [colorBy, setColorBy] = useState<string>('')
  const [chartType, setChartType] = useState<'scatter' | 'bar'>('scatter')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const PSIZE = 20

  useEffect(() => {
    if (!xAxis && numericColumns.length > 0) setXAxis(numericColumns[0])
    if (!yAxis && numericColumns.length > 1) setYAxis(numericColumns[1])
  }, [numericColumns, xAxis, yAxis])

  const kpis = useMemo(() => [
    { label: 'Total Rows', value: filteredData.length.toLocaleString(), sub: 'filtered dataset' },
    { label: 'Columns', value: allColumns.length.toString(), sub: 'total fields' },
    { label: 'Numeric', value: numericColumns.length.toString(), sub: 'numeric cols' },
    { label: 'Categorical', value: categoricalColumns.length.toString(), sub: 'category cols' },
  ], [filteredData.length, allColumns.length, numericColumns.length, categoricalColumns.length])

  const scatterChartResult = useMemo(() => {
    if (!xAxis || !yAxis) return null

    if (chartType === 'scatter') {
      if (colorBy) {
        const uniq = [...new Set(filteredData.map(r => String(r[colorBy] ?? 'Unknown')))].slice(0, 8)
        return {
          chartData: {
            datasets: uniq.map((cat, i) => ({
              label: cat,
              data: filteredData
                .filter(r => String(r[colorBy] ?? 'Unknown') === cat)
                .map(r => ({ x: Number(r[xAxis]) || 0, y: Number(r[yAxis]) || 0 })),
              backgroundColor: alpha(CHART_COLORS[i % CHART_COLORS.length], 0.7),
              borderColor: CHART_COLORS[i % CHART_COLORS.length],
              borderWidth: 1,
              pointRadius: 4,
            })),
          },
          // explainData for scatter: no index-based hover (points are {x,y})
          explainLabels: [] as string[],
          explainValues: [] as number[],
          isScatter: true,
        }
      }
      return {
        chartData: {
          datasets: [{
            label: `${xAxis} vs ${yAxis}`,
            data: filteredData.map(r => ({ x: Number(r[xAxis]) || 0, y: Number(r[yAxis]) || 0 })),
            backgroundColor: alpha(CHART_COLORS[0], 0.7),
            borderColor: CHART_COLORS[0],
            borderWidth: 1,
            pointRadius: 4,
          }],
        },
        explainLabels: [] as string[],
        explainValues: [] as number[],
        isScatter: true,
      }
    }

    // bar: aggregate by xAxis category, average yAxis
    const agg = new Map<string, number[]>()
    filteredData.forEach(r => {
      const k = String(r[xAxis] ?? 'Unknown')
      if (!agg.has(k)) agg.set(k, [])
      agg.get(k)!.push(Number(r[yAxis]) || 0)
    })
    const labels = [...agg.keys()].slice(0, 20)
    const values = labels.map(l => {
      const vs = agg.get(l)!
      return vs.reduce((a, b) => a + b, 0) / vs.length
    })
    return {
      chartData: {
        labels,
        datasets: [{
          label: `Avg ${yAxis}`,
          data: values,
          backgroundColor: alpha(CHART_COLORS[0], 0.78),
          borderRadius: 6,
        }],
      },
      explainLabels: labels,
      explainValues: values,
      isScatter: false,
    }
  }, [filteredData, xAxis, yAxis, colorBy, chartType])

  const distChartResult = useMemo(() => {
    if (!xAxis) return null
    const vals = filteredData.map(r => Number(r[xAxis])).filter(v => !isNaN(v))
    if (!vals.length) return null
    const min = Math.min(...vals)
    const max = Math.max(...vals)
    const bins = 15
    const size = (max - min) / bins || 1
    const counts = Array(bins).fill(0)
    vals.forEach(v => {
      const i = Math.min(Math.floor((v - min) / size), bins - 1)
      counts[i]++
    })
    const labels = counts.map((_, i) => fmtNum(min + i * size))
    return {
      chartData: {
        labels,
        datasets: [{
          label: `${xAxis} Distribution`,
          data: counts,
          backgroundColor: alpha(CHART_COLORS[2], 0.7),
          borderRadius: 4,
        }],
      },
      labels,
      counts,
    }
  }, [filteredData, xAxis])

  // Table search & paging
  const tableRows = useMemo(() => {
    if (!search) return filteredData
    const q = search.toLowerCase()
    return filteredData.filter(r => allColumns.some(c => String(r[c] ?? '').toLowerCase().includes(q)))
  }, [filteredData, search, allColumns])
  const pages = Math.max(1, Math.ceil(tableRows.length / PSIZE))
  const slice = tableRows.slice(page * PSIZE, (page + 1) * PSIZE)

  const baseOpts = {
    responsive: true, maintainAspectRatio: false,
    plugins: {
      legend: { display: chartType === 'scatter' && !!colorBy, labels: { color: '#6d7f9e', font: { size: 10 }, boxWidth: 8, usePointStyle: true } },
      tooltip: { backgroundColor: '#101520', titleColor: '#e2eaf8', bodyColor: '#6d7f9e', borderColor: 'rgba(255,255,255,0.07)', borderWidth: 1, padding: 10, cornerRadius: 9 },
    },
    scales: {
      x: { grid: { color: 'rgba(255,255,255,0.025)' }, ticks: { color: '#2e3a50', font: { size: 10 } }, title: { display: true, text: xAxis, color: '#6d7f9e', font: { size: 10 } } },
      y: { grid: { color: 'rgba(255,255,255,0.025)' }, ticks: { color: '#2e3a50', font: { size: 10 } }, title: { display: true, text: yAxis, color: '#6d7f9e', font: { size: 10 } } },
    },
  } as const

  return (
    <div data-testid="explorer-dashboard" className="dashboard-content animate-section-in">
      <KPIRow kpis={kpis} />

      {/* Controls */}
      <div className="bg-[linear-gradient(145deg,var(--surface),var(--surface-2))] border border-[var(--border-2)] rounded-[var(--radius-2)] p-4 mb-4">
        <div className="font-display text-[13px] font-bold text-[var(--foreground)] mb-3">Explorer Controls</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Selector data-testid="explorer-x" label="X-Axis" value={xAxis} onChange={setXAxis} options={allColumns} />
          <Selector data-testid="explorer-y" label="Y-Axis" value={yAxis} onChange={setYAxis} options={numericColumns} />
          <Selector data-testid="explorer-color" label="Color By" value={colorBy} onChange={setColorBy} options={['', ...categoricalColumns]} labelMap={{ '': 'None' }} />
          <Selector data-testid="explorer-type" label="Chart" value={chartType} onChange={(v) => setChartType(v as 'scatter' | 'bar')} options={['scatter', 'bar']} />
        </div>
      </div>

      <ChartGrid columns={2}>
        {scatterChartResult && (
          <ChartCard
            title={`${xAxis} vs ${yAxis}`}
            subtitle={chartType === 'scatter' ? 'each dot is a row' : 'aggregated mean'}
            tag={chartType}
            height={280}
            explainData={
              !scatterChartResult.isScatter && scatterChartResult.explainLabels.length > 0
                ? {
                    title: `${xAxis} vs ${yAxis}`,
                    subtitle: 'aggregated mean per category',
                    chartType: 'bar',
                    xLabel: xAxis,
                    yLabel: `avg ${yAxis}`,
                    labels: scatterChartResult.explainLabels,
                    values: scatterChartResult.explainValues,
                  }
                : {
                    title: `${xAxis} vs ${yAxis}`,
                    subtitle: 'scatter — each dot is a row',
                    chartType: 'scatter',
                    xLabel: xAxis,
                    yLabel: yAxis,
                  }
            }
          >
            {chartType === 'scatter'
              ? <Scatter data={scatterChartResult.chartData as never} options={baseOpts as never} />
              : <Bar data={scatterChartResult.chartData as never} options={{ ...baseOpts, scales: { ...baseOpts.scales, x: { ...baseOpts.scales.x, ticks: { ...baseOpts.scales.x.ticks, maxRotation: 35 } } } } as never} />}
          </ChartCard>
        )}
        {distChartResult && (
          <ChartCard
            title={`${xAxis} Distribution`}
            subtitle="histogram (15 bins)"
            tag="histogram"
            height={280}
            explainData={{
              title: `${xAxis} Distribution`,
              chartType: 'bar',
              xLabel: `${xAxis} (bins)`,
              yLabel: 'frequency',
              labels: distChartResult.labels,
              values: distChartResult.counts,
            }}
          >
            <Bar data={distChartResult.chartData} options={{ ...baseOpts, plugins: { ...baseOpts.plugins, legend: { display: false } } } as never} />
          </ChartCard>
        )}
      </ChartGrid>

      {/* Data Table */}
      <div data-testid="explorer-table" className="bg-[linear-gradient(145deg,var(--surface),var(--surface-2))] border border-[var(--border-2)] rounded-[var(--radius-2)] p-4 mt-4">
        <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
          <div className="font-display text-[13px] font-bold text-[var(--foreground)]">Data Table</div>
          <div className="flex items-center gap-2">
            <input
              data-testid="explorer-search"
              type="text"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(0) }}
              placeholder="Search rows…"
              className="bg-[var(--surface-2)] border border-[var(--border)] rounded-[var(--radius)] px-3 py-1.5 text-[11px] text-[var(--foreground)] outline-none focus:border-[var(--c1)] w-[200px]"
            />
            <span className="font-mono text-[10px] text-[var(--foreground-dim)]">{tableRows.length.toLocaleString()} rows</span>
          </div>
        </div>
        <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)]">
          <table className="w-full text-[11px]">
            <thead className="bg-[var(--background-3)]">
              <tr>
                {allColumns.map(c => (
                  <th key={c} className="px-3 py-2 text-left font-mono text-[10px] uppercase tracking-wider text-[var(--foreground-dim)] border-b border-[var(--border)]">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slice.map((row, i) => (
                <tr key={i} className="border-b border-[var(--border)] hover:bg-[var(--surface-2)]">
                  {allColumns.map(c => (
                    <td key={c} className="px-3 py-1.5 text-[var(--foreground-muted)] whitespace-nowrap max-w-[220px] overflow-hidden text-ellipsis" title={String(row[c] ?? '')}>
                      {row[c] != null ? String(row[c]) : '—'}
                    </td>
                  ))}
                </tr>
              ))}
              {!slice.length && (
                <tr><td colSpan={allColumns.length} className="px-3 py-6 text-center text-[var(--foreground-dim)] text-[11px]">No matching rows</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between mt-3 font-mono text-[10px] text-[var(--foreground-dim)]">
          <button data-testid="page-prev" onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0} className="px-3 py-1 border border-[var(--border)] rounded disabled:opacity-30 hover:border-[var(--c1)] hover:text-[var(--c1)]">‹ Prev</button>
          <span>Page {page + 1} / {pages}</span>
          <button data-testid="page-next" onClick={() => setPage(p => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1} className="px-3 py-1 border border-[var(--border)] rounded disabled:opacity-30 hover:border-[var(--c1)] hover:text-[var(--c1)]">Next ›</button>
        </div>
      </div>
    </div>
  )
}

function Selector({ label, value, onChange, options, labelMap, ...rest }: { label: string; value: string; onChange: (v: string) => void; options: string[]; labelMap?: Record<string, string>; 'data-testid'?: string }) {
  return (
    <div>
      <label className="block font-mono text-[9px] uppercase tracking-wider text-[var(--foreground-dim)] mb-1.5">{label}</label>
      <select
        {...rest}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full bg-[var(--surface-2)] border border-[var(--border)] rounded-[var(--radius)] px-3 py-2 text-[12px] text-[var(--foreground)] outline-none focus:border-[var(--c1)]"
      >
        {options.map(o => (
          <option key={o} value={o} className="bg-[var(--surface)]">{labelMap?.[o] ?? (o || '—')}</option>
        ))}
      </select>
    </div>
  )
}
