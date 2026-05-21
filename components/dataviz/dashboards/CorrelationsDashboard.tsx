'use client'

import { useMemo } from 'react'
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, RadialLinearScale, PointElement, LineElement, Title, Tooltip, Legend } from 'chart.js'
import { Bar, Scatter, Radar } from 'react-chartjs-2'
import { useDataViz } from '@/lib/dataviz-store'
import { avgCol, pearson, fmtNum, safeFixed } from '@/lib/dataviz-utils'
import { CHART_COLORS, alpha } from '@/lib/dataviz-types'
import { KPIRow } from '../KPICard'
import { ChartCard, ChartGrid, SectionLabel, InsightBox, InsightsGrid } from '../ChartCard'

ChartJS.register(CategoryScale, LinearScale, BarElement, RadialLinearScale, PointElement, LineElement, Title, Tooltip, Legend)

export function CorrelationsDashboard() {
  const { getWorkingData, columns } = useDataViz()
  const data = getWorkingData()
  const numCols = columns.num.slice(0, 8)
  
  // Calculate correlation matrix
  const matrix = useMemo(() => {
    return numCols.map(a => 
      numCols.map(b => {
        const pairs = data.map(r => [parseFloat(String(r[a])), parseFloat(String(r[b]))] as [number, number])
          .filter(([x, y]) => !isNaN(x) && !isNaN(y))
        return pearson(pairs.map(p => p[0]), pairs.map(p => p[1]))
      })
    )
  }, [data, numCols])
  
  // Find best correlation pair
  const bestPair = useMemo(() => {
    let best = { a: '', b: '', r: 0 }
    numCols.forEach((a, i) => 
      numCols.forEach((b, j) => {
        if (i >= j) return
        const r = matrix[i][j]
        if (Math.abs(r) > Math.abs(best.r)) best = { a, b, r }
      })
    )
    return best
  }, [matrix, numCols])
  
  // Calculate stats
  const avgCorr = useMemo(() => {
    const pairs = matrix.flat().filter((_, i) => {
      const r = Math.floor(i / numCols.length)
      const c = i % numCols.length
      return r !== c
    })
    return pairs.reduce((s, v) => s + Math.abs(v), 0) / (pairs.length || 1)
  }, [matrix, numCols.length])
  
  const strongPairs = useMemo(() => {
    return matrix.flat().filter((_, i) => {
      const r = Math.floor(i / numCols.length)
      const c = i % numCols.length
      return r < c && Math.abs(matrix[r][c]) > 0.5
    }).length
  }, [matrix, numCols.length])
  
  // KPIs
  const kpis = useMemo(() => [
    { label: 'Numeric Cols', value: numCols.length.toString(), sub: 'in matrix' },
    { label: 'Best Correlation', value: safeFixed(bestPair.r, 3), sub: `${bestPair.a} ↔ ${bestPair.b}` },
    { label: 'Avg |r|', value: safeFixed(avgCorr, 3), sub: 'across all pairs' },
    { label: 'Strong Pairs', value: strongPairs.toString(), sub: '|r| > 0.5' },
  ], [numCols.length, bestPair, avgCorr, strongPairs])
  
  // Scatter of best pair
  const scatterChart = useMemo(() => {
    if (!bestPair.a || !bestPair.b) return null
    
    const points = data.slice(0, 350).map(r => ({
      x: parseFloat(String(r[bestPair.a])),
      y: parseFloat(String(r[bestPair.b])),
    })).filter(p => !isNaN(p.x) && !isNaN(p.y))
    
    return {
      datasets: [{
        label: `r=${safeFixed(bestPair.r, 3)}`,
        data: points,
        backgroundColor: alpha(CHART_COLORS[2], 0.42),
        borderColor: alpha(CHART_COLORS[2], 0.75),
        borderWidth: 1,
        pointRadius: 3,
      }],
    }
  }, [data, bestPair])
  
  // Variance chart
  const means = useMemo(() => numCols.map(c => avgCol(data, c)), [data, numCols])
  const variances = useMemo(() => {
    return numCols.map((c, i) => {
      const vals = data.map(r => parseFloat(String(r[c]))).filter(x => !isNaN(x))
      const std = Math.sqrt(vals.reduce((s, v) => s + Math.pow(v - means[i], 2), 0) / (vals.length || 1))
      return means[i] !== 0 ? Math.abs(std / means[i] * 100) : std
    })
  }, [data, numCols, means])
  
  const varianceChart = useMemo(() => ({
    labels: numCols,
    datasets: [{
      label: 'CV%',
      data: variances,
      backgroundColor: numCols.map((_, i) => alpha(CHART_COLORS[i % CHART_COLORS.length], 0.72)),
      borderRadius: 5,
      borderSkipped: false,
    }],
  }), [numCols, variances])
  
  // Radar chart - normalized means
  const radarData = useMemo(() => {
    const minMean = Math.min(...means)
    const maxMean = Math.max(...means)
    const range = maxMean - minMean || 1
    const normMeans = means.map(m => ((m - minMean) / range) * 100)
    
    return {
      chartData: {
        labels: numCols,
        datasets: [{
          label: 'Normalised Mean (0–100)',
          data: normMeans,
          backgroundColor: alpha(CHART_COLORS[0], 0.12),
          borderColor: CHART_COLORS[0],
          borderWidth: 2,
          pointBackgroundColor: numCols.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]),
          pointBorderColor: 'transparent',
          pointRadius: 4,
        }],
      },
      labels: numCols,
      values: normMeans,
    }
  }, [numCols, means])
  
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
        grid: { color: 'rgba(255,255,255,0.025)' },
        border: { display: false },
        ticks: { color: '#2e3a50', font: { size: 10 } },
      },
      y: {
        grid: { color: 'rgba(255,255,255,0.025)' },
        border: { display: false },
        ticks: { color: '#2e3a50', font: { size: 10 } },
      },
    },
    animation: { duration: 500, easing: 'easeOutCubic' as const },
  }
  
  const radarOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      r: {
        min: 0,
        max: 100,
        grid: { color: 'rgba(255,255,255,0.06)' },
        angleLines: { color: 'rgba(255,255,255,0.06)' },
        ticks: { 
          display: true, 
          backdropColor: 'transparent', 
          color: '#2e3a50', 
          font: { size: 9 },
          stepSize: 25,
        },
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
    { type: 'pos' as const, head: '🔗 Strongest Pair', text: <><strong>{bestPair.a}</strong> & <strong>{bestPair.b}</strong>: r = <strong>{safeFixed(bestPair.r, 3)}</strong>.</> },
    { type: 'info' as const, head: '◈ Matrix', text: <><strong>{numCols.length}×{numCols.length}</strong> matrix · avg |r| = <strong>{safeFixed(avgCorr, 3)}</strong>.</> },
    { type: 'warn' as const, head: '⚡ Collinearity', text: <>Pairs |r|&gt;0.5: <strong>{strongPairs}</strong> detected.</> },
  ], [bestPair, numCols.length, avgCorr, strongPairs])
  
  if (numCols.length < 2) {
    return (
      <div className="text-center py-20 text-[var(--foreground-muted)]">
        Need at least 2 numeric columns for correlation analysis.
      </div>
    )
  }
  
  return (
    <div className="animate-section-in">
      <KPIRow kpis={kpis} />
      
      {/* Correlation Heatmap */}
      <ChartCard title="Correlation Heatmap" subtitle="Pearson r — all numeric columns" tag="heatmap" fullWidth>
        <div className="overflow-x-auto scroll-touch pb-2">
          <div 
            className="grid gap-[2px]"
            style={{ 
              gridTemplateColumns: `100px ${numCols.map(() => '50px').join(' ')}`,
              minWidth: `${100 + numCols.length * 52}px`,
            }}
          >
            {/* Header row */}
            <div />
            {numCols.map(c => (
              <div 
                key={c} 
                className="font-mono text-[8px] text-[var(--foreground-dim)] text-center p-1 overflow-hidden text-ellipsis whitespace-nowrap"
                style={{ writingMode: 'vertical-rl', textOrientation: 'mixed', height: '60px', transform: 'rotate(180deg)' }}
              >
                {c}
              </div>
            ))}
            
            {/* Data rows */}
            {numCols.map((ra, i) => (
              <>
                <div key={`label-${ra}`} className="font-mono text-[8px] text-[var(--foreground-muted)] flex items-center pr-[6px] overflow-hidden text-ellipsis whitespace-nowrap">
                  {ra}
                </div>
                {numCols.map((_, j) => {
                  const r = matrix[i][j]
                  const ab = Math.abs(r)
                  const bg = i === j 
                    ? alpha(CHART_COLORS[0], 0.28)
                    : (r > 0 ? alpha(CHART_COLORS[2], ab * 0.72) : alpha(CHART_COLORS[1], ab * 0.72))
                  
                  return (
                    <div 
                      key={`${i}-${j}`}
                      className="h-[38px] rounded-[5px] flex items-center justify-center font-mono text-[9px] font-medium transition-opacity hover:opacity-75 cursor-default"
                      style={{ 
                        background: bg, 
                        color: ab > 0.45 ? '#e2eaf8' : '#6d7f9e',
                      }}
                      title={`${numCols[i]} ↔ ${numCols[j]}: ${safeFixed(r, 2)}`}
                    >
                      {safeFixed(r, 2)}
                    </div>
                  )
                })}
              </>
            ))}
          </div>
        </div>
      </ChartCard>
      
      <ChartGrid columns={2}>
        <ChartCard
          title={`${bestPair.a} vs ${bestPair.b}`}
          subtitle="Highest corr pair scatter"
          tag="scatter"
          height={260}
          explainData={{
            title: `${bestPair.a} vs ${bestPair.b}`,
            subtitle: `Pearson r = ${safeFixed(bestPair.r, 3)}`,
            chartType: 'scatter',
            xLabel: bestPair.a,
            yLabel: bestPair.b,
          }}
        >
          {scatterChart && <Scatter data={scatterChart} options={chartOptions} />}
        </ChartCard>
        <ChartCard
          title="Column Variances"
          subtitle="Coefficient of variation per column"
          tag="bar"
          height={220}
          explainData={{
            title: 'Column Variances',
            chartType: 'bar',
            xLabel: 'numeric column',
            yLabel: 'CV% (coeff. of variation)',
            labels: numCols,
            values: variances,
          }}
        >
          <Bar data={varianceChart} options={chartOptions} />
        </ChartCard>
      </ChartGrid>
      
      <ChartGrid columns={1}>
        <ChartCard
          title="Mean Profile"
          subtitle="Min-max normalised mean per column (0–100)"
          tag="radar"
          height={260}
          explainData={{
            title: 'Mean Profile',
            subtitle: 'Normalised mean (0–100) per numeric column',
            chartType: 'radar',
            xLabel: 'numeric column',
            yLabel: 'normalised mean (0–100)',
            labels: radarData.labels,
            values: radarData.values,
          }}
        >
          <Radar data={radarData.chartData} options={radarOptions} />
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
