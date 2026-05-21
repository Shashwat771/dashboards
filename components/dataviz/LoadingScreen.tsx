'use client'

import { useDataViz } from '@/lib/dataviz-store'

export function LoadingScreen() {
  const { loadingStep } = useDataViz()
  
  return (
    <div className="min-h-screen flex items-center justify-center flex-col gap-7 bg-[var(--background)] p-5">
      {/* Spinning Gem */}
      <div className="w-14 h-14 bg-gradient-1 rounded-[14px] flex items-center justify-center text-2xl animate-spin-slow">
        ◆
      </div>
      
      {/* Title */}
      <div className="font-display text-[22px] font-bold">
        Analyzing Data
      </div>
      
      {/* Progress Bar */}
      <div className="w-[min(260px,80vw)] h-[2px] bg-[var(--surface-3)] rounded-[2px] overflow-hidden">
        <div className="h-full bg-gradient-1 rounded-[2px] animate-loader-bar" />
      </div>
      
      {/* Step Text */}
      <div className="font-mono text-[11px] text-[var(--foreground-dim)]">
        {loadingStep || 'Building 9 dashboards…'}
      </div>
    </div>
  )
}
