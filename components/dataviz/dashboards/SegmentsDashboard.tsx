'use client'

import { useMemo } from 'react'
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement, PointElement, Title, Tooltip, Legend } from 'chart.js'
import { Bar, Line } from 'react-chartjs-2'
import { useDataViz } from '@/lib/dataviz-store'
import { getNum, getCat, groupBy, sumCol, avgCol, topN, fmtNum } from '@/lib/dataviz-utils'
import { CHART_COLORS, alpha } from '@/lib/dataviz-types'
import { KPIRow } from '../KPICard'
import { ChartCard, ChartGrid, SectionLabel, InsightBox, InsightsGrid } from '../ChartCard'

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Title, Tooltip, Legend)

export function SegmentsDashboard() {
  const { getWorkingData, columns, applyCrossFilter } = useDataViz()
  const data = getWorkingData()
  
  const nc = getNum(columns, 0)
  const nc2 = getNum(columns, 1) || nc
  const cc = getCat(columns, 0)
  const cc2 = getCat(columns, 1) || cc
  
  // Grouped data
  const grouped = useMemo(() => groupBy(data, cc), [data, cc])
  const grouped2 = useMemo(() => groupBy(data, cc2), [data, cc2])
  const topItems = useMemo(() => topN(grouped, nc, 10), [grouped, nc])
  
  // KPIs
  const kpis = useMemo(() => {
    const uniqueSegments = Object.keys(grouped).length
    const uniqueSegments2 = Object.keys(grouped2).length
    const avgPerSegment = sumCol(data, nc) / uniqueSegments
    const maxSegment = topItems[0]
    
    return [
      { label: `${cc} Segments`, value: uniqueSegments.toString(), sub: 'unique groups' },
      { label: `${cc2} Segments`, value: uniqueSegments2.toString(), sub: 'secondary groups' },
      { label: 'Top Segment', value: maxSegment?.label || '—', sub: fmtNum(maxSegment?.value) + ' ' + nc },
      { label: 'Avg/Segment', value: fmtNum(avgPerSegment), sub: 'mean per group' },
    ]
  }, [grouped, grouped2, topItems, data, nc, cc, cc2])
  
  // Stacked bar - multiple metrics per segment
  const stackedChartData = useMemo(() => {
    const nc1Vals = topItems.map(x => sumCol(grouped[x.label] || [], nc))
    const nc2Vals = nc2 !== nc ? topItems.map(x => sumCol(grouped[x.label] || [], nc2)) : null

    return {
      chartData: {
        labels: topItems.map(x => x.label),
        datasets: [
          { label: nc, data: nc1Vals, backgroundColor: alpha(CHART_COLORS[0], 0.75), borderRadius: 4 },
          ...(nc2Vals ? [{ label: nc2, data: nc2Vals, backgroundColor: alpha(CHART_COLORS[2], 0.75), borderRadius: 4 }] : []),
        ],
      },
      labels: topItems.map(x => x.label),
      primaryValues: nc1Vals,
      series: [
        { name: nc, values: nc1Vals },
        ...(nc2Vals ? [{ name: nc2, values: nc2Vals }] : []),
      ],
    }
  }, [topItems, grouped, nc, nc2])
  
  // Leaderboard - horizontal bars
  const leaderboardData = useMemo(() => {
    const reversedItems = topItems.slice().reverse()
    return {
      chartData: {
        labels: reversedItems.map(x => x.label),
        datasets: [{
          label: nc,
          data: reversedItems.map(x => x.value),
          backgroundColor: reversedItems.map((_, i) => alpha(CHART_COLORS[i % CHART_COLORS.length], 0.72)),
          borderRadius: 5,
          borderSkipped: false,
        }],
      },
      labels: reversedItems.map(x => x.label),
      values: reversedItems.map(x => x.value),
    }
  }, [topItems, nc])
  
  // Multi-segment comparison
  const segmentComparisonData = useMemo(() => {
    const topByCC2 = topN(grouped2, nc, 6)
    const labels = topItems.slice(0, 8).map(x => x.label)
    
    const datasets = topByCC2.map((seg, i) => {
      const segGroup = groupBy(grouped2[seg.label] || [], cc)
      return {
        label: seg.label,
        data: labels.map(lbl => avgCol(segGroup[lbl] || [], nc)),
        borderColor: CHART_COLORS[i % CHART_COLORS.length],
        backgroundColor: alpha(CHART_COLORS[i % CHART_COLORS.length], 0.06),
        tension: 0.35,
        fill: false,
        pointRadius: 3,
        borderWidth: 2,
      }
    })

    const series = topByCC2.map((seg, i) => ({
      name: seg.label,
      values: datasets[i].data,
    }))
    
    return {
      chartData: { labels, datasets },
      labels,
      primaryValues: datasets[0]?.data || [],
      series,
    }
  }, [grouped2, topItems, cc, nc])
  
  // Count by segment
  const countChartData = useMemo(() => {
    const values = topItems.map(x => grouped[x.label]?.length || 0)
    return {
      chartData: {
        labels: topItems.map(x => x.label),
        datasets: [{
          label: 'Count',
          data: values,
          backgroundColor: topItems.map((_, i) => alpha(CHART_COLORS[(i + 3) % CHART_COLORS.length], 0.65)),
          borderRadius: 5,
          borderSkipped: false,
        }],
      },
      labels: topItems.map(x => x.label),
      values,
    }
  }, [topItems, grouped])
  
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      legend: { 
        display: true, 
        labels: { color: '#6d7f9e', font: { size: 10 }, boxWidth: 8, padding: 10, usePointStyle: true } 
      },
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
        ticks: { color: '#2e3a50', maxRotation: 35, padding: 6, font: { size: 9 } },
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
        const label = topItems[elements[0].index]?.label
        if (label) applyCrossFilter(cc, label)
      }
    },
  }
  
  // Insights
  const insights = useMemo(() => {
    const top = topItems[0]
    const bottom = topItems[topItems.length - 1]
    const segmentSizes = Object.values(grouped).map(g => g.length)
    const avgSize = segmentSizes.reduce((a, b) => a + b, 0) / segmentSizes.length
    
    return [
      { type: 'pos' as const, head: '🏆 Leader', text: <><strong>{top?.label}</strong> dominates with <strong>{fmtNum(top?.value)}</strong> {nc}.</> },
      { type: 'info' as const, head: '◈ Segments', text: <><strong>{Object.keys(grouped).length}</strong> {cc} segments · avg <strong>{Math.round(avgSize)}</strong> rows each.</> },
      { type: 'warn' as const, head: '⚡ Gap', text: <>Top-bottom gap: <strong>{fmtNum((top?.value || 0) - (bottom?.value || 0))}</strong>.</> },
      { type: 'crit' as const, head: '↕ Distribution', text: <>Range: <strong>{fmtNum(bottom?.value)}</strong> to <strong>{fmtNum(top?.value)}</strong>.</> },
    ]
  }, [topItems, grouped, nc, cc])
  
  return (
    <div className="animate-section-in">
      <KPIRow kpis={kpis} />
      
      <ChartGrid columns={2}>
        <ChartCard
          title={`${nc} by ${cc}`}
          subtitle="Stacked multi-metric view"
          tag="stacked bar"
          height={240}
          explainData={{
            title: `${nc} by ${cc}`,
            chartType: 'bar',
            xLabel: cc,
            yLabel: nc,
            labels: stackedChartData.labels,
            values: stackedChartData.primaryValues,
            series: stackedChartData.series,
          }}
        >
          <Bar data={stackedChartData.chartData} options={{ ...chartOptions, scales: { ...chartOptions.scales, x: { ...chartOptions.scales.x, stacked: true }, y: { ...chartOptions.scales.y, stacked: true } } }} />
        </ChartCard>
        <ChartCard
          title="Segment Leaderboard"
          subtitle="Top 10 ranked"
          tag="ranked"
          height={240}
          explainData={{
            title: 'Segment Leaderboard',
            chartType: 'horizontal bar',
            xLabel: nc,
            yLabel: cc,
            labels: leaderboardData.labels,
            values: leaderboardData.values,
          }}
        >
          <Bar data={leaderboardData.chartData} options={{ ...chartOptions, indexAxis: 'y' as const, plugins: { ...chartOptions.plugins, legend: { display: false } } }} />
        </ChartCard>
      </ChartGrid>
      
      <ChartGrid columns={2}>
        <ChartCard
          title={`Cross-Segment: ${cc2} vs ${cc}`}
          subtitle="Multi-line comparison"
          tag="multi-line"
          height={220}
          explainData={{
            title: `Cross-Segment: ${cc2} vs ${cc}`,
            chartType: 'line',
            xLabel: cc,
            yLabel: `avg ${nc}`,
            labels: segmentComparisonData.labels,
            values: segmentComparisonData.primaryValues,
            series: segmentComparisonData.series,
          }}
        >
          <Line data={segmentComparisonData.chartData} options={chartOptions} />
        </ChartCard>
        <ChartCard
          title="Segment Size"
          subtitle="Record count per group"
          tag="bar"
          height={220}
          explainData={{
            title: 'Segment Size',
            chartType: 'bar',
            xLabel: cc,
            yLabel: 'record count',
            labels: countChartData.labels,
            values: countChartData.values,
          }}
        >
          <Bar data={countChartData.chartData} options={{ ...chartOptions, plugins: { ...chartOptions.plugins, legend: { display: false } } }} />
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
