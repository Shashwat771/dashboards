'use client'

import { useDataViz } from '@/lib/dataviz-store'
import { InsightCard } from './InsightCard'

export function IntelligenceBrief() {
  const { insights, insightStatus, insightScanMs, insightHumanized, runAutoScan } = useDataViz()
  const visible = insights.filter(i => !i.dismissed)
  const isScanning = insightStatus === 'scanning' || insightStatus === 'humanizing'
  const showFallbackBanner = insightStatus === 'ready' && visible.length > 0 && !insightHumanized

  if (insightStatus === 'idle' && !visible.length) return null

  return (
    <section
      data-testid="intelligence-brief"
      className="relative mb-[26px] border-2 border-[var(--foreground)] bg-[var(--surface)] overflow-hidden"
      style={{ boxShadow: '5px 5px 0 0 var(--foreground)' }}
    >
      {/* Top stripe */}
      <div
        className="h-[6px] w-full"
        style={{ background: 'linear-gradient(90deg, #002fa7 0%, #6e3ff7 25%, #ff5c39 50%, #f5c542 75%, #d1ff36 100%)' }}
      />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-[10px] px-[16px] py-[12px] border-b-2 border-[var(--foreground)] bg-[#111111]">
        <div className="flex items-center gap-[10px] min-w-0">
          <span
            className="font-mono text-[9px] uppercase tracking-[0.14em] font-bold px-[8px] py-[3px] border-2 border-[#d1ff36]"
            style={{ background: '#d1ff36', color: '#111' }}
          >
            ◈ INTELLIGENCE BRIEF
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#d1ff36] font-semibold">
            {isScanning && (insightStatus === 'scanning' ? 'Scanning data…' : 'Humanizing insights…')}
            {insightStatus === 'ready' && (
              <>
                {visible.length} insight{visible.length === 1 ? '' : 's'}
                {insightScanMs ? ` · scanned in ${(insightScanMs / 1000).toFixed(1)}s` : ''}
              </>
            )}
            {insightStatus === 'error' && 'Scan failed — showing fallback'}
          </span>
        </div>
        <div className="flex items-center gap-[8px]">
          <button
            data-testid="regenerate-insights"
            onClick={() => runAutoScan()}
            disabled={isScanning}
            className="font-mono text-[9px] uppercase tracking-[0.14em] font-bold px-[10px] py-[5px] border-2 border-[#d1ff36] text-[#d1ff36] bg-transparent hover:bg-[#d1ff36] hover:text-[#111] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isScanning ? '⟳ Scanning' : '⟳ Regenerate'}
          </button>
        </div>
      </div>

      {/* AI unavailable banner — shown when insights are template-only (no API key / Gemini failed) */}
      {showFallbackBanner && (
        <div
          data-testid="insights-fallback-banner"
          className="px-[16px] py-[8px] border-b-2 border-[var(--foreground)] bg-[#3a2a00] text-[#f5c542] font-mono text-[10.5px] uppercase tracking-[0.10em] flex items-center gap-[8px]"
        >
          <span aria-hidden>⚠</span>
          <span>AI unavailable — showing template insights. Add a Gemini API key in “Ask Your Data” to get humanized commentary.</span>
        </div>
      )}

      {/* Content */}
      <div className="p-[14px]">
        {isScanning && !visible.length ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[12px]">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="border-2 border-[var(--foreground)] bg-[var(--surface-2)] h-[170px] animate-pulse"
                style={{ boxShadow: '4px 4px 0 0 var(--foreground)' }}
              />
            ))}
          </div>
        ) : visible.length ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[12px]">
            {visible.map((ins, i) => (
              <InsightCard key={ins.id} insight={ins} index={i} />
            ))}
          </div>
        ) : (
          <div className="text-center py-6 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--foreground-muted)]">
            No notable patterns detected — try uploading more data or different columns.
          </div>
        )}
      </div>
    </section>
  )
}
