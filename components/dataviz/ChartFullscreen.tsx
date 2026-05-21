'use client'

import { ReactNode, useEffect, useRef, useState, useCallback } from 'react'

interface ChartFullscreenProps {
  isOpen: boolean
  onClose: () => void
  title: string
  subtitle: string
  tag: string
  accentColor: string
  children: ReactNode
}

const MIN_SCALE = 1
const MAX_SCALE = 4

export function ChartFullscreen({
  isOpen,
  onClose,
  title,
  subtitle,
  tag,
  accentColor,
  children,
}: ChartFullscreenProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [tx, setTx] = useState(0)
  const [ty, setTy] = useState(0)
  const [showHint, setShowHint] = useState(true)

  // Gesture state held in refs to avoid re-renders during the gesture
  const gesture = useRef({
    pinching: false,
    panning: false,
    initialDist: 0,
    initialScale: 1,
    initialTx: 0,
    initialTy: 0,
    startX: 0,
    startY: 0,
  })

  // Lock body scroll & hide hint after a moment
  useEffect(() => {
    if (!isOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    setShowHint(true)
    const t = setTimeout(() => setShowHint(false), 2200)
    // Reset zoom/pan whenever opened
    setScale(1)
    setTx(0)
    setTy(0)
    return () => {
      document.body.style.overflow = prev
      clearTimeout(t)
    }
  }, [isOpen])

  // ESC to close (desktop)
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  const distance = (a: Touch, b: Touch) =>
    Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)

  const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s))

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      gesture.current.pinching = true
      gesture.current.panning = false
      gesture.current.initialDist = distance(e.touches[0], e.touches[1])
      gesture.current.initialScale = scale
      gesture.current.initialTx = tx
      gesture.current.initialTy = ty
      setShowHint(false)
    } else if (e.touches.length === 1 && scale > 1) {
      gesture.current.panning = true
      gesture.current.pinching = false
      gesture.current.startX = e.touches[0].clientX
      gesture.current.startY = e.touches[0].clientY
      gesture.current.initialTx = tx
      gesture.current.initialTy = ty
    }
  }, [scale, tx, ty])

  const onTouchMove = useCallback((e: React.TouchEvent) => {
    if (gesture.current.pinching && e.touches.length === 2) {
      e.preventDefault()
      const d = distance(e.touches[0], e.touches[1])
      if (gesture.current.initialDist > 0) {
        const newScale = clampScale(
          (d / gesture.current.initialDist) * gesture.current.initialScale,
        )
        setScale(newScale)
        // When zooming back to 1, snap pan to 0
        if (newScale <= 1.02) {
          setTx(0)
          setTy(0)
        }
      }
    } else if (gesture.current.panning && e.touches.length === 1 && scale > 1) {
      e.preventDefault()
      const dx = e.touches[0].clientX - gesture.current.startX
      const dy = e.touches[0].clientY - gesture.current.startY
      setTx(gesture.current.initialTx + dx)
      setTy(gesture.current.initialTy + dy)
    }
  }, [scale])

  const onTouchEnd = useCallback((e: React.TouchEvent) => {
    if (e.touches.length === 0) {
      gesture.current.pinching = false
      gesture.current.panning = false
    } else if (e.touches.length === 1) {
      gesture.current.pinching = false
    }
  }, [])

  const onDoubleClick = useCallback(() => {
    if (scale > 1) {
      setScale(1)
      setTx(0)
      setTy(0)
    } else {
      setScale(2)
    }
  }, [scale])

  const resetZoom = () => {
    setScale(1)
    setTx(0)
    setTy(0)
  }

  const zoomIn = () => setScale(s => clampScale(s + 0.5))
  const zoomOut = () => {
    setScale(s => {
      const next = clampScale(s - 0.5)
      if (next <= 1) {
        setTx(0); setTy(0)
      }
      return next
    })
  }

  if (!isOpen) return null

  return (
    <div
      data-testid="chart-fullscreen"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} fullscreen`}
      className="fixed inset-0 z-[500] bg-[var(--aurora-bg-1)] flex flex-col aurora-fade-in"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      {/* Top bar */}
      <header className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-[var(--aurora-line)] bg-[var(--aurora-card-strong)] backdrop-blur-xl flex-shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span
            className="w-1.5 h-6 rounded-full flex-shrink-0"
            style={{ background: accentColor, boxShadow: `0 0 10px ${accentColor}` }}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="font-sora text-[14px] sm:text-[16px] font-bold text-[var(--aurora-ink)] truncate leading-tight">
                {title}
              </div>
              <span
                className="hidden sm:inline-flex font-jb text-[9.5px] uppercase tracking-[0.12em] font-bold px-2 py-[2px] rounded-full flex-shrink-0"
                style={{
                  background: `${accentColor}1a`,
                  color: accentColor,
                  border: `1px solid ${accentColor}55`,
                }}
              >
                {tag}
              </span>
            </div>
            <div className="font-jb text-[10px] uppercase tracking-[0.12em] text-[var(--aurora-mute)] mt-0.5 truncate">
              {subtitle}
            </div>
          </div>
        </div>
        <button
          data-testid="chart-fullscreen-close"
          onClick={onClose}
          aria-label="Close fullscreen"
          className="aurora-btn !w-[40px] !h-[40px] !p-0 flex-shrink-0"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </header>

      {/* Stage (zoom & pan area) */}
      <div
        ref={stageRef}
        data-testid="chart-fullscreen-stage"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onDoubleClick={onDoubleClick}
        className="relative flex-1 overflow-hidden flex items-center justify-center bg-[var(--aurora-bg-2)]"
        style={{ touchAction: scale > 1 ? 'none' : 'pan-y' }}
      >
        <div
          className="w-full h-full p-3 sm:p-6 flex items-center justify-center"
          style={{
            transform: `translate(${tx}px, ${ty}px) scale(${scale})`,
            transformOrigin: 'center center',
            transition: gesture.current.pinching || gesture.current.panning ? 'none' : 'transform .25s cubic-bezier(.2,.8,.2,1)',
            willChange: 'transform',
          }}
        >
          <div className="w-full h-full max-w-[1400px] max-h-full">
            {children}
          </div>
        </div>

        {/* Pinch hint */}
        {showHint && (
          <div
            data-testid="chart-fullscreen-hint"
            className="absolute top-4 left-1/2 -translate-x-1/2 aurora-card-strong !rounded-full px-4 py-2 flex items-center gap-2 pointer-events-none aurora-fade-in"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--aurora-c1)]">
              <circle cx="11" cy="11" r="7" />
              <path d="m21 21-4.3-4.3" />
              <path d="M11 8v6M8 11h6" />
            </svg>
            <span className="font-jb text-[10px] uppercase tracking-[0.14em] text-[var(--aurora-ink)]">
              Pinch to zoom · Double-tap to toggle
            </span>
          </div>
        )}

        {/* Zoom indicator */}
        {scale > 1.02 && (
          <div
            data-testid="chart-fullscreen-zoom-indicator"
            className="absolute top-4 right-4 aurora-card-strong !rounded-full px-3 py-1.5 pointer-events-none"
          >
            <span className="font-jb text-[10px] uppercase tracking-[0.14em] font-bold text-[var(--aurora-c1)]">
              {scale.toFixed(1)}×
            </span>
          </div>
        )}
      </div>

      {/* Bottom controls */}
      <footer className="flex items-center justify-center gap-2 px-4 py-3 border-t border-[var(--aurora-line)] bg-[var(--aurora-card-strong)] backdrop-blur-xl flex-shrink-0">
        <button
          data-testid="chart-fullscreen-zoom-out"
          onClick={zoomOut}
          aria-label="Zoom out"
          disabled={scale <= MIN_SCALE}
          className="aurora-btn !w-[42px] !h-[42px] !p-0 disabled:opacity-40"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
            <path d="M8 11h6" />
          </svg>
        </button>
        <button
          data-testid="chart-fullscreen-reset"
          onClick={resetZoom}
          className="aurora-btn !h-[42px] px-4"
        >
          <span className="font-jb text-[11px] uppercase tracking-[0.14em] font-bold">Reset</span>
        </button>
        <button
          data-testid="chart-fullscreen-zoom-in"
          onClick={zoomIn}
          aria-label="Zoom in"
          disabled={scale >= MAX_SCALE}
          className="aurora-btn !w-[42px] !h-[42px] !p-0 disabled:opacity-40"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
            <path d="M11 8v6M8 11h6" />
          </svg>
        </button>
      </footer>
    </div>
  )
}
