'use client'

import { useMemo, useRef, useEffect } from 'react'
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend } from 'chart.js'
import { Bar } from 'react-chartjs-2'
import { useDataViz } from '@/lib/dataviz-store'
import { getNum, sumCol, avgCol, minCol, maxCol, medianCol, stdCol, countNonNull, fmtNum, safeFixed } from '@/lib/dataviz-utils'
import { CHART_COLORS, alpha } from '@/lib/dataviz-types'
import { ChartCard, ChartGrid, SectionLabel, InsightBox, InsightsGrid } from '../ChartCard'
import { OracleCard } from '../OracleCard'
import { IntelligenceBrief } from '../IntelligenceBrief'

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend)

export function SummaryDashboard() {
  const { getWorkingData, columns } = useDataViz()
  const dataRef = useRef<any[]>([])
  
  // Update ref without triggering re-renders
  const data = getWorkingData()
  dataRef.current = data
  
  const numCols = columns.num
  
  // Calculate mega KPIs
  const megaData = useMemo(() => {
    if (!numCols.length) return null
    
    const currentData = dataRef.current
    const nc = getNum(columns, 0)
    const completeness = Math.round(
      columns.all.reduce((s, c) => s + (countNonNull(currentData, c) / currentData.length), 0) / columns.all.length * 100
    )
    
    return [
      { label: 'Total Records', value: currentData.length.toLocaleString(), sub: 'rows in working dataset', color: 'var(--c1)' },
      { label: `Grand Total (${nc})`, value: fmtNum(sumCol(currentData, nc)), sub: 'sum of primary metric', color: 'var(--c2)' },
      { label: `Overall Average (${nc})`, value: fmtNum(avgCol(currentData, nc)), sub: 'mean of primary metric', color: 'var(--c3)' },
      { label: 'Data Completeness', value: `${completeness}%`, sub: `${columns.all.length} total columns`, color: 'var(--c4)' },
    ]
  }, [numCols.length, columns])
  
  // Calculate column stats
  const colStats = useMemo(() => {
    return numCols.slice(0, 8).map(col => ({
      col,
      count: countNonNull(dataRef.current, col),
      sum: sumCol(dataRef.current, col),
      avg: avgCol(dataRef.current, col),
      min: minCol(dataRef.current, col),
      max: maxCol(dataRef.current, col),
      median: medianCol(dataRef.current, col),
      std: stdCol(dataRef.current, col),
    }))
  }, [numCols])
  
  // Chart data
  const sumsChart = useMemo(() => ({
    labels: colStats.map(s => s.col),
    datasets: [{
      label: 'Sum',
      data: colStats.map(s => s.sum),
      backgroundColor: colStats.map((_, i) => alpha(CHART_COLORS[i % CHART_COLORS.length], 0.75)),
      borderRadius: 6,
      borderSkipped: false,
    }],
  }), [colStats])
  
  const avgsChart = useMemo(() => ({
    labels: colStats.map(s => s.col),
    datasets: [{
      label: 'Average',
      data: colStats.map(s => s.avg),
      backgroundColor: colStats.map((_, i) => alpha(CHART_COLORS[(i + 3) % CHART_COLORS.length], 0.7)),
      borderRadius: 6,
      borderSkipped: false,
    }],
  }), [colStats])
  
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#111111',
        titleColor: '#ffffff',
        bodyColor: '#d1ff36',
        borderColor: '#111111',
        borderWidth: 2,
        padding: 10,
        cornerRadius: 0,
        displayColors: false,
      },
    },
    scales: {
      x: {
        grid: { color: 'rgba(17,17,17,0.08)', drawTicks: false },
        border: { display: false },
        ticks: { color: '#52525b', maxRotation: 35, padding: 6, font: { size: 10, weight: 600 as const } },
      },
      y: {
        grid: { color: 'rgba(17,17,17,0.08)', drawTicks: false },
        border: { display: false },
        ticks: {
          color: '#52525b',
          padding: 6,
          font: { size: 10, weight: 600 as const },
          callback: (value: number | string) => fmtNum(Number(value)),
        },
      },
    },
    animation: { duration: 500, easing: 'easeOutCubic' as const },
  }
  
  // Insights
  const insights = useMemo(() => {
    if (!colStats.length) return []
    
    const maxSum = colStats.reduce((max, s) => s.sum > max.sum ? s : max, colStats[0])
    const maxStd = colStats.reduce((max, s) => s.std > max.std ? s : max, colStats[0])
    const maxAvg = colStats.reduce((max, s) => s.avg > max.avg ? s : max, colStats[0])
    
    return [
      { type: 'pos' as const, head: '∑ Largest Total', text: <><strong>{maxSum.col}</strong> has the highest total: <strong>{fmtNum(maxSum.sum)}</strong>.</> },
      { type: 'info' as const, head: '◈ Records', text: <><strong>{dataRef.current.length.toLocaleString()}</strong> rows · <strong>{columns.num.length}</strong> numeric · <strong>{columns.cat.length}</strong> categorical · <strong>{columns.dt.length}</strong> date columns.</> },
      { type: 'warn' as const, head: '⚡ Most Variable', text: <><strong>{maxStd.col}</strong> has highest std dev: <strong>{fmtNum(maxStd.std)}</strong>.</> },
      { type: 'crit' as const, head: '⊕ Highest Avg', text: <><strong>{maxAvg.col}</strong> has highest average: <strong>{fmtNum(maxAvg.avg)}</strong>.</> },
    ]
  }, [colStats, columns])
  
  if (!numCols.length) {
    return (
      <div className="text-center py-20 text-[var(--foreground-muted)]">
        No numeric columns detected in this dataset.
      </div>
    )
  }
  
  return (
    <div className="animate-section-in">
      {/* Auto-Insights Hero Strip */}
      <IntelligenceBrief />

      {/* AI Data Oracle */}
      <OracleCard />

      {/* Mega KPIs — Bold Brutalist */}
      <SectionLabel>Dataset Totals</SectionLabel>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-[14px] mb-5">
        {megaData?.map((m, i) => {
          const palette = ['#002fa7', '#d1ff36', '#ff5c39', '#6e3ff7']
          const accent = palette[i % palette.length]
          const isLight = accent === '#d1ff36'
          return (
            <div
              key={m.label}
              data-testid={`mega-kpi-${i}`}
              className="group relative bg-[var(--surface)] border-2 border-[var(--foreground)] p-5 text-center overflow-hidden animate-kpi-in transition-all duration-200 hover:translate-x-[-4px] hover:translate-y-[-4px]"
              style={{ boxShadow: '5px 5px 0 0 var(--foreground)', animationDelay: `${i * 60}ms` }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.boxShadow = `9px 9px 0 0 ${accent}` }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.boxShadow = '5px 5px 0 0 var(--foreground)' }}
            >
              {/* Chunky color block behind */}
              <div
                className="pointer-events-none absolute inset-0 opacity-[0.08] transition-opacity group-hover:opacity-[0.16]"
                style={{ background: accent }}
              />
              {/* Top stripe */}
              <div className="absolute top-0 left-0 right-0 h-[6px]" style={{ background: accent }} />

              <div className="relative">
                <span
                  className="inline-block font-mono text-[9px] uppercase tracking-[0.14em] font-bold px-[8px] py-[3px] border-2 border-[var(--foreground)] mb-[14px] mt-[6px]"
                  style={{ background: accent, color: isLight ? '#111' : '#fff' }}
                >
                  {String(i + 1).padStart(2, '0')} / 04
                </span>
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--foreground-muted)] mb-[10px] font-semibold">
                  {m.label}
                </div>
                <div
                  className="font-display font-extrabold tracking-tight mb-[6px] text-[var(--foreground)] leading-[0.95]"
                  style={{ fontSize: 'clamp(28px, 5vw, 44px)' }}
                >
                  {m.value}
                </div>
                <div className="text-[11px] text-[var(--foreground-muted)] font-medium">
                  {m.sub}
                </div>
              </div>
            </div>
          )
        })}
      </div>
      
      {/* Charts */}
      <SectionLabel>Per-Column Statistics</SectionLabel>
      <ChartGrid columns={2}>
        <ChartCard
          title="Metric Comparison"
          subtitle="Sum of each numeric column"
          tag="bar chart"
          height={220}
          explainData={{
            title: 'Metric Comparison',
            chartType: 'bar',
            xLabel: 'numeric columns',
            yLabel: 'sum',
            labels: colStats.map((s) => s.col),
            values: colStats.map((s) => s.sum),
          }}
        >
          <Bar data={sumsChart} options={chartOptions} />
        </ChartCard>
        <ChartCard
          title="Average per Column"
          subtitle="Mean value across all numeric columns"
          tag="bar chart"
          height={220}
          explainData={{
            title: 'Average per Column',
            chartType: 'bar',
            xLabel: 'numeric columns',
            yLabel: 'mean',
            labels: colStats.map((s) => s.col),
            values: colStats.map((s) => s.avg),
          }}
        >
          <Bar data={avgsChart} options={chartOptions} />
        </ChartCard>
      </ChartGrid>
      
      {/* Stats Table */}
      <SectionLabel>All Numeric Columns — Full Stats</SectionLabel>
      <ChartCard title="Column Statistics Table" subtitle="Sum · Avg · Min · Max · Count · Std Dev · Median per column" tag="live data" fullWidth>
        <div className="overflow-x-auto scroll-touch">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr style={{ background: '#111111' }}>
                <th className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#d1ff36] p-[10px] px-3 text-left font-bold">Column</th>
                <th className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#d1ff36] p-[10px] px-3 text-right font-bold">Count</th>
                <th className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#d1ff36] p-[10px] px-3 text-right font-bold">Sum</th>
                <th className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#d1ff36] p-[10px] px-3 text-right font-bold">Average</th>
                <th className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#d1ff36] p-[10px] px-3 text-right font-bold">Min</th>
                <th className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#d1ff36] p-[10px] px-3 text-right font-bold">Max</th>
                <th className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#d1ff36] p-[10px] px-3 text-right font-bold">Median</th>
                <th className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#d1ff36] p-[10px] px-3 text-right font-bold">Std Dev</th>
              </tr>
            </thead>
            <tbody>
              {colStats.map((s, idx) => (
                <tr key={s.col} className="transition-colors hover:bg-[#d1ff36]/25" style={{ background: idx % 2 ? 'var(--surface-2)' : 'var(--surface)' }}>
                  <td className="p-[9px] px-3 border-b-2 border-[var(--border-light)] font-mono text-[#002fa7] text-[11px] font-bold">{s.col}</td>
                  <td className="p-[9px] px-3 border-b-2 border-[var(--border-light)] text-right font-mono text-[var(--foreground)] text-[11px]">{s.count.toLocaleString()}</td>
                  <td className="p-[9px] px-3 border-b-2 border-[var(--border-light)] text-right font-mono text-[var(--foreground)] text-[11px] font-semibold">{fmtNum(s.sum)}</td>
                  <td className="p-[9px] px-3 border-b-2 border-[var(--border-light)] text-right font-mono text-[var(--foreground)] text-[11px]">{fmtNum(s.avg)}</td>
                  <td className="p-[9px] px-3 border-b-2 border-[var(--border-light)] text-right font-mono text-[var(--foreground)] text-[11px]">{fmtNum(s.min)}</td>
                  <td className="p-[9px] px-3 border-b-2 border-[var(--border-light)] text-right font-mono text-[var(--foreground)] text-[11px]">{fmtNum(s.max)}</td>
                  <td className="p-[9px] px-3 border-b-2 border-[var(--border-light)] text-right font-mono text-[var(--foreground)] text-[11px]">{fmtNum(s.median)}</td>
                  <td className="p-[9px] px-3 border-b-2 border-[var(--border-light)] text-right font-mono text-[var(--foreground)] text-[11px]">{fmtNum(s.std)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
      
      {/* Insights */}
      <SectionLabel>Key Insights</SectionLabel>
      <InsightsGrid>
        {insights.map((ins, i) => (
          <InsightBox key={i} type={ins.type} head={ins.head}>
            {ins.text}
          </InsightBox>
        ))}
      </InsightsGrid>
    </div>
  )
}
