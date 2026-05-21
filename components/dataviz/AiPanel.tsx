'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useDataViz } from '@/lib/dataviz-store'
import { buildFullDataContext } from '@/lib/ai-utils'
import { loadDataset, runSql, type SqlResult } from '@/lib/duckdb-client'
import { generateSqlSpec, suggestQuestions, type AiSqlSpec } from '@/lib/ai-sql-generator'
import { AiSqlResult } from './AiSqlResult'
import { AiTextAnswer } from './AiTextAnswer'

interface AiPanelProps {
  isOpen: boolean
  onClose: () => void
  apiKey: string
  onApiKeyChange: (key: string) => void
}

type Mode = 'data' | 'text'

interface SqlTurn {
  kind: 'sql'
  question: string
  specs: AiSqlSpec[]
  results: SqlResult[]
  ts: number
}
interface TextTurn {
  kind: 'text'
  question: string
  answer: string
  followUpQuestions?: string[]
  entities?: string[]
  streaming?: boolean
  ts: number
}
type Turn = SqlTurn | TextTurn

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'answer'

// Web Speech API typing
interface SpeechWindow extends Window {
  webkitSpeechRecognition?: new () => SpeechRecognitionLike
  SpeechRecognition?: new () => SpeechRecognitionLike
}
interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start: () => void
  stop: () => void
}

export function AiPanel({ isOpen, onClose, apiKey, onApiKeyChange }: AiPanelProps) {
  const store = useDataViz()
  const [mode, setMode] = useState<Mode>('data')
  const [input, setInput] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [loading, setLoading] = useState(false)
  const [stage, setStage] = useState<string>('')
  const [error, setError] = useState('')
  const [keyVisible, setKeyVisible] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [editSqlValue, setEditSqlValue] = useState<string | null>(null)
  const [stillWorking, setStillWorking] = useState(false)
  const [lastQuestion, setLastQuestion] = useState('')
  const [copied, setCopied] = useState<number | null>(null)
  const [listening, setListening] = useState(false)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!loading) { setStillWorking(false); return }
    const t = setTimeout(() => setStillWorking(true), 3000)
    return () => clearTimeout(t)
  }, [loading])

  // auto-scroll chat
  useEffect(() => {
    if (!isOpen) return
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [turns, loading, isOpen])

  const suggestions = useMemo(() => {
    if (mode === 'text') {
      return [
        { icon: '✨', q: 'Give me a 5-bullet executive summary' },
        { icon: '🔍', q: 'What are the most important insights from this dataset?' },
        { icon: '🔗', q: 'Which columns have the strongest correlation?' },
        { icon: '⚠️', q: 'Highlight any anomalies or outliers' },
      ]
    }
    const s = suggestQuestions(store.columns)
    const fallback = [
      'top 10 rows sorted by first numeric column',
      'count of rows by category',
      'monthly trend of the main metric',
      'distribution of the largest numeric column',
    ]
    const list = (s.length ? s : fallback).slice(0, 4)
    const icons = ['📊', '📈', '🥇', '🎯']
    return list.map((q, i) => ({ icon: icons[i] || '💡', q }))
  }, [mode, store.columns])

  const filterSig = useMemo(() => {
    const parts: string[] = []
    const fs = store.filterState || {}
    for (const k of Object.keys(fs).sort()) {
      const v = fs[k]
      if (v !== undefined && v !== null && v !== '') parts.push(`${k}=${v}`)
    }
    if (store.crossFilter?.active && store.crossFilter.col) {
      parts.push(`xf:${store.crossFilter.col}=${store.crossFilter.val}`)
    }
    if (store.outlierExcluded) parts.push('outliers:excluded')
    return parts.join('|')
  }, [store.filterState, store.crossFilter, store.outlierExcluded])

  useEffect(() => {
    if (!isOpen || !store.filteredData.length) return
    void loadDataset(store.filteredData, store.columns.all, store.fileName, filterSig).catch(() => {})
  }, [isOpen, store.filteredData, store.columns.all, store.fileName, filterSig])

  if (!isOpen) return null

  const askData = async (question: string) => {
    setLoading(true); setError('')
    try {
      setStage('Loading data into DuckDB…')
      await loadDataset(store.filteredData, store.columns.all, store.fileName, filterSig)
      setStage('Asking Gemini for SQL…')
      const { charts: specs } = await generateSqlSpec(
        question, store.filteredData, store.columns, store.fileName, apiKey.trim() || undefined,
      )
      setStage('Running SQL locally…')
      const results = await Promise.all(specs.map((s) => runSql(s.sql)))
      setTurns((prev) => [...prev, { kind: 'sql', question, specs, results, ts: Date.now() }])
      setInput('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally { setStage(''); setLoading(false) }
  }

  const askText = async (rawQuestion: string, promptSuffix = '') => {
    setLoading(true); setError('')
    const question = rawQuestion + (promptSuffix ? ' ' + promptSuffix : '')
    const ts = Date.now()
    const turnIndex = turns.length
    setTurns((prev) => [...prev, { kind: 'text', question, answer: '', streaming: true, ts }])

    try {
      const context = buildFullDataContext(store.filteredData, store.columns, store.fileName, store.filterState)
      const historyTurns = turns.filter((t): t is TextTurn => t.kind === 'text').slice(-6)
      const historyBlock = historyTurns.length
        ? '\n\nCONVERSATION HISTORY (oldest first):\n' + historyTurns.map((t, i) => `Turn ${i + 1}\nQ: ${t.question}\nA: ${t.answer}`).join('\n\n')
        : ''
      const prompt = context + historyBlock + '\n\nCurrent question: ' + question +
        '\n\nAnswer using the dataset above. If the question is a follow-up, resolve any references first. Format the answer as GitHub-flavored Markdown per the system rules.'

      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, apiKey: apiKey.trim() || undefined, question, lastAssistant: historyTurns.length ? historyTurns[historyTurns.length - 1].answer : '' }),
      })

      if (!res.ok || !res.body) {
        let msg = `API error ${res.status}`
        try { const j = await res.json(); msg = j?.error || msg } catch { /* ignore */ }
        throw new Error(msg)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''
      let answerSoFar = ''

      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let idx
        while ((idx = buffer.indexOf('\n\n')) !== -1) {
          const rawEvent = buffer.slice(0, idx)
          buffer = buffer.slice(idx + 2)
          for (const line of rawEvent.split('\n')) {
            if (!line.startsWith('data:')) continue
            const data = line.slice(5).trim()
            if (!data) continue
            try {
              const ev = JSON.parse(data)
              if (ev.type === 'token' && typeof ev.text === 'string') {
                answerSoFar += ev.text
                setTurns((prev) => {
                  const next = prev.slice()
                  const t = next[turnIndex]
                  if (t && t.kind === 'text') next[turnIndex] = { ...t, answer: answerSoFar }
                  return next
                })
              } else if (ev.type === 'meta') {
                setTurns((prev) => {
                  const next = prev.slice()
                  const t = next[turnIndex]
                  if (t && t.kind === 'text') {
                    next[turnIndex] = {
                      ...t,
                      followUpQuestions: Array.isArray(ev.followUpQuestions) && ev.followUpQuestions.length ? ev.followUpQuestions : undefined,
                      entities: Array.isArray(ev.entities) && ev.entities.length ? ev.entities : undefined,
                    }
                  }
                  return next
                })
              } else if (ev.type === 'error') { setError(ev.error || 'Stream error') }
            } catch { /* ignore */ }
          }
        }
      }

      setTurns((prev) => {
        const next = prev.slice()
        const t = next[turnIndex]
        if (t && t.kind === 'text') {
          if (!t.answer) next.splice(turnIndex, 1)
          else next[turnIndex] = { ...t, streaming: false }
        }
        return next
      })
      setInput('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setTurns((prev) => {
        const next = prev.slice()
        const t = next[turnIndex]
        if (t && t.kind === 'text' && !t.answer) next.splice(turnIndex, 1)
        else if (t && t.kind === 'text') next[turnIndex] = { ...t, streaming: false }
        return next
      })
    } finally { setLoading(false) }
  }

  const ask = async (q: string) => {
    if (!q.trim() || loading) return
    if (!store.filteredData.length) { setError('Load a dataset first.'); return }
    setLastQuestion(q)
    if (mode === 'data') await askData(q); else await askText(q)
  }

  const runEditedSql = async () => {
    if (!editSqlValue || loading) return
    setLoading(true); setError('')
    try {
      setStage('Running edited SQL…')
      await loadDataset(store.filteredData, store.columns.all, store.fileName, filterSig)
      const result = await runSql(editSqlValue)
      const spec: AiSqlSpec = {
        sql: editSqlValue, chart: 'table', x: null, y: null,
        title: 'Edited query', explanation: 'Custom SQL executed by you.',
      }
      setTurns((prev) => [...prev, { kind: 'sql', question: '(edited SQL)', specs: [spec], results: [result], ts: Date.now() }])
      setEditSqlValue(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally { setStage(''); setLoading(false) }
  }

  const handleRegenerate = (turn: TextTurn) => {
    const original = turn.question.replace(/\s*\((?:answer in 3 bullets|answer in detail with sub-headings)\)\s*$/i, '').trim()
    void askText(original)
  }
  const handleShorter = (turn: TextTurn) => {
    const base = turn.question.replace(/\s*\((?:answer in 3 bullets|answer in detail with sub-headings)\)\s*$/i, '').trim()
    void askText(base, '(answer in 3 bullets)')
  }
  const handleLonger = (turn: TextTurn) => {
    const base = turn.question.replace(/\s*\((?:answer in 3 bullets|answer in detail with sub-headings)\)\s*$/i, '').trim()
    void askText(base, '(answer in detail with sub-headings)')
  }
  const handleVisualize = (turn: TextTurn) => { setMode('data'); void askData(turn.question) }
  const handleCopy = async (idx: number, turn: TextTurn) => {
    try {
      await navigator.clipboard.writeText(turn.answer)
      setCopied(idx); setTimeout(() => setCopied((v) => (v === idx ? null : v)), 1500)
    } catch { /* ignore */ }
  }
  const handleDownloadMd = (turn: TextTurn) => {
    const blob = new Blob([turn.answer], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `${slugify(turn.question)}.md`
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url)
  }

  const handleDeleteTurn = (idx: number) => {
    setTurns((prev) => prev.filter((_, i) => i !== idx))
  }
  const handleClearAll = () => {
    if (turns.length === 0) return
    if (typeof window !== 'undefined' && !window.confirm('Clear all messages?')) return
    setTurns([])
    setError('')
  }

  // Voice input via Web Speech API (free, no LLM call)
  const toggleListen = () => {
    if (typeof window === 'undefined') return
    const w = window as SpeechWindow
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!Rec) { setError('Voice input not supported in this browser. Try Chrome.'); return }
    if (listening) { recognitionRef.current?.stop(); return }
    try {
      const r = new Rec()
      r.lang = 'en-US'; r.interimResults = true; r.continuous = false
      r.onresult = (e) => {
        let txt = ''
        for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript
        setInput(txt)
      }
      r.onend = () => { setListening(false) }
      r.onerror = () => { setListening(false) }
      recognitionRef.current = r
      setListening(true); r.start()
    } catch { setListening(false) }
  }

  return (
    <>
      {/* Backdrop */}
      <div
        data-testid="ai-panel-backdrop"
        className="fixed inset-0 z-[700] bg-black/60 backdrop-blur-md"
        onClick={onClose}
      />

      {/* Drawer — bottom-sheet on mobile, side drawer on desktop */}
      <div
        data-testid="ai-panel"
        className="fixed z-[701] aurora-card-strong overflow-hidden flex flex-col aurora-rise
          inset-x-0 bottom-0 h-[92vh] rounded-t-[28px] p-0
          md:inset-y-4 md:right-4 md:left-auto md:bottom-auto md:h-auto md:w-[460px] md:max-h-[calc(100vh-32px)] md:rounded-3xl"
        style={{ boxShadow: '0 -20px 60px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.08)' }}
      >
        {/* Mobile drag handle */}
        <div className="md:hidden flex justify-center pt-2 pb-1 flex-shrink-0">
          <div className="w-12 h-1 rounded-full bg-[var(--aurora-line)]" />
        </div>

        {/* Header */}
        <div className="px-5 pt-3 pb-3 flex-shrink-0 border-b border-[var(--aurora-line)]">
          <div className="flex items-center gap-3 mb-3">
            <div
              className="relative w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0"
              style={{ background: 'var(--aurora-grad-ai)', boxShadow: '0 8px 22px rgba(168,85,247,0.42)' }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2 L13.6 8.4 L20 10 L13.6 11.6 L12 18 L10.4 11.6 L4 10 L10.4 8.4 Z" />
              </svg>
              <span
                className="absolute inset-0 rounded-2xl animate-ping opacity-25"
                style={{ background: 'var(--aurora-grad-ai)' }}
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-sora text-[17px] font-bold tracking-tight text-[var(--aurora-ink)] flex items-center gap-2">
                <span className="text-aurora-ai">Aurora</span>
                <span className="text-[var(--aurora-ink)]">AI</span>
                <span className="aurora-chip" style={{ height: 20, fontSize: 9, padding: '0 8px' }}>Agent</span>
              </div>
              <div className="text-[11px] text-[var(--aurora-mute)] mt-0.5 truncate">
                Browser-side · {store.filteredData.length.toLocaleString()} rows · Gemini
              </div>
            </div>
            <button
              data-testid="ai-panel-clear-all"
              onClick={handleClearAll}
              disabled={turns.length === 0 || loading}
              className="aurora-btn !h-9 !px-3 text-[11px] flex-shrink-0 disabled:opacity-40"
              aria-label="Clear all messages"
              title="Clear all messages"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
              </svg>
              <span className="hidden sm:inline">Clear</span>
            </button>
            <button
              data-testid="ai-panel-close"
              onClick={onClose}
              className="aurora-btn !w-9 !h-9 !p-0 flex-shrink-0"
              aria-label="Close"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Mode segmented */}
          <div className="aurora-card flex p-1 w-full" style={{ borderRadius: 14 }}>
            <button
              data-testid="ai-mode-data"
              onClick={() => setMode('data')}
              className="flex-1 py-2 text-[11.5px] font-sora font-semibold transition-all rounded-[10px] flex items-center justify-center gap-2"
              style={{
                background: mode === 'data' ? 'var(--aurora-grad-3)' : 'transparent',
                color: mode === 'data' ? '#fff' : 'var(--aurora-ink-2)',
                boxShadow: mode === 'data' ? '0 6px 18px rgba(99,102,241,0.32)' : 'none',
              }}
            >
              <span>📊</span> SQL · Chart
            </button>
            <button
              data-testid="ai-mode-text"
              onClick={() => setMode('text')}
              className="flex-1 py-2 text-[11.5px] font-sora font-semibold transition-all rounded-[10px] flex items-center justify-center gap-2"
              style={{
                background: mode === 'text' ? 'var(--aurora-grad-ai)' : 'transparent',
                color: mode === 'text' ? '#fff' : 'var(--aurora-ink-2)',
                boxShadow: mode === 'text' ? '0 6px 18px rgba(168,85,247,0.32)' : 'none',
              }}
            >
              <span>💬</span> Insights · Chat
            </button>
          </div>
        </div>

        {/* Scroll area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-4 min-h-[200px]">
          {turns.length === 0 && !loading && !error && (
            <div className="space-y-3">
              <div className="font-jb text-[10px] uppercase tracking-[0.18em] text-[var(--aurora-mute)] mb-2">
                ▸ Try asking
              </div>
              <div className="grid grid-cols-1 gap-2">
                {suggestions.map((s, i) => (
                  <button
                    key={s.q}
                    data-testid={`ai-quick-${s.q.slice(0, 12).replace(/\s+/g, '-').toLowerCase()}`}
                    onClick={() => ask(s.q)}
                    disabled={loading}
                    className="aurora-card text-left flex items-start gap-3 p-3.5 transition-all hover:translate-x-0.5"
                    style={{ animationDelay: `${i * 70}ms` }}
                  >
                    <span className="text-[18px] flex-shrink-0">{s.icon}</span>
                    <span className="text-[12.5px] text-[var(--aurora-ink-2)] leading-snug">
                      {s.q}
                    </span>
                  </button>
                ))}
              </div>
              <div className="aurora-card p-4 text-[11.5px] text-[var(--aurora-mute)] leading-relaxed">
                <span className="font-sora font-semibold text-[var(--aurora-ink-2)]">How it works · </span>
                {mode === 'data'
                  ? 'I write SQL, run it locally on your full dataset via DuckDB, then pick the right chart — instantly.'
                  : 'I read a profile of your dataset and stream natural-language insights with citations to columns and entities.'}
              </div>
            </div>
          )}

          {turns.map((t, i) => (
            <div key={i} className="space-y-2 aurora-rise group/turn relative">
              {/* User bubble */}
              <div className="flex justify-end items-start gap-1.5">
                <button
                  data-testid={`ai-turn-delete-${i}`}
                  onClick={() => handleDeleteTurn(i)}
                  disabled={loading}
                  aria-label="Delete this message"
                  title="Delete this message"
                  className="flex-shrink-0 w-7 h-7 rounded-full bg-[var(--aurora-glass)] border border-[var(--aurora-line)] text-[var(--aurora-mute)] hover:text-[var(--aurora-c3)] hover:border-[var(--aurora-c3)] flex items-center justify-center transition-colors opacity-60 hover:opacity-100"
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
                <div className="bubble-user font-sora text-[12.5px] leading-snug">
                  {t.question}
                </div>
              </div>

              {/* AI response */}
              {t.kind === 'sql' ? (
                <div className="bubble-ai bubble-ai-wide">
                  <AiSqlResult
                    specs={t.specs}
                    results={t.results}
                    question={t.question}
                    onEditSql={(sql) => setEditSqlValue(sql)}
                  />
                </div>
              ) : (
                <TextTurnView
                  turn={t}
                  idx={i}
                  copied={copied === i}
                  onRegenerate={() => handleRegenerate(t)}
                  onShorter={() => handleShorter(t)}
                  onLonger={() => handleLonger(t)}
                  onVisualize={() => handleVisualize(t)}
                  onCopy={() => handleCopy(i, t)}
                  onDownload={() => handleDownloadMd(t)}
                  onAskFollowup={(fq) => ask(fq)}
                  loading={loading}
                />
              )}
            </div>
          ))}

          {loading && mode === 'data' && (
            <div className="bubble-ai">
              <div className="flex items-center gap-2.5">
                <div className="ai-typing"><span /><span /><span /></div>
                <span className="font-jb text-[11px] text-[var(--aurora-mute)]">{stage || 'Thinking…'}</span>
              </div>
              {stillWorking && (
                <div className="font-jb text-[10px] text-[var(--aurora-mute)] italic mt-1.5">
                  · still working, complex queries can take a moment
                </div>
              )}
            </div>
          )}

          {error && !loading && (
            <div
              data-testid="ai-error"
              className="aurora-card p-3.5 text-[12px] space-y-2"
              style={{ borderColor: 'rgba(244,63,94,0.35)', background: 'rgba(244,63,94,0.06)' }}
            >
              <div className="flex items-start gap-2 text-[var(--aurora-c3)]">
                <span>⚠️</span>
                <span className="leading-snug">{error}</span>
              </div>
              {lastQuestion && (
                <button
                  data-testid="ai-retry-btn"
                  onClick={() => ask(lastQuestion)}
                  className="aurora-btn aurora-btn-primary !h-8 !px-3 text-[11px]"
                >
                  ↻ Retry
                </button>
              )}
            </div>
          )}

          {editSqlValue !== null && (
            <div
              className="aurora-card p-3.5 space-y-2"
              style={{ borderColor: 'rgba(99,102,241,0.45)' }}
            >
              <div className="font-jb text-[10px] text-[var(--aurora-mute)] uppercase tracking-[0.18em]">Edit SQL</div>
              <textarea
                data-testid="ai-sql-editor"
                value={editSqlValue}
                onChange={(e) => setEditSqlValue(e.target.value)}
                rows={5}
                className="w-full bg-[var(--aurora-bg-2)] border border-[var(--aurora-line)] rounded-xl p-2.5 font-jb text-[11px] text-[var(--aurora-ink)] outline-none focus:border-[var(--aurora-c1)]"
              />
              <div className="flex gap-2">
                <button
                  data-testid="ai-sql-run-edited"
                  onClick={runEditedSql}
                  disabled={loading}
                  className="aurora-btn aurora-btn-primary !h-8 !px-3 text-[11px]"
                >
                  ▶ Run
                </button>
                <button
                  data-testid="ai-sql-cancel-edit"
                  onClick={() => setEditSqlValue(null)}
                  className="aurora-btn !h-8 !px-3 text-[11px]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="px-5 pb-5 pt-3 border-t border-[var(--aurora-line)] flex-shrink-0 space-y-2">
          <div className="aurora-card flex items-center gap-2 p-1.5 pl-4 transition-all focus-within:border-[var(--aurora-c1)]">
            <input
              data-testid="ai-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && ask(input)}
              placeholder={mode === 'data' ? 'Ask a business question…' : 'Ask anything about your data…'}
              disabled={loading}
              className="flex-1 bg-transparent border-0 outline-0 font-sora text-[13px] text-[var(--aurora-ink)] placeholder:text-[var(--aurora-mute)] py-2 min-w-0"
            />
            <button
              onClick={toggleListen}
              aria-label="Voice input"
              className="aurora-btn !w-9 !h-9 !p-0 flex-shrink-0"
              style={listening ? { background: 'var(--aurora-c3)', color: '#fff', borderColor: 'transparent' } : undefined}
              data-testid="ai-voice-btn"
              title="Voice input"
            >
              {listening ? (
                <span className="w-2 h-2 rounded-full bg-white aurora-pulse-dot" />
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="3" width="6" height="12" rx="3" />
                  <path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" />
                </svg>
              )}
            </button>
            <button
              data-testid="ai-ask-btn"
              onClick={() => ask(input)}
              disabled={loading || !input.trim()}
              className="aurora-btn aurora-btn-ai !h-9 !px-4 text-[12px] flex-shrink-0"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M13 5l7 7-7 7" />
              </svg>
              <span className="hidden sm:inline">Ask</span>
            </button>
          </div>

          <button
            onClick={() => setShowKey((v) => !v)}
            className="font-jb text-[10px] text-[var(--aurora-mute)] hover:text-[var(--aurora-ink)] transition-colors uppercase tracking-[0.14em]"
          >
            {showKey ? '▾' : '▸'} Gemini key (optional)
          </button>
          {showKey && (
            <div className="flex items-center gap-2">
              <input
                data-testid="ai-api-key-input"
                type={keyVisible ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => onApiKeyChange(e.target.value)}
                placeholder="Paste key (server key used otherwise)"
                className="flex-1 aurora-card !rounded-full px-3 py-1.5 font-jb text-[10.5px] text-[var(--aurora-ink)] outline-0 min-w-0"
              />
              <button
                onClick={() => setKeyVisible((v) => !v)}
                className="font-jb text-[10px] text-[var(--aurora-mute)] hover:text-[var(--aurora-ink)] flex-shrink-0"
              >
                {keyVisible ? 'hide' : 'show'}
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

interface TextTurnViewProps {
  turn: TextTurn
  idx: number
  copied: boolean
  onRegenerate: () => void
  onShorter: () => void
  onLonger: () => void
  onVisualize: () => void
  onCopy: () => void
  onDownload: () => void
  onAskFollowup: (q: string) => void
  loading: boolean
}

function TextTurnView({
  turn, idx, copied,
  onRegenerate, onShorter, onLonger, onVisualize,
  onCopy, onDownload, onAskFollowup, loading,
}: TextTurnViewProps) {
  const isStreaming = !!turn.streaming
  const showSkeleton = isStreaming && !turn.answer

  return (
    <div className="space-y-2">
      <div className="bubble-ai">
        {turn.entities && turn.entities.length > 0 && (
          <div
            data-testid={`ai-text-entities-${idx}`}
            className="flex flex-wrap gap-1.5 mb-2.5"
          >
            {turn.entities.map((e, i) => (
              <span
                key={i}
                data-testid={`ai-text-entity-${idx}-${i}`}
                className="aurora-chip"
                style={{ background: 'rgba(168,85,247,0.10)', borderColor: 'rgba(168,85,247,0.30)', color: 'var(--aurora-c6)', fontSize: 9.5, height: 22 }}
              >
                {e}
              </span>
            ))}
          </div>
        )}

        {showSkeleton ? (
          <div data-testid={`ai-text-skeleton-${idx}`} className="space-y-2 py-1">
            <div className="font-jb text-[10px] uppercase tracking-[0.18em] text-[var(--aurora-mute)] mb-2 flex items-center gap-2">
              <span className="ai-typing"><span /><span /><span /></span> Streaming · Gemini
            </div>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-2 rounded-full"
                style={{
                  width: `${100 - i * 18}%`,
                  background: 'var(--aurora-grad-ai)',
                  opacity: 0.45,
                  animation: `aurora-pulse 1.4s ease-in-out ${i * 0.18}s infinite`,
                }}
              />
            ))}
          </div>
        ) : (
          <AiTextAnswer answer={turn.answer || ''} streaming={isStreaming} />
        )}
      </div>

      {!isStreaming && turn.answer && (
        <div
          data-testid={`ai-text-toolbar-${idx}`}
          className="flex flex-wrap gap-1.5 pt-1"
        >
          <ChipBtn data-testid="ai-text-regenerate" onClick={onRegenerate} disabled={loading} icon="↻" label="Regenerate" />
          <ChipBtn data-testid="ai-text-shorter" onClick={onShorter} disabled={loading} icon="📏" label="Shorter" />
          <ChipBtn data-testid="ai-text-longer" onClick={onLonger} disabled={loading} icon="📐" label="Longer" />
          <ChipBtn data-testid="ai-text-visualize" onClick={onVisualize} disabled={loading} icon="📊" label="Visualize" accent />
          <ChipBtn data-testid="ai-text-copy" onClick={onCopy} icon={copied ? '✓' : '📋'} label={copied ? 'Copied' : 'Copy'} />
          <ChipBtn data-testid="ai-text-md" onClick={onDownload} icon="⬇" label="MD" />
        </div>
      )}

      {!isStreaming && turn.followUpQuestions && turn.followUpQuestions.length > 0 && (
        <div data-testid="ai-panel-followups" className="space-y-1.5 pt-2">
          <div className="font-jb text-[9.5px] uppercase tracking-[0.18em] text-[var(--aurora-mute)]">
            ▸ Suggested follow-ups
          </div>
          <div className="flex flex-col gap-1.5">
            {turn.followUpQuestions.map((fq, fi) => (
              <button
                key={fi}
                data-testid={`ai-panel-followup-${fi}`}
                onClick={() => onAskFollowup(fq)}
                disabled={loading}
                className="aurora-card text-left p-2.5 px-3 text-[12px] text-[var(--aurora-ink-2)] hover:translate-x-0.5 transition-all flex items-start gap-2"
              >
                <span className="font-jb text-[10px] text-[var(--aurora-c1)] font-bold mt-0.5">{fi + 1}→</span>
                <span className="flex-1">{fq}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

interface ChipBtnProps {
  label: string
  icon: string
  onClick: () => void
  disabled?: boolean
  accent?: boolean
  'data-testid'?: string
}

function ChipBtn({ label, icon, onClick, disabled, accent, ...rest }: ChipBtnProps) {
  return (
    <button
      {...rest}
      onClick={onClick}
      disabled={disabled}
      className="aurora-chip transition-all hover:translate-y-[-1px]"
      style={accent ? { background: 'var(--aurora-grad-3)', color: '#fff', borderColor: 'transparent' } : undefined}
    >
      <span>{icon}</span>
      <span className="font-sora normal-case tracking-tight" style={{ fontSize: 11, fontWeight: 600 }}>{label}</span>
    </button>
  )
}