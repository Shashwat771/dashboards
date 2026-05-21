'use client'

import { useMemo, useState } from 'react'
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, ArcElement, LineElement, PointElement, Filler, Title, Tooltip, Legend } from 'chart.js'
import { Bar, Doughnut, Line, Pie } from 'react-chartjs-2'
import { useDataViz } from '@/lib/dataviz-store'
import { getNum, getCat, groupBy, sumCol, avgCol, topN, fmtNum } from '@/lib/dataviz-utils'
import { CHART_COLORS, alpha } from '@/lib/dataviz-types'
import { KPIRow } from '../KPICard'
import { ChartCard, ChartGrid, SectionLabel, InsightBox, InsightsGrid } from '../ChartCard'
import { ChartTypeSwitcher, type ChartType } from '../ChartTypeSwitcher'

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, LineElement, PointElement, Filler, Title, Tooltip, Legend)

export function OverviewDashboard() {
  const { getWorkingData, columns, applyCrossFilter } = useDataViz()
  const data = getWorkingData()

  const nc = getNum(columns, 0)
  const cc = getCat(columns, 0)

  // Switchable chart type for the primary "X by Y" chart
  const [chartType, setChartType] = useState<ChartType>('bar')
  
  // KPIs
  const kpis = useMemo(() => {
    const uniqueVals = new Set(data.map(r => r[cc])).size
    return [
      { label: 'Records', value: data.length.toLocaleString(), sub: 'filtered rows' },
      { label: `${nc} Total`, value: fmtNum(sumCol(data, nc)), sub: 'cumulative sum' },
      { label: `${nc} Avg`, value: fmtNum(avgCol(data, nc)), sub: 'mean per row' },
      { label: `Unique ${cc}`, value: uniqueVals.toLocaleString(), sub: 'distinct categories' },
    ]
  }, [data, nc, cc])
  
  // Grouped data
  const grouped = useMemo(() => groupBy(data, cc), [data, cc])
  const topItems = useMemo(() => topN(grouped, nc, 15), [grouped, nc])
  
  // Bar chart
  const barChart = useMemo(() => ({
    labels: topItems.map(x => x.label),
    datasets: [{
      label: nc,
      data: topItems.map(x => x.value),
      backgroundColor: topItems.map((_, i) => alpha(CHART_COLORS[i % CHART_COLORS.length], 0.78)),
      borderRadius: 6,
      borderSkipped: false,
    }],
  }), [topItems, nc])
  
  // Donut chart
  const donutChart = useMemo(() => ({
    labels: topItems.slice(0, 8).map(x => x.label),
    datasets: [{
      data: topItems.slice(0, 8).map(x => x.value),
      backgroundColor: topItems.slice(0, 8).map((_, i) => alpha(CHART_COLORS[i % CHART_COLORS.length], 0.85)),
      borderColor: 'transparent',
      borderWidth: 0,
      hoverOffset: 6,
    }],
  }), [topItems])
  
  // Ranked bar (horizontal)
  const nc2 = getNum(columns, 1) || nc
  const topBySecond = useMemo(() => topN(grouped, nc2, 10).reverse(), [grouped, nc2])
  const rankedChart = useMemo(() => ({
    labels: topBySecond.map(x => x.label),
    datasets: [{
      label: nc2,
      data: topBySecond.map(x => x.value),
      backgroundColor: topBySecond.map((_, i) => alpha(CHART_COLORS[i % CHART_COLORS.length], 0.72)),
      borderRadius: 5,
      borderSkipped: false,
    }],
  }), [topBySecond, nc2])
  
  // Area chart - count by category
  const areaChart = useMemo(() => ({
    labels: topItems.map(x => x.label),
    datasets: [{
      label: 'Count',
      data: topItems.map(x => grouped[x.label]?.length || 0),
      backgroundColor: alpha(CHART_COLORS[0], 0.15),
      borderColor: CHART_COLORS[0],
      borderWidth: 2,
      fill: true,
      tension: 0.35,
      pointRadius: 2,
    }],
  }), [topItems, grouped])
  
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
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
        ticks: { color: '#2e3a50', maxRotation: 35, padding: 6, font: { size: 10 } },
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
  
  const donutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '65%',
    plugins: {
      legend: { 
        position: 'right' as const, 
        labels: { 
          color: '#6d7f9e', 
          font: { size: 10 }, 
          boxWidth: 8, 
          padding: 8,
          usePointStyle: true,
        } 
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
    const avg = avgCol(data, nc)
    const topRatio = top && avg ? (top.value / (grouped[top.label]?.length || 1) / avg).toFixed(1) : '1'
    
    return [
      { type: 'pos' as const, head: '✦ Top Performer', text: <><strong>{top?.label}</strong> leads with <strong>{fmtNum(top?.value)}</strong> {nc}.</> },
      { type: 'info' as const, head: '◈ Data Scale', text: <><strong>{data.length.toLocaleString()}</strong> rows · <strong>{new Set(data.map(r => r[cc])).size}</strong> unique {cc} values · Total: <strong>{fmtNum(sumCol(data, nc))}</strong>.</> },
      { type: 'warn' as const, head: '⚠ Lowest', text: <><strong>{bottom?.label}</strong> is lowest at <strong>{fmtNum(bottom?.value)}</strong>.</> },
      { type: 'crit' as const, head: '↕ Avg', text: <>Average {nc}: <strong>{fmtNum(avg)}</strong>. Top is <strong>{topRatio}×</strong> above average.</> },
    ]
  }, [topItems, data, nc, cc, grouped])
  
  return (
    <div className="animate-section-in">
      <KPIRow kpis={kpis} />
      
      <ChartGrid columns={2}>
        <ChartCard
          title={`${nc} by ${cc}`}
          subtitle="Click bar to cross-filter"
          tag={`${chartType} — clickable`}
          height={240}
          headerExtra={
            <ChartTypeSwitcher value={chartType} onChange={setChartType} />
          }
          explainData={{
            title: `${nc} by ${cc}`,
            subtitle: 'Top categories',
            chartType,
            xLabel: cc,
            yLabel: nc,
            labels: topItems.map((x) => x.label),
            values: topItems.map((x) => x.value),
          }}
        >
          {chartType === 'bar' && <Bar data={barChart} options={chartOptions} />}
          {chartType === 'line' && (
            <Line
              data={{
                ...barChart,
                datasets: barChart.datasets.map((ds) => ({
                  ...ds,
                  borderColor: CHART_COLORS[0],
                  backgroundColor: alpha(CHART_COLORS[0], 0.2),
                  borderWidth: 2,
                  tension: 0.35,
                  pointRadius: 2,
                  fill: false,
                })),
              }}
              options={chartOptions}
            />
          )}
          {chartType === 'area' && (
            <Line
              data={{
                ...barChart,
                datasets: barChart.datasets.map((ds) => ({
                  ...ds,
                  borderColor: CHART_COLORS[0],
                  backgroundColor: alpha(CHART_COLORS[0], 0.18),
                  borderWidth: 2,
                  tension: 0.35,
                  pointRadius: 2,
                  fill: true,
                })),
              }}
              options={chartOptions}
            />
          )}
          {chartType === 'pie' && (
            <Pie
              data={{
                labels: topItems.slice(0, 8).map((x) => x.label),
                datasets: [
                  {
                    data: topItems.slice(0, 8).map((x) => x.value),
                    backgroundColor: topItems
                      .slice(0, 8)
                      .map((_, i) => alpha(CHART_COLORS[i % CHART_COLORS.length], 0.85)),
                    borderColor: 'transparent',
                    borderWidth: 0,
                  },
                ],
              }}
              options={donutOptions}
            />
          )}
        </ChartCard>
        <ChartCard
          title={`Share of ${cc}`}
          subtitle="Click slice to drill-down"
          tag="donut — clickable"
          height={240}
          explainData={{
            title: `Share of ${cc}`,
            chartType: 'donut',
            xLabel: cc,
            yLabel: nc,
            labels: topItems.slice(0, 8).map((x) => x.label),
            values: topItems.slice(0, 8).map((x) => x.value),
          }}
        >
          <Doughnut data={donutChart} options={donutOptions} />
        </ChartCard>
      </ChartGrid>
      
      <ChartGrid columns="2-1">
        <ChartCard
          title={`${nc2} Ranked`}
          subtitle="Horizontal leaderboard"
          tag="ranked bar"
          height={220}
          explainData={{
            title: `${nc2} Ranked`,
            chartType: 'horizontal bar',
            xLabel: nc2,
            yLabel: cc,
            labels: topBySecond.map((x) => x.label),
            values: topBySecond.map((x) => x.value),
          }}
        >
          <Bar data={rankedChart} options={{ ...chartOptions, indexAxis: 'y' as const }} />
        </ChartCard>
        <ChartCard
          title={`Volume by ${cc}`}
          subtitle="Record count per category"
          tag="area"
          height={220}
          explainData={{
            title: `Volume by ${cc}`,
            chartType: 'area',
            xLabel: cc,
            yLabel: 'count',
            labels: topItems.map((x) => x.label),
            values: topItems.map((x) => grouped[x.label]?.length || 0),
          }}
        >
          <Line data={areaChart} options={chartOptions} />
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
