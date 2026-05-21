'use client'

import { useState, useEffect } from 'react'
import { useDataViz } from '@/lib/dataviz-store'
import { exportToCSV } from '@/lib/dataviz-utils'
import { ThemeToggle } from './ThemeToggle'

interface TopbarProps {
  onOpenFormula?: () => void
  onOpenExport?: () => void
  onOpenAi?: () => void
  onOpenReport?: () => void
  onOpenPalette?: () => void
}

export function Topbar({ onOpenFormula, onOpenExport, onOpenAi, onOpenReport, onOpenPalette }: TopbarProps) {
  const {
    fileName,
    filteredData,
    rawData,
    resetApp,
    sheetUrl,
    sheetStatus,
    sheetLastSyncedAt,
    pauseSheet,
    resumeSheet,
  } = useDataViz()
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const [, setTick] = useState(0)
  useEffect(() => {
    if (!sheetUrl) return
    const id = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [sheetUrl])

  // Lock body scroll while drawer open
  useEffect(() => {
    if (typeof document === 'undefined') return
    if (drawerOpen) {
      const prev = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => { document.body.style.overflow = prev }
    }
  }, [drawerOpen])

  const sheetConnected = !!sheetUrl
  const truncatedFileName = fileName.length > 18 ? fileName.slice(0, 18) + '…' : fileName
  const secondsAgo = sheetLastSyncedAt
    ? Math.max(0, Math.floor((Date.now() - sheetLastSyncedAt.getTime()) / 1000))
    : null

  const handleExportFiltered = () => {
    exportToCSV(filteredData, `filtered_${fileName.replace(/\.[^.]+$/, '')}.csv`)
    setDropdownOpen(false)
    setDrawerOpen(false)
  }
  const handleExportFull = () => {
    exportToCSV(rawData, `full_${fileName.replace(/\.[^.]+$/, '')}.csv`)
    setDropdownOpen(false)
    setDrawerOpen(false)
  }

  const closeDrawer = () => setDrawerOpen(false)
  const handleDrawerAction = (cb?: () => void) => {
    if (cb) cb()
    setDrawerOpen(false)
  }

  return (
    <>
      <header
        data-testid="dashboard-topbar"
        className="sticky top-0 z-[100] backdrop-blur-2xl bg-[var(--aurora-card-strong)] border-b border-[var(--aurora-line)] px-[var(--px)] py-3"
      >
        <div className="max-w-[1800px] mx-auto flex items-center justify-between gap-2 sm:gap-3">
          {/* Hamburger (mobile only) */}
          <button
            data-testid="topbar-hamburger-btn"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            className="flex md:!hidden aurora-btn !w-[40px] !h-[40px] !p-0 flex-shrink-0"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 6h18M3 12h18M3 18h18" />
            </svg>
          </button>

          {/* Brand */}
          <div className="flex items-center gap-2.5 flex-shrink-0">
            <div
              className="relative w-9 h-9 rounded-xl flex items-center justify-center text-white font-sora font-extrabold text-[15px]"
              style={{ background: 'var(--aurora-grad-3)', boxShadow: '0 6px 18px rgba(99,102,241,0.42)' }}
            >
              <span className="relative z-10">D</span>
              <span className="absolute inset-0 rounded-xl" style={{ background: 'var(--aurora-grad-ai)', opacity: 0.4, filter: 'blur(8px)' }} />
            </div>
            <div className="hidden sm:flex flex-col leading-none">
              <span className="font-sora text-[14px] font-bold tracking-tight text-[var(--aurora-ink)]">
                DataViz <span className="text-aurora">Studio</span>
              </span>
              <span className="font-jb text-[9px] uppercase tracking-[0.22em] text-[var(--aurora-mute)] mt-1">
                v10 · Aurora
              </span>
            </div>
            {/* Mobile compact brand text */}
            <div className="flex sm:hidden flex-col leading-none">
              <span className="font-sora text-[13px] font-bold tracking-tight text-[var(--aurora-ink)]">
                DataViz<span className="text-aurora">.</span>
              </span>
            </div>
          </div>

          {/* File chip + stats — desktop only */}
          <div className="hidden md:flex items-center gap-2 flex-1 ml-4">
            <span data-testid="topbar-filename" className="aurora-chip max-w-[220px]">
              <span className="w-[6px] h-[6px] rounded-full bg-[var(--aurora-c1)]" />
              <span className="truncate normal-case tracking-normal font-sans text-[11px] text-[var(--aurora-ink)]">{fileName}</span>
            </span>

            {sheetConnected && (
              <span data-testid="topbar-sheet-status" className="aurora-chip">
                {sheetStatus === 'live' && (
                  <>
                    <span data-testid="sheet-dot-live" className="w-[7px] h-[7px] rounded-full bg-[#10b981] aurora-pulse-dot" />
                    <span style={{ color: '#10b981' }} className="font-bold">Live</span>
                    <span className="text-[var(--aurora-mute)] normal-case tracking-normal">{truncatedFileName}</span>
                    <span className="text-[var(--aurora-mute)]">· {secondsAgo ?? 0}s</span>
                    <button onClick={pauseSheet} data-testid="sheet-pause-btn" className="ml-1 px-2 h-[20px] rounded-full bg-[var(--aurora-c4)]/20 text-[var(--aurora-c4)] font-bold text-[9px] hover:opacity-80">Pause</button>
                  </>
                )}
                {sheetStatus === 'paused' && (
                  <>
                    <span data-testid="sheet-dot-paused" className="w-[7px] h-[7px] rounded-full bg-[var(--aurora-mute)]" />
                    <span className="font-bold text-[var(--aurora-mute)]">Paused</span>
                    <button onClick={resumeSheet} data-testid="sheet-resume-btn" className="ml-1 px-2 h-[20px] rounded-full bg-[var(--aurora-c1)]/20 text-[var(--aurora-c1)] font-bold text-[9px] hover:opacity-80">Resume</button>
                  </>
                )}
                {sheetStatus === 'error' && (
                  <>
                    <span data-testid="sheet-dot-error" className="w-[7px] h-[7px] rounded-full bg-[var(--aurora-c3)]" />
                    <span className="font-bold text-[var(--aurora-c3)]">Failed</span>
                    <button onClick={resumeSheet} data-testid="sheet-retry-btn" className="ml-1 px-2 h-[20px] rounded-full bg-[var(--aurora-c3)]/20 text-[var(--aurora-c3)] font-bold text-[9px] hover:opacity-80">Retry</button>
                  </>
                )}
              </span>
            )}
          </div>

          <div className="hidden lg:flex items-center gap-2">
            <span className="aurora-chip">
              <strong className="font-bold text-[var(--aurora-c1)]">{filteredData.length.toLocaleString()}</strong>
              <span className="text-[var(--aurora-mute)] normal-case">filtered</span>
            </span>
            <span className="aurora-chip">
              <strong className="font-bold text-[var(--aurora-c6)]">{rawData.length.toLocaleString()}</strong>
              <span className="text-[var(--aurora-mute)] normal-case">total</span>
            </span>
          </div>

          {/* Mobile layout: Hamburger | Status | New Button */}
          <div className="md:hidden flex items-center justify-between flex-1 ml-3 gap-2">
            {/* Middle: Data rows indicator */}
            <span className="text-[12px] font-medium text-[var(--aurora-ink)]">{rawData.length.toLocaleString()} rows</span>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              {/* Mobile palette opener */}
              {onOpenPalette && (
                <button
                  data-testid="topbar-mobile-palette-btn"
                  onClick={onOpenPalette}
                  title="Command palette"
                  aria-label="Open command palette"
                  className="aurora-btn !h-[32px] !px-2 !p-0 flex items-center justify-center"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                </button>
              )}

              {/* Right: New file button */}
              <button
                data-testid="topbar-mobile-new-btn"
                onClick={resetApp}
                title="New file"
                className="aurora-btn !h-[32px] !px-2 !p-0 flex items-center justify-center"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            </div>
          </div>

          {/* Spacer (mobile) - pushes actions to right */}
          <div className="flex-1 sm:hidden hidden" />

          {/* Actions */}
          <div className="hidden md:flex items-center gap-[4px] sm:gap-[6px] flex-shrink-0">
            {onOpenPalette && (
              <button
                data-testid="topbar-palette-btn"
                onClick={onOpenPalette}
                title="Command palette (⌘K)"
                aria-label="Open command palette"
                className="aurora-btn !h-[40px] sm:!h-[34px] !px-2.5 flex items-center gap-2"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <span className="hidden lg:inline font-jb text-[10px] uppercase tracking-[0.16em] text-[var(--aurora-mute)]">Search</span>
                <kbd className="hidden lg:inline-flex items-center px-1.5 h-[18px] rounded-md border border-[var(--aurora-line)] bg-[var(--aurora-glass)] font-jb text-[9px] uppercase tracking-[0.1em] text-[var(--aurora-mute)]">⌘K</kbd>
              </button>
            )}
            {onOpenAi && (
              <button
                data-testid="topbar-ai-btn"
                onClick={onOpenAi}
                className="hidden md:flex aurora-btn aurora-btn-ai !h-[40px] sm:!h-[34px]"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2 L13.6 8.4 L20 10 L13.6 11.6 L12 18 L10.4 11.6 L4 10 L10.4 8.4 Z" />
                </svg>
                <span className="hidden sm:inline">AI</span>
              </button>
            )}

            {onOpenReport && (
              <button data-testid="topbar-report-btn" onClick={onOpenReport} className="aurora-btn hidden md:inline-flex lg:inline-flex" title="AI Intelligence Report">
                <span className="text-aurora">✦</span>
                <span className="hidden md:inline">Report</span>
              </button>
            )}

            {onOpenFormula && (
              <button data-testid="topbar-formula-btn" onClick={onOpenFormula} className="aurora-btn hidden md:inline-flex lg:inline-flex" title="Formula Builder">
                <span className="font-fraunces italic font-semibold">ƒ</span>
                <span className="hidden md:inline">Formula</span>
              </button>
            )}

            <div className="relative hidden md:flex">
              <button
                data-testid="topbar-export-btn"
                onClick={() => onOpenExport ? onOpenExport() : setDropdownOpen(!dropdownOpen)}
                className="aurora-btn aurora-btn-primary !h-[40px] sm:!h-[34px]"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3v12m0 0l-4-4m4 4l4-4M5 21h14" />
                </svg>
                <span className="hidden sm:inline">Export</span>
              </button>
              {dropdownOpen && (
                <>
                  <div className="fixed inset-0 z-[199]" onClick={() => setDropdownOpen(false)} />
                  <div className="absolute top-[calc(100%+8px)] right-0 aurora-card-strong min-w-[220px] overflow-hidden z-[200] aurora-rise">
                    <div className="font-jb text-[9px] uppercase tracking-[0.18em] text-[var(--aurora-mute)] px-4 pt-3 pb-2 border-b border-[var(--aurora-line)]">Export Data</div>
                    <button data-testid="export-filtered-btn" onClick={handleExportFiltered} className="w-full text-left flex items-center gap-3 px-4 py-3 text-[12.5px] text-[var(--aurora-ink)] hover:bg-[var(--aurora-glass)] transition-colors">
                      <span className="text-[var(--aurora-c1)]">▣</span> Filtered Data (CSV)
                    </button>
                    <button data-testid="export-full-btn" onClick={handleExportFull} className="w-full text-left flex items-center gap-3 px-4 py-3 text-[12.5px] text-[var(--aurora-ink)] border-t border-[var(--aurora-line)] hover:bg-[var(--aurora-glass)] transition-colors">
                      <span className="text-[var(--aurora-c6)]">▤</span> Full Dataset (CSV)
                    </button>
                  </div>
                </>
              )}
            </div>

            <button data-testid="topbar-new-btn" onClick={resetApp} title="New file" className="aurora-btn hidden md:inline-flex lg:inline-flex">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8"/>
                <path d="M3 3v5h5"/>
              </svg>
              <span className="hidden md:inline">New</span>
            </button>

            <div className="hidden md:block">
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      {/* ─── Mobile slide-in drawer ─── */}
      {drawerOpen && (
        <div
          data-testid="topbar-drawer"
          className="fixed inset-0 z-[300] sm:hidden"
          role="dialog"
          aria-modal="true"
        >
          {/* Backdrop */}
          <div
            data-testid="topbar-drawer-backdrop"
            onClick={closeDrawer}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px] aurora-fade-in"
          />

          {/* Drawer panel */}
          <aside
            className="absolute top-0 left-0 h-full w-[86%] max-w-[340px] bg-[var(--aurora-card-strong)] border-r border-[var(--aurora-line)] shadow-2xl flex flex-col aurora-slide-in-left overflow-hidden"
            style={{ backdropFilter: 'blur(28px) saturate(160%)', WebkitBackdropFilter: 'blur(28px) saturate(160%)' }}
          >
            {/* Drawer header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--aurora-line)] flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div
                  className="relative w-9 h-9 rounded-xl flex items-center justify-center text-white font-sora font-extrabold text-[15px]"
                  style={{ background: 'var(--aurora-grad-3)', boxShadow: '0 6px 18px rgba(99,102,241,0.42)' }}
                >
                  D
                </div>
                <div className="flex flex-col leading-none">
                  <span className="font-sora text-[14px] font-bold tracking-tight text-[var(--aurora-ink)]">
                    DataViz <span className="text-aurora">Studio</span>
                  </span>
                  <span className="font-jb text-[9px] uppercase tracking-[0.22em] text-[var(--aurora-mute)] mt-1">
                    v10 · Aurora
                  </span>
                </div>
              </div>
              <button
                data-testid="topbar-drawer-close"
                onClick={closeDrawer}
                aria-label="Close menu"
                className="aurora-btn !w-[36px] !h-[36px] !p-0"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Drawer body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              {/* Current file */}
              <div>
                <div className="font-jb text-[9px] uppercase tracking-[0.18em] text-[var(--aurora-mute)] mb-2">Current File</div>
                <div className="aurora-card !rounded-2xl p-3 flex items-center gap-2.5">
                  <span className="w-[8px] h-[8px] rounded-full bg-[var(--aurora-c1)] flex-shrink-0" />
                  <span className="truncate font-sans text-[13px] text-[var(--aurora-ink)] font-medium">{fileName}</span>
                </div>
              </div>

              {/* Live sheet status */}
              {sheetConnected && (
                <div>
                  <div className="font-jb text-[9px] uppercase tracking-[0.18em] text-[var(--aurora-mute)] mb-2">Sheet Sync</div>
                  <div className="aurora-card !rounded-2xl p-3 flex items-center justify-between gap-2">
                    {sheetStatus === 'live' && (
                      <>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-[8px] h-[8px] rounded-full bg-[#10b981] aurora-pulse-dot flex-shrink-0" />
                          <span className="text-[12px] font-bold text-[#10b981]">Live</span>
                          <span className="text-[11px] text-[var(--aurora-mute)] truncate">· {secondsAgo ?? 0}s ago</span>
                        </div>
                        <button onClick={() => handleDrawerAction(pauseSheet)} className="px-3 h-[28px] rounded-full bg-[var(--aurora-c4)]/20 text-[var(--aurora-c4)] font-bold text-[10px]">Pause</button>
                      </>
                    )}
                    {sheetStatus === 'paused' && (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="w-[8px] h-[8px] rounded-full bg-[var(--aurora-mute)]" />
                          <span className="text-[12px] font-bold text-[var(--aurora-mute)]">Paused</span>
                        </div>
                        <button onClick={() => handleDrawerAction(resumeSheet)} className="px-3 h-[28px] rounded-full bg-[var(--aurora-c1)]/20 text-[var(--aurora-c1)] font-bold text-[10px]">Resume</button>
                      </>
                    )}
                    {sheetStatus === 'error' && (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="w-[8px] h-[8px] rounded-full bg-[var(--aurora-c3)]" />
                          <span className="text-[12px] font-bold text-[var(--aurora-c3)]">Failed</span>
                        </div>
                        <button onClick={() => handleDrawerAction(resumeSheet)} className="px-3 h-[28px] rounded-full bg-[var(--aurora-c3)]/20 text-[var(--aurora-c3)] font-bold text-[10px]">Retry</button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Stats */}
              <div>
                <div className="font-jb text-[9px] uppercase tracking-[0.18em] text-[var(--aurora-mute)] mb-2">Dataset</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="aurora-card !rounded-2xl p-3">
                    <div className="font-sora text-[20px] font-bold text-[var(--aurora-c1)] leading-none">{filteredData.length.toLocaleString()}</div>
                    <div className="font-jb text-[9px] uppercase tracking-[0.16em] text-[var(--aurora-mute)] mt-1.5">Filtered</div>
                  </div>
                  <div className="aurora-card !rounded-2xl p-3">
                    <div className="font-sora text-[20px] font-bold text-[var(--aurora-c6)] leading-none">{rawData.length.toLocaleString()}</div>
                    <div className="font-jb text-[9px] uppercase tracking-[0.16em] text-[var(--aurora-mute)] mt-1.5">Total</div>
                  </div>
                </div>
              </div>

              {/* Quick actions */}
              <div>
                <div className="font-jb text-[9px] uppercase tracking-[0.18em] text-[var(--aurora-mute)] mb-2">Tools</div>
                <div className="space-y-1.5">
                  {onOpenReport && (
                    <button
                      data-testid="drawer-report-btn"
                      onClick={() => handleDrawerAction(onOpenReport)}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-[var(--aurora-glass)] border border-[var(--aurora-line)] text-[var(--aurora-ink)] active:scale-[0.98] transition-transform"
                    >
                      <span className="text-aurora text-[18px] leading-none">✦</span>
                      <div className="flex-1 text-left">
                        <div className="font-sora text-[13px] font-semibold">AI Report</div>
                        <div className="font-jb text-[9px] uppercase tracking-[0.14em] text-[var(--aurora-mute)] mt-0.5">Intelligence brief</div>
                      </div>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--aurora-mute)]">
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                    </button>
                  )}

                  {onOpenFormula && (
                    <button
                      data-testid="drawer-formula-btn"
                      onClick={() => handleDrawerAction(onOpenFormula)}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-[var(--aurora-glass)] border border-[var(--aurora-line)] text-[var(--aurora-ink)] active:scale-[0.98] transition-transform"
                    >
                      <span className="font-fraunces italic font-semibold text-[20px] leading-none text-[var(--aurora-c2)]">ƒ</span>
                      <div className="flex-1 text-left">
                        <div className="font-sora text-[13px] font-semibold">Formula Builder</div>
                        <div className="font-jb text-[9px] uppercase tracking-[0.14em] text-[var(--aurora-mute)] mt-0.5">Custom columns</div>
                      </div>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--aurora-mute)]">
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                    </button>
                  )}

                  <button
                    data-testid="drawer-new-btn"
                    onClick={() => handleDrawerAction(resetApp)}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-[var(--aurora-glass)] border border-[var(--aurora-line)] text-[var(--aurora-ink)] active:scale-[0.98] transition-transform"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--aurora-c3)]">
                      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                      <path d="M3 3v5h5" />
                    </svg>
                    <div className="flex-1 text-left">
                      <div className="font-sora text-[13px] font-semibold">New File</div>
                      <div className="font-jb text-[9px] uppercase tracking-[0.14em] text-[var(--aurora-mute)] mt-0.5">Reset & upload</div>
                    </div>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--aurora-mute)]">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Export */}
              <div>
                <div className="font-jb text-[9px] uppercase tracking-[0.18em] text-[var(--aurora-mute)] mb-2">Export</div>
                <div className="space-y-1.5">
                  <button
                    data-testid="drawer-export-filtered-btn"
                    onClick={handleExportFiltered}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-[var(--aurora-glass)] border border-[var(--aurora-line)] text-[var(--aurora-ink)] active:scale-[0.98] transition-transform"
                  >
                    <span className="text-[var(--aurora-c1)] text-[18px] leading-none">▣</span>
                    <div className="flex-1 text-left">
                      <div className="font-sora text-[13px] font-semibold">Filtered Data</div>
                      <div className="font-jb text-[9px] uppercase tracking-[0.14em] text-[var(--aurora-mute)] mt-0.5">CSV · {filteredData.length.toLocaleString()} rows</div>
                    </div>
                  </button>
                  <button
                    data-testid="drawer-export-full-btn"
                    onClick={handleExportFull}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-[var(--aurora-glass)] border border-[var(--aurora-line)] text-[var(--aurora-ink)] active:scale-[0.98] transition-transform"
                  >
                    <span className="text-[var(--aurora-c6)] text-[18px] leading-none">▤</span>
                    <div className="flex-1 text-left">
                      <div className="font-sora text-[13px] font-semibold">Full Dataset</div>
                      <div className="font-jb text-[9px] uppercase tracking-[0.14em] text-[var(--aurora-mute)] mt-0.5">CSV · {rawData.length.toLocaleString()} rows</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Theme */}
              <div>
                <div className="font-jb text-[9px] uppercase tracking-[0.18em] text-[var(--aurora-mute)] mb-2">Appearance</div>
                <div className="aurora-card !rounded-2xl p-2 flex items-center justify-between">
                  <span className="font-sora text-[13px] font-medium text-[var(--aurora-ink)] pl-2">Theme</span>
                  <ThemeToggle />
                </div>
              </div>
            </div>

            {/* Drawer footer */}
            <div className="px-5 py-4 border-t border-[var(--aurora-line)] flex-shrink-0">
              <div className="font-jb text-[9px] uppercase tracking-[0.18em] text-[var(--aurora-mute)] text-center">
                DataViz Studio · v10 Aurora
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  )
}
