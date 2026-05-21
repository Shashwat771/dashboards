'use client'

import { useMemo } from 'react'
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement, PointElement, Title, Tooltip, Legend } from 'chart.js'
import { Bar, Scatter, Line } from 'react-chartjs-2'
import { useDataViz } from '@/lib/dataviz-store'
import { getNum, getCat, groupBy, avgCol, topN, detectOutliers, fmtNum, safeFixed } from '@/lib/dataviz-utils'
import { CHART_COLORS, alpha } from '@/lib/dataviz-types'
import { KPIRow } from '../KPICard'
import { ChartCard, ChartGrid, SectionLabel, InsightBox, InsightsGrid } from '../ChartCard'

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Title, Tooltip, Legend)

export function StatisticsDashboard() {
  const { getWorkingData, columns, filteredData, outlierExcluded, toggleOutliers } = useDataViz()
  const data = getWorkingData()
  
  const nc = getNum(columns, 0)
  const nc2 = getNum(columns, 1) || nc
  const cc = getCat(columns, 0)
  const cc2 = getCat(columns, 1) || cc
  
  // Calculate statistics
  const stats = useMemo(() => {
    const vals = data.map(r => parseFloat(String(r[nc]))).filter(x => !isNaN(x)).sort((a, b) => a - b)
    if (!vals.length) return null
    
    const n = vals.length
    const mean = vals.reduce((a, b) => a + b, 0) / n
    const std = Math.sqrt(vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / n)
    const q1 = vals[Math.floor(n * 0.25)]
    const median = vals[Math.floor(n * 0.5)]
    const q3 = vals[Math.floor(n * 0.75)]
    const min = vals[0]
    const max = vals[n - 1]
    
    return { mean, std, q1, median, q3, min, max, n, vals }
  }, [data, nc])
  
  // Outlier detection from full filtered data (before outlier exclusion)
  const outlierInfo = useMemo(() => detectOutliers(filteredData, nc), [filteredData, nc])
  
  // KPIs
  const kpis = useMemo(() => {
    if (!stats) return []
    return [
      { label: `Median ${nc}`, value: fmtNum(stats.median), sub: '50th percentile' },
      { label: 'Std Dev', value: fmtNum(stats.std), sub: 'spread of values' },
      { label: 'IQR', value: fmtNum(stats.q3 - stats.q1), sub: 'Q3 − Q1' },
      { label: 'Working Rows', value: data.length.toLocaleString(), sub: outlierExcluded ? `${outlierInfo.count} removed` : 'full dataset' },
    ]
  }, [stats, data.length, outlierExcluded, outlierInfo.count, nc])
  
  // Histogram
  const histogramChart = useMemo(() => {
    if (!stats) return null
    
    const bins = Math.min(16, Math.ceil(Math.sqrt(stats.vals.length)))
    const bsz = (stats.max - stats.min) / bins || 1
    const bArr = Array.from({ length: bins }, (_, i) => ({ s: stats.min + i * bsz, c: 0 }))
    stats.vals.forEach(v => {
      const i = Math.min(bins - 1, Math.floor((v - stats.min) / bsz))
      if (bArr[i]) bArr[i].c++
    })
    
    return {
      chartData: {
        labels: bArr.map(b => fmtNum(b.s)),
        datasets: [{
          label: 'Frequency',
          data: bArr.map(b => b.c),
          backgroundColor: bArr.map((_, i) => alpha(CHART_COLORS[0], 0.28 + 0.55 * (i / bArr.length))),
          borderColor: bArr.map(() => alpha(CHART_COLORS[0], 0.85)),
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
        }],
      },
      labels: bArr.map(b => fmtNum(b.s)),
      values: bArr.map(b => b.c),
    }
  }, [stats])
  
  // Scatter plot
  const scatterChart = useMemo(() => {
    const points = data.slice(0, 400).map(r => ({
      x: parseFloat(String(r[nc])) || 0,
      y: parseFloat(String(r[nc2])) || 0,
    })).filter(p => !isNaN(p.x) && !isNaN(p.y))
    
    return {
      datasets: [{
        label: `${nc} vs ${nc2}`,
        data: points,
        backgroundColor: alpha(CHART_COLORS[1], 0.42),
        borderColor: alpha(CHART_COLORS[1], 0.75),
        borderWidth: 1,
        pointRadius: 3,
      }],
    }
  }, [data, nc, nc2])
  
  // Box stats by category
  const grouped = useMemo(() => groupBy(data, cc), [data, cc])
  const topCategories = useMemo(() => topN(grouped, nc, 8), [grouped, nc])
  
  const boxChartData = useMemo(() => {
    const q1Vals = topCategories.map(x => {
      const vs = (grouped[x.label] || []).map(r => parseFloat(String(r[nc]))).filter(n => !isNaN(n)).sort((a, b) => a - b)
      return vs[Math.floor(vs.length * 0.25)] || 0
    })
    const medianVals = topCategories.map(x => {
      const vs = (grouped[x.label] || []).map(r => parseFloat(String(r[nc]))).filter(n => !isNaN(n)).sort((a, b) => a - b)
      return vs[Math.floor(vs.length * 0.5)] || 0
    })
    const q3Vals = topCategories.map(x => {
      const vs = (grouped[x.label] || []).map(r => parseFloat(String(r[nc]))).filter(n => !isNaN(n)).sort((a, b) => a - b)
      return vs[Math.floor(vs.length * 0.75)] || 0
    })

    return {
      chartData: {
        labels: topCategories.map(x => x.label),
        datasets: [
          { label: 'Q1', data: q1Vals, backgroundColor: alpha(CHART_COLORS[0], 0.58), borderRadius: 3 },
          { label: 'Median', data: medianVals, backgroundColor: alpha(CHART_COLORS[2], 0.72), borderRadius: 3 },
          { label: 'Q3', data: q3Vals, backgroundColor: alpha(CHART_COLORS[3], 0.62), borderRadius: 3 },
        ],
      },
      labels: topCategories.map(x => x.label),
      medianValues: medianVals,
    }
  }, [topCategories, grouped, nc])
  
  // Multi-line by category
  const grouped2 = useMemo(() => groupBy(data, cc2), [data, cc2])
  const multiLineData = useMemo(() => {
    const catKeys = [...new Set(data.map(r => r[cc]).filter(Boolean))].slice(0, 10) as string[]
    const cat2Keys = Object.keys(grouped2).slice(0, 5)
    
    const datasets = cat2Keys.map((k, i) => {
      const grpC1 = groupBy(grouped2[k] || [], cc)
      return {
        label: k,
        data: catKeys.map(k1 => avgCol(grpC1[k1] || [], nc2)),
        borderColor: CHART_COLORS[i % CHART_COLORS.length],
        backgroundColor: alpha(CHART_COLORS[i % CHART_COLORS.length], 0.06),
        tension: 0.35,
        fill: false,
        pointRadius: 3,
        borderWidth: 2,
      }
    })

    // Build series for explainData from first dataset
    const series = cat2Keys.map(k => {
      const grpC1 = groupBy(grouped2[k] || [], cc)
      return {
        name: k,
        values: catKeys.map(k1 => avgCol(grpC1[k1] || [], nc2)),
      }
    })

    return {
      chartData: { labels: catKeys, datasets },
      labels: catKeys,
      series,
      primaryValues: datasets[0]?.data || [],
    }
  }, [data, cc, cc2, grouped2, nc2])
  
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
    if (!stats) return []
    return [
      { type: 'pos' as const, head: '📊 Distribution', text: <>Median <strong>{fmtNum(stats.median)}</strong> vs mean <strong>{fmtNum(stats.mean)}</strong>.</> },
      { type: 'warn' as const, head: '⚡ Spread', text: <>Std dev <strong>{fmtNum(stats.std)}</strong> · IQR <strong>{fmtNum(stats.q3 - stats.q1)}</strong> · Range <strong>{fmtNum(stats.max - stats.min)}</strong>.</> },
      { type: 'crit' as const, head: '◈ Outliers', text: <><strong>{outlierInfo.count}</strong> outliers ({safeFixed(outlierInfo.count / filteredData.length * 100, 1)}%) — toggle above.</> },
      { type: 'info' as const, head: '↕ Quartiles', text: <>Q1 <strong>{fmtNum(stats.q1)}</strong> · Q2 <strong>{fmtNum(stats.median)}</strong> · Q3 <strong>{fmtNum(stats.q3)}</strong>.</> },
    ]
  }, [stats, outlierInfo, filteredData.length])
  
  if (!stats) {
    return (
      <div className="text-center py-20 text-[var(--foreground-muted)]">
        No numeric data available for statistical analysis.
      </div>
    )
  }
  
  return (
    <div className="animate-section-in">
      {/* Outlier Toggle */}
      <div className="flex items-center gap-[10px] p-[10px] px-[14px] bg-[rgba(242,80,106,0.04)] border border-[rgba(242,80,106,0.12)] rounded-[var(--radius)] mb-3 flex-wrap">
        <span className="font-mono text-[10px] text-[var(--c2)] uppercase tracking-[0.07em] flex-1 min-w-[150px]">
          Outlier Exclusion
        </span>
        <span className="font-mono text-[10px] text-[var(--foreground-dim)]">
          {outlierInfo.count} detected
        </span>
        <label className="relative w-[38px] h-[20px] flex-shrink-0 cursor-pointer">
          <input 
            type="checkbox" 
            checked={outlierExcluded} 
            onChange={(e) => toggleOutliers(e.target.checked)}
            className="opacity-0 w-0 h-0 absolute"
          />
          <span className={`absolute inset-0 rounded-full transition-all duration-300 ${outlierExcluded ? 'bg-[rgba(242,80,106,0.3)]' : 'bg-[var(--surface-3)]'}`}>
            <span className={`absolute h-[14px] w-[14px] left-[3px] bottom-[3px] bg-[var(--foreground-dim)] rounded-full transition-all duration-300 ${outlierExcluded ? 'translate-x-[18px] bg-[var(--c2)]' : ''}`} />
          </span>
        </label>
      </div>
      
      <KPIRow kpis={kpis} />
      
      <ChartGrid columns={2}>
        <ChartCard
          title={`${nc} Distribution`}
          subtitle="Histogram of value frequencies"
          tag="histogram"
          height={230}
          explainData={{
            title: `${nc} Distribution`,
            chartType: 'bar',
            xLabel: `${nc} (bins)`,
            yLabel: 'Frequency',
            labels: histogramChart?.labels,
            values: histogramChart?.values,
          }}
        >
          {histogramChart && <Bar data={histogramChart.chartData} options={chartOptions} />}
        </ChartCard>
        <ChartCard
          title={`${nc} vs ${nc2}`}
          subtitle="Scatter correlation plot"
          tag="scatter"
          height={230}
          explainData={{
            title: `${nc} vs ${nc2}`,
            subtitle: 'Scatter plot — each point is one row',
            chartType: 'scatter',
            xLabel: nc,
            yLabel: nc2,
          }}
        >
          <Scatter data={scatterChart} options={chartOptions} />
        </ChartCard>
      </ChartGrid>
      
      <ChartGrid columns={2}>
        <ChartCard
          title={`Box Stats by ${cc}`}
          subtitle="Q1 · Median · Q3 per category"
          tag="box-style"
          height={220}
          explainData={{
            title: `Box Stats by ${cc}`,
            chartType: 'bar',
            xLabel: cc,
            yLabel: `${nc} (quartiles)`,
            labels: boxChartData.labels,
            values: boxChartData.medianValues,
            series: [
              { name: 'Median', values: boxChartData.medianValues },
            ],
          }}
        >
          <Bar data={boxChartData.chartData} options={{ ...chartOptions, plugins: { ...chartOptions.plugins, legend: { display: true, labels: { color: '#6d7f9e', font: { size: 10 }, boxWidth: 8, usePointStyle: true } } } }} />
        </ChartCard>
        <ChartCard
          title={`${nc2} by ${cc2}`}
          subtitle="Average per category"
          tag="line"
          height={220}
          explainData={{
            title: `${nc2} by ${cc2}`,
            chartType: 'line',
            xLabel: cc,
            yLabel: `Avg ${nc2}`,
            labels: multiLineData.labels,
            values: multiLineData.primaryValues,
            series: multiLineData.series,
          }}
        >
          <Line data={multiLineData.chartData} options={{ ...chartOptions, plugins: { ...chartOptions.plugins, legend: { display: true, labels: { color: '#6d7f9e', font: { size: 10 }, boxWidth: 8, usePointStyle: true } } } }} />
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
