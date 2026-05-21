'use client'

import { useMemo } from 'react'
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement, PointElement, Filler, Title, Tooltip, Legend } from 'chart.js'
import { Line, Bar } from 'react-chartjs-2'
import { useDataViz } from '@/lib/dataviz-store'
import { getNum, getDate, groupBy, sumCol, fmtNum, safeFixed } from '@/lib/dataviz-utils'
import { CHART_COLORS, alpha } from '@/lib/dataviz-types'
import { KPIRow } from '../KPICard'
import { ChartCard, ChartGrid, SectionLabel, InsightBox, InsightsGrid } from '../ChartCard'

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Filler, Title, Tooltip, Legend)

export function TrendsDashboard() {
  const { getWorkingData, columns } = useDataViz()
  const data = getWorkingData()
  
  const nc = getNum(columns, 0)
  const dc = getDate(columns)
  
  // Time series data
  const timeSeries = useMemo(() => {
    const grouped = groupBy(data, dc)
    const sortedKeys = Object.keys(grouped).sort()
    
    return sortedKeys.map(k => ({
      label: k,
      value: sumCol(grouped[k], nc),
    }))
  }, [data, dc, nc])
  
  // Calculate forecast (simple linear regression)
  const forecast = useMemo(() => {
    if (timeSeries.length < 3) return []
    
    const n = timeSeries.length
    const xs = Array.from({ length: n }, (_, i) => i)
    const ys = timeSeries.map(t => t.value)
    
    const sumX = xs.reduce((a, b) => a + b, 0)
    const sumY = ys.reduce((a, b) => a + b, 0)
    const sumXY = xs.reduce((s, x, i) => s + x * ys[i], 0)
    const sumX2 = xs.reduce((s, x) => s + x * x, 0)
    
    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX)
    const intercept = (sumY - slope * sumX) / n
    
    // Project 5 periods ahead
    const forecastPoints = []
    for (let i = 0; i < 5; i++) {
      forecastPoints.push(slope * (n + i) + intercept)
    }
    
    return forecastPoints
  }, [timeSeries])
  
  // Rolling average
  const rollingAvg = useMemo(() => {
    const window = 3
    return timeSeries.map((_, i, arr) => {
      const start = Math.max(0, i - window + 1)
      const slice = arr.slice(start, i + 1)
      return slice.reduce((s, t) => s + t.value, 0) / slice.length
    })
  }, [timeSeries])
  
  // KPIs
  const kpis = useMemo(() => {
    const values = timeSeries.map(t => t.value)
    const peak = Math.max(...values)
    const first = values[0] || 0
    const last = values[values.length - 1] || 0
    const change = first ? ((last - first) / first * 100) : 0
    
    return [
      { label: 'Time Points', value: timeSeries.length.toString(), sub: 'unique periods' },
      { label: `Peak ${nc}`, value: fmtNum(peak), sub: 'highest period' },
      { label: 'Net Change', value: `${change >= 0 ? '+' : ''}${safeFixed(change, 1)}%`, sub: 'first → last period' },
      { label: 'Forecast End', value: fmtNum(forecast[forecast.length - 1] || last), sub: '5-period projection' },
    ]
  }, [timeSeries, forecast, nc])
  
  // Main chart with forecast
  const mainChart = useMemo(() => {
    const labels = [...timeSeries.map(t => t.label), ...Array(forecast.length).fill('').map((_, i) => `F${i + 1}`)]
    const actual = timeSeries.map(t => t.value)
    const forecastFull = [...Array(timeSeries.length).fill(null), ...forecast]
    const rollingFull = rollingAvg
    
    return {
      labels,
      datasets: [
        {
          label: 'Actual',
          data: actual,
          borderColor: CHART_COLORS[0],
          backgroundColor: alpha(CHART_COLORS[0], 0.15),
          borderWidth: 2,
          fill: true,
          tension: 0.35,
          pointRadius: 3,
          pointBackgroundColor: CHART_COLORS[0],
        },
        {
          label: 'Rolling Avg',
          data: rollingFull,
          borderColor: CHART_COLORS[2],
          borderWidth: 2,
          borderDash: [4, 4],
          fill: false,
          tension: 0.35,
          pointRadius: 0,
        },
        {
          label: 'Forecast',
          data: forecastFull,
          borderColor: CHART_COLORS[3],
          backgroundColor: alpha(CHART_COLORS[3], 0.1),
          borderWidth: 2,
          borderDash: [6, 3],
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointBackgroundColor: CHART_COLORS[3],
        },
      ],
    }
  }, [timeSeries, forecast, rollingAvg])
  
  // Period comparison chart data
  const { compChart, firstHalf, secondHalf } = useMemo(() => {
    const mid = Math.floor(timeSeries.length / 2)
    const firstHalf = timeSeries.slice(0, mid)
    const secondHalf = timeSeries.slice(mid)
    
    const maxLen = Math.max(firstHalf.length, secondHalf.length)
    const labels = Array.from({ length: maxLen }, (_, i) => `P${i + 1}`)
    
    return {
      firstHalf,
      secondHalf,
      compChart: {
        labels,
        datasets: [
          {
            label: 'First Half',
            data: firstHalf.map(t => t.value),
            borderColor: CHART_COLORS[0],
            backgroundColor: alpha(CHART_COLORS[0], 0.6),
            borderWidth: 1,
            borderRadius: 4,
          },
          {
            label: 'Second Half',
            data: secondHalf.map(t => t.value),
            borderColor: CHART_COLORS[2],
            backgroundColor: alpha(CHART_COLORS[2], 0.6),
            borderWidth: 1,
            borderRadius: 4,
          },
        ],
      },
    }
  }, [timeSeries])

  // Cumulative data
  const cumulativeData = useMemo(() => {
    const vals = timeSeries.reduce((acc: number[], t) => {
      acc.push((acc[acc.length - 1] || 0) + t.value)
      return acc
    }, [])
    return vals
  }, [timeSeries])
  
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      legend: { 
        display: true, 
        labels: { color: '#6d7f9e', font: { size: 11 }, boxWidth: 8, padding: 12, usePointStyle: true } 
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
  }
  
  // Insights
  const insights = useMemo(() => {
    const values = timeSeries.map(t => t.value)
    const peakIdx = values.indexOf(Math.max(...values))
    const trough = Math.min(...values)
    const avg = values.reduce((a, b) => a + b, 0) / values.length
    const trend = forecast.length > 1 ? (forecast[forecast.length - 1] > forecast[0] ? 'upward' : 'downward') : 'flat'
    
    return [
      { type: 'pos' as const, head: '📈 Peak', text: <>Highest at <strong>{timeSeries[peakIdx]?.label}</strong>: <strong>{fmtNum(values[peakIdx])}</strong>.</> },
      { type: 'info' as const, head: '◈ Periods', text: <><strong>{timeSeries.length}</strong> time periods analyzed with <strong>5</strong> forecasted.</> },
      { type: 'warn' as const, head: '⚡ Range', text: <>Peak <strong>{fmtNum(Math.max(...values))}</strong> vs Trough <strong>{fmtNum(trough)}</strong>.</> },
      { type: 'crit' as const, head: '↗ Trend', text: <>Forecast shows <strong>{trend}</strong> trajectory. Avg: <strong>{fmtNum(avg)}</strong>.</> },
    ]
  }, [timeSeries, forecast])
  
  if (timeSeries.length < 2) {
    return (
      <div className="text-center py-20 text-[var(--foreground-muted)]">
        Need at least 2 time periods for trend analysis. Check your date column.
      </div>
    )
  }
  
  return (
    <div className="animate-section-in">
      <KPIRow kpis={kpis} />
      
      <ChartGrid columns={1}>
        <ChartCard
          title={`${nc} Over Time + Forecast`}
          subtitle="Actual · rolling avg · forecast"
          tag="multi-layer"
          height={280}
          explainData={{
            title: `${nc} Over Time + Forecast`,
            chartType: 'line with forecast',
            yLabel: nc,
            labels: timeSeries.map((t) => t.label),
            values: timeSeries.map((t) => t.value),
          }}
        >
          <Line data={mainChart} options={chartOptions} />
        </ChartCard>
      </ChartGrid>
      
      <ChartGrid columns={2}>
        <ChartCard
          title="Period Comparison"
          subtitle="First half vs second half"
          tag="comparison"
          height={220}
          explainData={{
            title: 'Period Comparison',
            chartType: 'bar',
            xLabel: 'period',
            yLabel: nc,
            labels: firstHalf.map((t) => t.label),
            values: firstHalf.map((t) => t.value),
            series: [
              { name: 'First Half', values: firstHalf.map((t) => t.value) },
              { name: 'Second Half', values: secondHalf.map((t) => t.value) },
            ],
          }}
        >
          <Bar data={compChart} options={{ ...chartOptions, plugins: { ...chartOptions.plugins, legend: { ...chartOptions.plugins.legend, display: true } } }} />
        </ChartCard>
        <ChartCard
          title="Cumulative Trend"
          subtitle="Running total over time"
          tag="cumulative"
          height={220}
          explainData={{
            title: 'Cumulative Trend',
            chartType: 'area',
            xLabel: dc,
            yLabel: `Cumulative ${nc}`,
            labels: timeSeries.map((t) => t.label),
            values: cumulativeData,
          }}
        >
          <Line 
            data={{
              labels: timeSeries.map(t => t.label),
              datasets: [{
                label: 'Cumulative',
                data: cumulativeData,
                borderColor: CHART_COLORS[4],
                backgroundColor: alpha(CHART_COLORS[4], 0.1),
                borderWidth: 2,
                fill: true,
                tension: 0.35,
                pointRadius: 2,
              }],
            }} 
            options={chartOptions} 
          />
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
