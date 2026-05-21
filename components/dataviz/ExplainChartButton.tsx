'use client'

import { useEffect, useRef, useState } from 'react'
import { setTipLang, getTipLang, type TipLang } from '@/lib/i18n-tooltip'

export interface ExplainChartData {
  title: string
  subtitle?: string
  chartType: string
  xLabel?: string
  yLabel?: string
  labels?: (string | number)[]
  values?: (number | null | undefined)[]
  series?: Array<{ name: string; values: (number | null | undefined)[] }>
  extra?: Record<string, unknown>
}

type Lang = 'english' | 'hindi' | 'hinglish'

type ErrorKind = 'rate_limit' | 'no_key' | 'invalid_key' | 'api_error' | 'server_error' | null

interface CacheEntry {
  english: string
  hindi: string
  hinglish: string
}

interface Props {
  data: ExplainChartData
}

const cache = new Map<string, CacheEntry>()

function keyOf(d: ExplainChartData): string {
  try {
    return JSON.stringify({
      t: d.title,
      c: d.chartType,
      l: d.labels?.slice(0, 30),
      v: d.values?.slice(0, 30),
      s: d.series?.map((s) => ({ n: s.name, v: s.values?.slice(0, 30) })),
    })
  } catch {
    return d.title + '|' + d.chartType
  }
}

const LABELS: Record<Lang, { tab: string; native: string }> = {
  english: { tab: 'EN', native: 'English' },
  hinglish: { tab: 'HG', native: 'Hinglish' },
  hindi: { tab: 'हिं', native: 'हिन्दी' },
}

function getStoredKey(): string {
  if (typeof localStorage === 'undefined') return ''
  return localStorage.getItem('GEMINI_API_KEY') || ''
}

function saveKey(k: string) {
  if (typeof localStorage === 'undefined') return
  if (k) localStorage.setItem('GEMINI_API_KEY', k)
  else localStorage.removeItem('GEMINI_API_KEY')
}

export function ExplainChartButton({ data }: Props) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorKind, setErrorKind] = useState<ErrorKind>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [content, setContent] = useState<CacheEntry | null>(null)
  const [lang, setLangState] = useState<Lang>(() => getTipLang() as Lang)
  const [keyInput, setKeyInput] = useState('')
  const [keyVisible, setKeyVisible] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const popoverRef = useRef<HTMLDivElement>(null)

  const setLang = (l: Lang) => {
    setLangState(l)
    setTipLang(l as TipLang)
  }

  // Detect mobile viewport
  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(max-width: 640px)')
    const update = () => setIsMobile(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  // Lock body scroll on mobile when open
  useEffect(() => {
    if (typeof document === 'undefined') return
    if (open && isMobile) {
      const prev = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => { document.body.style.overflow = prev }
    }
  }, [open, isMobile])

  useEffect(() => {
    function onChange(e: Event) {
      const detail = (e as CustomEvent).detail as Lang | undefined
      if (detail) setLangState(detail)
    }
    window.addEventListener('dv-tooltip-lang', onChange as EventListener)
    return () => window.removeEventListener('dv-tooltip-lang', onChange as EventListener)
  }, [])

  useEffect(() => {
    if (!open || isMobile) return
    function onDoc(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open, isMobile])

  async function fetchExplain(overrideKey?: string) {
    const k = keyOf(data)
    if (cache.has(k) && !overrideKey) {
      setContent(cache.get(k)!)
      setErrorKind(null)
      setErrorMsg(null)
      return
    }
    setLoading(true)
    setErrorKind(null)
    setErrorMsg(null)
    try {
      const userKey = overrideKey || getStoredKey() || undefined
      const res = await fetch('/api/explain-chart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chart: data, apiKey: userKey }),
      })
      const json = await res.json()
      if (!res.ok) {
        const kind = (json?.error as ErrorKind) || 'api_error'
        setErrorKind(kind)
        setErrorMsg(json?.message || json?.error || `Request failed (${res.status})`)
        return
      }
      const entry: CacheEntry = {
        english: json.english || '',
        hindi: json.hindi || '',
        hinglish: json.hinglish || '',
      }
      cache.set(k, entry)
      setContent(entry)
    } catch (e) {
      setErrorKind('server_error')
      setErrorMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  function handleSaveAndRetry() {
    const trimmed = keyInput.trim()
    if (!trimmed) return
    saveKey(trimmed)
    setKeyInput('')
    void fetchExplain(trimmed)
  }

  function toggleOpen() {
    const next = !open
    setOpen(next)
    if (next && !content && !loading) {
      void fetchExplain()
    }
  }

  const needsKeyInput = errorKind === 'rate_limit' || errorKind === 'no_key' || errorKind === 'invalid_key'
  const text = content ? content[lang] : ''

  // The rendered popover/sheet body
  const PanelBody = (
    <>
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="font-display text-[11px] uppercase tracking-[0.14em] font-extrabold text-[var(--foreground)] flex items-center gap-2">
          <span className="w-[6px] h-[14px] bg-[#002fa7] border border-[var(--foreground)]" />
          Chart Explanation
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="font-mono text-[11px] font-bold w-[28px] h-[28px] flex items-center justify-center border-2 border-[var(--foreground)] hover:bg-[#ff5c39] hover:text-white"
          aria-label="Close"
        >
          ×
        </button>
      </div>

      {/* Language tabs */}
      <div className="flex gap-1 mb-2">
        {(['english', 'hinglish', 'hindi'] as Lang[]).map((l) => {
          const active = lang === l
          return (
            <button
              key={l}
              type="button"
              data-testid={`explain-lang-${l}`}
              onClick={() => setLang(l)}
              className={`flex-1 font-mono text-[10px] uppercase tracking-[0.1em] font-bold px-2 py-2 sm:py-1 border-2 border-[var(--foreground)] transition-colors ${
                active
                  ? 'bg-[#002fa7] text-white'
                  : 'bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--foreground)] hover:text-[var(--surface)]'
              }`}
            >
              {LABELS[l].native}
            </button>
          )
        })}
      </div>

      {/* Body */}
      <div className="min-h-[140px] max-h-[60vh] sm:max-h-[340px] overflow-y-auto border-2 border-[var(--foreground)] p-3 bg-[var(--background,#fafaf7)]">
        {loading && (
          <div className="flex flex-col items-center justify-center py-6 gap-2 text-[12px] font-mono text-[var(--foreground-muted)] uppercase tracking-[0.1em]">
            <span className="inline-block w-4 h-4 border-2 border-[var(--foreground)] border-t-transparent rounded-full animate-spin" />
            Analysing chart…
          </div>
        )}

        {errorKind && !loading && (
          <div className="space-y-3">
            <div className={`flex gap-2 p-2 border-2 text-[11.5px] leading-[1.55] font-medium ${
              errorKind === 'rate_limit' || errorKind === 'no_key' || errorKind === 'invalid_key'
                ? 'border-[#f5c542] bg-[rgba(245,197,66,0.08)] text-[#b8880a]'
                : 'border-[#ff5c39] bg-[rgba(255,92,57,0.08)] text-[#ff5c39]'
            }`}>
              <span className="text-[16px] flex-shrink-0">
                {needsKeyInput ? '🔑' : '⚠'}
              </span>
              <span>{errorMsg}</span>
            </div>

            {needsKeyInput && (
              <div className="space-y-2">
                <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--foreground-muted)]">
                  Paste your free Gemini API key:
                </div>
                <div className="flex gap-1">
                  <div className="relative flex-1">
                    <input
                      type={keyVisible ? 'text' : 'password'}
                      value={keyInput}
                      onChange={(e) => setKeyInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') handleSaveAndRetry() }}
                      placeholder="AIzaSy…"
                      className="w-full font-mono text-[12px] px-2 py-2 sm:py-1.5 border-2 border-[var(--foreground)] bg-[var(--surface-2)] text-[var(--foreground)] outline-none focus:border-[#002fa7] pr-8"
                    />
                    <button
                      type="button"
                      onClick={() => setKeyVisible(v => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-[var(--foreground-dim)]"
                      title={keyVisible ? 'Hide' : 'Show'}
                    >
                      {keyVisible ? '🙈' : '👁'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveAndRetry}
                    disabled={!keyInput.trim()}
                    className="font-mono text-[10px] uppercase font-bold px-3 py-2 sm:py-1.5 border-2 border-[var(--foreground)] bg-[#002fa7] text-white hover:bg-[#0042d0] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    Save & Retry
                  </button>
                </div>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block font-mono text-[9px] text-[#002fa7] underline underline-offset-2 hover:opacity-70"
                >
                  → Get a free key at aistudio.google.com/apikey
                </a>
              </div>
            )}

            {!needsKeyInput && (
              <button
                type="button"
                onClick={() => void fetchExplain()}
                className="font-mono text-[10px] uppercase font-bold px-3 py-2 sm:py-1.5 border-2 border-[var(--foreground)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[#002fa7] hover:text-white"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {!loading && !errorKind && content && (
          <div
            className="text-[12.5px] leading-[1.65] whitespace-pre-wrap text-[var(--foreground)] font-medium"
            style={{
              fontFamily:
                lang === 'hindi'
                  ? '"Noto Sans Devanagari","Mangal",system-ui,sans-serif'
                  : 'inherit',
            }}
          >
            {text || (
              <span className="text-[var(--foreground-muted)] italic">
                No explanation available for this language.
              </span>
            )}
          </div>
        )}

        {!loading && !errorKind && !content && (
          <div className="text-[12px] text-[var(--foreground-muted)] italic">
            Click again to load the explanation.
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
        <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--foreground-muted)]">
          Powered by Gemini · 3 languages · cached per chart
        </div>
        {getStoredKey() && (
          <button
            type="button"
            onClick={() => { saveKey(''); void fetchExplain() }}
            className="font-mono text-[9px] text-[var(--foreground-dim)] underline underline-offset-2 hover:text-[#ff5c39]"
          >
            clear saved key
          </button>
        )}
      </div>
    </>
  )

  return (
    <div className="relative" ref={popoverRef}>
      <button
        type="button"
        data-testid={`explain-chart-${data.title}`}
        onClick={toggleOpen}
        title="Explain this chart in English / हिन्दी / Hinglish"
        className="font-mono text-[9px] uppercase tracking-[0.12em] font-bold px-[8px] py-[6px] sm:py-[4px] border-2 border-[var(--foreground)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[#002fa7] hover:text-white transition-colors flex items-center gap-1"
        style={{ boxShadow: '2px 2px 0 0 var(--foreground)' }}
      >
        <span aria-hidden>💡</span>
        <span>Explain</span>
      </button>

      {/* Desktop popover */}
      {open && !isMobile && (
        <div
          data-testid={`explain-popover-${data.title}`}
          className="absolute right-0 top-[calc(100%+8px)] z-[300] w-[400px] bg-[var(--surface)] border-2 border-[var(--foreground)] p-3 animate-kpi-in"
          style={{ boxShadow: '6px 6px 0 0 var(--foreground)' }}
        >
          {PanelBody}
        </div>
      )}

      {/* Mobile bottom sheet */}
      {open && isMobile && (
        <div
          data-testid={`explain-popover-${data.title}`}
          className="fixed inset-0 z-[400]"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/50 aurora-fade-in"
          />
          <div
            className="absolute left-0 right-0 bottom-0 bg-[var(--surface)] border-t-2 border-[var(--foreground)] p-3 pb-[calc(env(safe-area-inset-bottom,0px)+12px)] aurora-slide-in-up max-h-[88vh] overflow-y-auto"
            style={{ boxShadow: '0 -6px 0 0 var(--foreground)' }}
          >
            {/* drag handle */}
            <div className="w-10 h-1 rounded-full bg-[var(--foreground)]/30 mx-auto mb-2.5" />
            {PanelBody}
          </div>
        </div>
      )}
    </div>
  )
}
