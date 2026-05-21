'use client'

import { useMemo } from 'react'
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement, PointElement, RadialLinearScale, Title, Tooltip, Legend } from 'chart.js'
import { Bar, Bubble, Radar } from 'react-chartjs-2'
import { useDataViz } from '@/lib/dataviz-store'
import { getNum, getCat, groupBy, sumCol, avgCol, fmtNum, safeFixed } from '@/lib/dataviz-utils'
import { CHART_COLORS, alpha } from '@/lib/dataviz-types'
import { KPIRow } from '../KPICard'
import { ChartCard, ChartGrid, SectionLabel, InsightBox, InsightsGrid } from '../ChartCard'

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, RadialLinearScale, Title, Tooltip, Legend)

export function RankingsDashboard() {
  const { getWorkingData, columns, applyCrossFilter } = useDataViz()
  const data = getWorkingData()
  
  const nc = getNum(columns, 0)
  const cc = getCat(columns, 0)
  
  // Grouped data
  const grouped = useMemo(() => groupBy(data, cc), [data, cc])
  const allItems = useMemo(() => {
    return Object.entries(grouped)
      .map(([k, rows]) => ({
        label: k,
        value: sumCol(rows, nc),
        count: rows.length,
        avg: avgCol(rows, nc),
      }))
      .sort((a, b) => b.value - a.value)
  }, [grouped, nc])
  
  const total = useMemo(() => allItems.reduce((s, x) => s + x.value, 0), [allItems])
  
  // Pareto analysis
  const pareto = useMemo(() => {
    let run = 0
    return allItems.slice(0, 15).map(x => {
      run += x.value
      return { ...x, cumPct: parseFloat(safeFixed(run / total * 100, 1)) }
    })
  }, [allItems, total])
  
  const p80 = useMemo(() => pareto.findIndex(x => x.cumPct >= 80) + 1 || pareto.length, [pareto])
  
  // KPIs
  const kpis = useMemo(() => [
    { label: `#1 ${cc}`, value: allItems[0]?.label || '—', sub: `${fmtNum(allItems[0]?.value || 0)} ${nc}` },
    { label: '80% by Top', value: p80.toString(), sub: 'Pareto threshold' },
    { label: `Total ${nc}`, value: fmtNum(total), sub: 'across all groups' },
    { label: 'Avg/Group', value: fmtNum(total / (allItems.length || 1)), sub: 'mean group value' },
  ], [allItems, p80, total, cc, nc])
  
  // Pareto chart
  const paretoChart = useMemo(() => ({
    labels: pareto.map(x => x.label),
    datasets: [
      {
        type: 'bar' as const,
        label: nc,
        data: pareto.map(x => x.value),
        backgroundColor: pareto.map((_, i) => alpha(CHART_COLORS[0], i < p80 ? 0.78 : 0.35)),
        borderRadius: 5,
        borderSkipped: false,
        yAxisID: 'y',
      },
      {
        type: 'line' as const,
        label: 'Cumul %',
        data: pareto.map(x => x.cumPct),
        borderColor: CHART_COLORS[3],
        backgroundColor: 'transparent',
        tension: 0.3,
        pointRadius: 3,
        borderWidth: 2,
        pointBackgroundColor: CHART_COLORS[3],
        yAxisID: 'y2',
      },
    ],
  }), [pareto, p80, nc])
  
  // Top 10 horizontal
  const top10 = useMemo(() => allItems.slice(0, 10).reverse(), [allItems])
  const top10Chart = useMemo(() => ({
    labels: top10.map(x => x.label),
    datasets: [{
      label: nc,
      data: top10.map(x => x.value),
      backgroundColor: top10.map((_, i) => alpha(CHART_COLORS[i % CHART_COLORS.length], 0.78)),
      borderRadius: 5,
      borderSkipped: false,
    }],
  }), [top10, nc])
  
  // Bubble chart
  const bubbleChart = useMemo(() => {
    const items = allItems.slice(0, 20)
    return {
      chartData: {
        datasets: items.map((p, i) => ({
          label: p.label,
          data: [{ x: p.count, y: p.avg, r: Math.min(18, Math.max(4, p.value / total * 38)) }],
          backgroundColor: alpha(CHART_COLORS[i % CHART_COLORS.length], 0.52),
          borderColor: alpha(CHART_COLORS[i % CHART_COLORS.length], 0.88),
          borderWidth: 1,
        })),
      },
      // For explainData: use count as x-values, avg as y-values
      labels: items.map(p => p.label),
      countValues: items.map(p => p.count),
      avgValues: items.map(p => p.avg),
    }
  }, [allItems, total])
  
  // Radar chart - top 5 groups across numeric columns
  const radarNumCols = columns.num.slice(0, 6)
  const top5Groups = allItems.slice(0, 5)
  
  const radarData = useMemo(() => {
    if (radarNumCols.length < 3 || top5Groups.length < 2) return null
    
    const colMaxes = radarNumCols.map(col => 
      Math.max(...top5Groups.map(item => Math.abs(avgCol(grouped[item.label] || [], col)))) || 1
    )
    
    const datasets = top5Groups.map((item, i) => ({
      label: item.label,
      data: radarNumCols.map((col, ci) => {
        const v = avgCol(grouped[item.label] || [], col)
        return Math.abs(v) / colMaxes[ci] * 100
      }),
      backgroundColor: alpha(CHART_COLORS[i % CHART_COLORS.length], 0.09),
      borderColor: CHART_COLORS[i % CHART_COLORS.length],
      borderWidth: 2,
      pointBackgroundColor: CHART_COLORS[i % CHART_COLORS.length],
      pointRadius: 3,
    }))

    return {
      chartData: { labels: radarNumCols, datasets },
      labels: radarNumCols,
      series: top5Groups.map((item, i) => ({
        name: item.label,
        values: datasets[i].data,
      })),
      primaryValues: datasets[0]?.data || [],
    }
  }, [radarNumCols, top5Groups, grouped])
  
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#101520',
        titleColor: '#e2eaf8',
        bodyColor: '#6d7f9e',
        borderColor: 'rgba(255,255,255,0.07)',
        borderWidth: 1,
        padding: 10,
        cornerRadius: 9,
      },
    },
    scales: {
      x: {
        grid: { color: 'rgba(255,255,255,0.025)', drawTicks: false },
        border: { display: false },
        ticks: { color: '#2e3a50', maxRotation: 35, font: { size: 9 } },
      },
      y: {
        grid: { color: 'rgba(255,255,255,0.025)', drawTicks: false },
        border: { display: false },
        ticks: { 
          color: '#2e3a50', 
          padding: 6, 
          font: { size: 10 },
          callback: (value: number | string) => fmtNum(Number(value)),
        },
      },
    },
    animation: { duration: 500, easing: 'easeOutCubic' as const },
    onClick: (_: unknown, elements: Array<{ index: number }>) => {
      if (elements.length > 0) {
        const label = pareto[elements[0].index]?.label
        if (label) applyCrossFilter(cc, label)
      }
    },
  }
  
  const paretoOptions = {
    ...chartOptions,
    scales: {
      ...chartOptions.scales,
      y2: {
        position: 'right' as const,
        min: 0,
        max: 100,
        grid: { display: false },
        border: { display: false },
        ticks: { color: CHART_COLORS[3], padding: 6, font: { size: 10 } },
      },
    },
  }
  
  const radarOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      r: {
        min: 0,
        max: 100,
        grid: { color: 'rgba(255,255,255,0.05)' },
        angleLines: { color: 'rgba(255,255,255,0.05)' },
        ticks: { display: true, backdropColor: 'transparent', color: '#2e3a50', font: { size: 9 }, stepSize: 25 },
        pointLabels: { color: '#6d7f9e', font: { size: 9 } },
      },
    },
    plugins: {
      legend: { display: true, labels: { color: '#6d7f9e', font: { size: 10 }, boxWidth: 8, usePointStyle: true } },
      tooltip: chartOptions.plugins.tooltip,
    },
    animation: { duration: 500, easing: 'easeOutCubic' as const },
  }
  
  // Insights
  const insights = useMemo(() => [
    { type: 'pos' as const, head: '🏆 #1', text: <><strong>{allItems[0]?.label || '—'}</strong> · <strong>{fmtNum(allItems[0]?.value || 0)}</strong>.</> },
    { type: 'warn' as const, head: '📐 Pareto', text: <>Top <strong>{p80}</strong> of {allItems.length} groups = 80% of total {nc}.</> },
    { type: 'info' as const, head: '◈ Spread', text: <>Top: <strong>{fmtNum(allItems[0]?.value || 0)}</strong> · Bottom: <strong>{fmtNum(allItems[allItems.length - 1]?.value || 0)}</strong>.</> },
  ], [allItems, p80, nc])
  
  return (
    <div className="animate-section-in">
      <KPIRow kpis={kpis} />
      
      <ChartGrid columns={2}>
        <ChartCard
          title="Pareto Analysis"
          subtitle="80/20 — click bar to drill-down"
          tag="pareto"
          height={270}
          explainData={{
            title: 'Pareto Analysis',
            chartType: 'pareto',
            xLabel: cc,
            yLabel: nc,
            labels: pareto.map((x) => x.label),
            values: pareto.map((x) => x.value),
            extra: { cumulativePct: pareto.map((x) => x.cumPct), p80Threshold: p80 },
          }}
        >
          <Bar data={paretoChart as any} options={paretoOptions} />
        </ChartCard>
        <ChartCard
          title="Top 10"
          subtitle="Ranked leaderboard"
          tag="ranked bar"
          height={270}
          explainData={{
            title: 'Top 10',
            chartType: 'horizontal bar',
            xLabel: nc,
            yLabel: cc,
            labels: top10.map((x) => x.label),
            values: top10.map((x) => x.value),
          }}
        >
          <Bar data={top10Chart} options={{ ...chartOptions, indexAxis: 'y' as const }} />
        </ChartCard>
      </ChartGrid>
      
      <ChartGrid columns={2}>
        <ChartCard
          title="Avg vs Count"
          subtitle="Bubble: avg · count · size=value share"
          tag="bubble"
          height={240}
          explainData={{
            title: 'Avg vs Count',
            subtitle: 'Average value vs record count per group',
            chartType: 'bubble',
            xLabel: 'count (records)',
            yLabel: `avg ${nc}`,
            labels: bubbleChart.labels,
            values: bubbleChart.avgValues,
            extra: { countValues: bubbleChart.countValues },
          }}
        >
          <Bubble data={bubbleChart.chartData} options={{ ...chartOptions, plugins: { ...chartOptions.plugins, legend: { display: false } } }} />
        </ChartCard>
        <ChartCard
          title="Multi-Metric Profile"
          subtitle="Radar — top 5 groups across numeric columns"
          tag="radar"
          height={240}
          explainData={
            radarData
              ? {
                  title: 'Multi-Metric Profile',
                  subtitle: 'Normalised avg (0–100) per column, top 5 groups',
                  chartType: 'radar',
                  xLabel: 'numeric column',
                  yLabel: 'normalised avg (0–100)',
                  labels: radarData.labels,
                  values: radarData.primaryValues,
                  series: radarData.series,
                }
              : undefined
          }
        >
          {radarData ? (
            <Radar data={radarData.chartData} options={radarOptions} />
          ) : (
            <div className="h-full flex items-center justify-center text-[var(--foreground-dim)] text-sm">
              Need 3+ numeric columns for radar
            </div>
          )}
        </ChartCard>
      </ChartGrid>
      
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
