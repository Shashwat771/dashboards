'use client'

import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { useDataViz } from '@/lib/dataviz-store'
import { buildFullDataContext } from '@/lib/ai-utils'
import { CHART_COLORS } from '@/lib/dataviz-types'
import { fmtNum, avgCol, sumCol, maxCol, minCol } from '@/lib/dataviz-utils'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

// ── Types ────────────────────────────────────────────────────────────────────

interface AiMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  ts: number
  followups?: string[]
  mode: AnalysisMode
  pinned?: boolean
}

interface AiSession {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messages: AiMessage[]
  fileName?: string
}

interface DataHealthMetric {
  label: string
  value: number
  max: number
  color: string
  icon: string
  desc: string
}

type AnalysisMode = 'analysis' | 'story' | 'predict' | 'compare'

const SESSIONS_KEY = 'AI_STUDIO_SESSIONS_V2'
const ACTIVE_SESSION_KEY = 'AI_STUDIO_ACTIVE_SESSION_V2'

const MODE_CONFIG: Record<AnalysisMode, { label: string; icon: string; color: string; placeholder: string; systemHint: string }> = {
  analysis: {
    label: 'Deep Analysis',
    icon: '🔬',
    color: '#6366f1',
    placeholder: 'Ask anything about your data… e.g. "What are the top performers?" or "Find anomalies"',
    systemHint: 'Perform rigorous statistical analysis. Use bullet points, tables, and specific numbers.',
  },
  story: {
    label: 'Data Story',
    icon: '📖',
    color: '#ec4899',
    placeholder: 'Generate a narrative… e.g. "Tell the story of this dataset" or "Write an executive briefing"',
    systemHint: 'Write a compelling narrative data story with clear sections: Context, Key Findings, Implications, Recommendations.',
  },
  predict: {
    label: 'Predictions',
    icon: '🔮',
    color: '#a855f7',
    placeholder: 'Request a forecast… e.g. "What trends will continue?" or "Predict next quarter"',
    systemHint: 'Provide forward-looking analysis and predictions based on observed patterns. Use conditional language appropriately.',
  },
  compare: {
    label: 'Comparisons',
    icon: '⚖️',
    color: '#06b6d4',
    placeholder: 'Compare groups… e.g. "Compare top vs bottom performers" or "Segment differences"',
    systemHint: 'Create clear side-by-side comparisons using markdown tables. Highlight the most significant differences.',
  },
}

const QUICK_PROMPTS: { mode: AnalysisMode; icon: string; label: string; prompt: string }[] = [
  { mode: 'analysis', icon: '📊', label: 'Executive Summary', prompt: 'Give me a 5-bullet executive summary of the most important findings' },
  { mode: 'analysis', icon: '⚠️', label: 'Find Anomalies', prompt: 'Identify any anomalies, outliers, or unusual patterns in this dataset' },
  { mode: 'story', icon: '📰', label: 'Data Narrative', prompt: 'Write a compelling data story that explains what this dataset reveals' },
  { mode: 'analysis', icon: '🏆', label: 'Top Performers', prompt: 'Who or what are the top 10 performers and what makes them stand out?' },
  { mode: 'predict', icon: '📈', label: 'Growth Trends', prompt: 'Analyze growth trends and predict what is likely to happen next based on patterns' },
  { mode: 'compare', icon: '⚖️', label: 'Segment Breakdown', prompt: 'Compare all major segments and highlight the most significant differences' },
  { mode: 'analysis', icon: '🔗', label: 'Correlations', prompt: 'Find the strongest correlations and explain what drives them' },
  { mode: 'analysis', icon: '💡', label: 'Action Items', prompt: 'Based on this data, give me 5 concrete, actionable recommendations' },
]

// ── Utility helpers ──────────────────────────────────────────────────────────

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

function loadSessions(): AiSession[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(SESSIONS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch { return [] }
}

function saveSessions(sessions: AiSession[]) {
  if (typeof window === 'undefined') return
  try { window.localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions)) } catch { /* ignore */ }
}

function genTitle(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ')
  return clean.length > 48 ? clean.slice(0, 48) + '…' : clean || 'New conversation'
}

// ── Subcomponents ─────────────────────────────────────────────────────────────

function ModeButton({ mode, active, onClick }: { mode: AnalysisMode; active: boolean; onClick: () => void }) {
  const cfg = MODE_CONFIG[mode]
  return (
    <button
      data-testid={`ai-studio-mode-${mode}`}
      onClick={onClick}
      className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all duration-200 border"
      style={{
        background: active ? cfg.color : 'transparent',
        borderColor: active ? cfg.color : 'var(--aurora-line)',
        color: active ? '#fff' : 'var(--aurora-mute)',
        boxShadow: active ? `0 0 16px ${cfg.color}40` : 'none',
      }}
    >
      <span>{cfg.icon}</span>
      <span className="hidden sm:inline">{cfg.label}</span>
    </button>
  )
}

function DataHealthCard({ metrics }: { metrics: DataHealthMetric[] }) {
  return (
    <div className="aurora-card rounded-2xl p-5">
      <div className="flex items-center gap-2 mb-4">
        <span className="text-lg">🏥</span>
        <span className="font-display font-bold text-sm uppercase tracking-widest text-[var(--aurora-ink)]">Data Health</span>
      </div>
      <div className="space-y-3">
        {metrics.map((m) => (
          <div key={m.label}>
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5">
                <span className="text-base">{m.icon}</span>
                <span className="text-xs font-semibold text-[var(--aurora-ink)]">{m.label}</span>
              </div>
              <span className="text-xs font-bold" style={{ color: m.color }}>
                {m.value.toFixed(0)}{m.max === 100 ? '%' : ''}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--aurora-line)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${Math.min(100, (m.value / m.max) * 100)}%`,
                  background: m.color,
                  boxShadow: `0 0 6px ${m.color}80`,
                }}
              />
            </div>
            <p className="text-[10px] text-[var(--aurora-mute)] mt-0.5">{m.desc}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function QuickInsightChip({ icon, label, value, color }: { icon: string; label: string; value: string; color: string }) {
  return (
    <div
      className="flex flex-col gap-1 px-4 py-3 rounded-xl border flex-1 min-w-[120px]"
      style={{ background: `${color}12`, borderColor: `${color}30` }}
    >
      <div className="flex items-center gap-1.5">
        <span className="text-base">{icon}</span>
        <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color }}>{label}</span>
      </div>
      <span className="font-display font-black text-lg text-[var(--aurora-ink)] leading-none">{value}</span>
    </div>
  )
}

interface MessageBubbleProps {
  msg: AiMessage
  isStreaming?: boolean
  onCopy: (msg: AiMessage) => void
  onPin: (id: string) => void
  onRegenerate: (id: string) => void
  onDelete: (id: string) => void
}

function MessageBubble({ msg, isStreaming, onCopy, onPin, onRegenerate, onDelete }: MessageBubbleProps) {
  const cfg = MODE_CONFIG[msg.mode]
  const isUser = msg.role === 'user'
  return (
    <div className={`group flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`} data-testid={`ai-msg-${msg.id}`}>
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-bold border"
        style={
          isUser
            ? { background: 'var(--aurora-card-strong)', borderColor: 'var(--aurora-line)', color: 'var(--aurora-ink)' }
            : { background: cfg.color, borderColor: cfg.color, color: '#fff', boxShadow: `0 0 10px ${cfg.color}60` }
        }
      >
        {isUser ? '👤' : cfg.icon}
      </div>

      <div className={`max-w-[85%] ${isUser ? 'items-end' : 'items-start'} flex flex-col gap-2`}>
        <div
          className="rounded-2xl px-4 py-3 text-sm leading-relaxed relative"
          style={
            isUser
              ? {
                  background: 'var(--aurora-card-strong)',
                  border: '1px solid var(--aurora-line)',
                  color: 'var(--aurora-ink)',
                  borderBottomRightRadius: '4px',
                }
              : {
                  background: `${cfg.color}15`,
                  border: `1px solid ${msg.pinned ? cfg.color : cfg.color + '30'}`,
                  color: 'var(--aurora-ink)',
                  borderBottomLeftRadius: '4px',
                  boxShadow: msg.pinned ? `0 0 0 1px ${cfg.color}50` : undefined,
                }
          }
        >
          {isUser ? (
            <p className="whitespace-pre-wrap">{msg.content}</p>
          ) : (
            <div className="prose prose-sm max-w-none dark:prose-invert prose-headings:text-[var(--aurora-ink)] prose-p:text-[var(--aurora-ink)] prose-strong:text-[var(--aurora-ink)] prose-code:text-[var(--aurora-ink)] prose-li:text-[var(--aurora-ink)] prose-td:text-[var(--aurora-ink)] prose-th:text-[var(--aurora-ink)]">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content || (isStreaming ? '' : '_(empty response)_')}</ReactMarkdown>
              {isStreaming && (
                <span
                  className="inline-block w-1.5 h-4 align-middle ml-0.5"
                  style={{ background: cfg.color, animation: 'aurora-blink 1s step-end infinite' }}
                />
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 px-1 flex-wrap">
          <span className="text-[10px] text-[var(--aurora-mute)]">
            {new Date(msg.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          {msg.pinned && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md" style={{ background: `${cfg.color}20`, color: cfg.color }}>📌 Pinned</span>
          )}

          {/* Per-message actions */}
          {!isStreaming && (
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              <button
                onClick={() => onCopy(msg)}
                title="Copy message"
                data-testid={`msg-copy-${msg.id}`}
                className="text-[10px] px-1.5 py-0.5 rounded-md border hover:opacity-80"
                style={{ borderColor: 'var(--aurora-line)', color: 'var(--aurora-mute)' }}
              >📋 Copy</button>
              {!isUser && (
                <>
                  <button
                    onClick={() => onPin(msg.id)}
                    title={msg.pinned ? 'Unpin' : 'Pin'}
                    data-testid={`msg-pin-${msg.id}`}
                    className="text-[10px] px-1.5 py-0.5 rounded-md border hover:opacity-80"
                    style={{ borderColor: 'var(--aurora-line)', color: msg.pinned ? cfg.color : 'var(--aurora-mute)' }}
                  >📌 {msg.pinned ? 'Unpin' : 'Pin'}</button>
                  <button
                    onClick={() => onRegenerate(msg.id)}
                    title="Regenerate"
                    data-testid={`msg-regen-${msg.id}`}
                    className="text-[10px] px-1.5 py-0.5 rounded-md border hover:opacity-80"
                    style={{ borderColor: 'var(--aurora-line)', color: 'var(--aurora-mute)' }}
                  >🔄 Regen</button>
                </>
              )}
              <button
                onClick={() => onDelete(msg.id)}
                title="Delete"
                data-testid={`msg-del-${msg.id}`}
                className="text-[10px] px-1.5 py-0.5 rounded-md border hover:opacity-80"
                style={{ borderColor: 'var(--aurora-line)', color: 'var(--aurora-mute)' }}
              >✕</button>
            </div>
          )}
        </div>

        {!isUser && msg.followups && msg.followups.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-1">
            {msg.followups.map((fq, i) => (
              <span
                key={i}
                className="text-[11px] px-2 py-1 rounded-lg cursor-pointer transition-all hover:opacity-80 border"
                style={{ borderColor: `${cfg.color}40`, background: `${cfg.color}10`, color: cfg.color }}
                onClick={() => {
                  const ev = new CustomEvent('ai-studio-followup', { detail: fq })
                  window.dispatchEvent(ev)
                }}
              >
                {fq}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export function AiStudioDashboard() {
  const store = useDataViz()
  const { getWorkingData, columns, fileName } = store
  const data = getWorkingData()

  const [mode, setMode] = useState<AnalysisMode>('analysis')
  const [input, setInput] = useState('')
  const [sessions, setSessions] = useState<AiSession[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [streamingMsgId, setStreamingMsgId] = useState<string>('')
  const [apiKey, setApiKey] = useState('')
  const [showKeyInput, setShowKeyInput] = useState(false)
  const [error, setError] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const [showPinned, setShowPinned] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [toast, setToast] = useState('')
  const [listening, setListening] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null)
  const [autoScroll, setAutoScroll] = useState(true)

  // ── Active session derived state ─────────────────────────────────────────
  const activeSession = useMemo(
    () => sessions.find(s => s.id === activeSessionId) || null,
    [sessions, activeSessionId],
  )
  const messages = activeSession?.messages || []

  // ── Filtered messages by search ──────────────────────────────────────────
  const visibleMessages = useMemo(() => {
    if (!searchQuery.trim()) return messages
    const q = searchQuery.toLowerCase()
    return messages.filter(m => m.content.toLowerCase().includes(q))
  }, [messages, searchQuery])

  const pinnedMessages = useMemo(
    () => messages.filter(m => m.pinned && m.role === 'assistant'),
    [messages],
  )

  // ── Persist sessions ─────────────────────────────────────────────────────
  useEffect(() => {
    const initial = loadSessions()
    setSessions(initial)
    const lastActive = typeof window !== 'undefined' ? window.localStorage.getItem(ACTIVE_SESSION_KEY) : null
    if (lastActive && initial.find(s => s.id === lastActive)) {
      setActiveSessionId(lastActive)
    } else if (initial.length > 0) {
      setActiveSessionId(initial[0].id)
    } else {
      // Create first session
      const fresh: AiSession = { id: uid(), title: 'New conversation', createdAt: Date.now(), updatedAt: Date.now(), messages: [], fileName }
      setSessions([fresh])
      setActiveSessionId(fresh.id)
    }
    // API key
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('GEMINI_API_KEY') || '' : ''
    if (saved) setApiKey(saved)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { saveSessions(sessions) }, [sessions])
  useEffect(() => {
    if (activeSessionId && typeof window !== 'undefined') {
      window.localStorage.setItem(ACTIVE_SESSION_KEY, activeSessionId)
    }
  }, [activeSessionId])

  // ── Auto-scroll ──────────────────────────────────────────────────────────
  useEffect(() => {
    const el = scrollRef.current
    if (!el || !autoScroll) return
    el.scrollTop = el.scrollHeight
  }, [visibleMessages, loading, autoScroll])

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    setAutoScroll(nearBottom)
  }, [])

  // ── Keyboard shortcuts ───────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        const search = document.querySelector<HTMLInputElement>('[data-testid="ai-studio-search"]')
        search?.focus()
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '/') {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ── Session helpers ──────────────────────────────────────────────────────
  const updateActiveSession = useCallback((updater: (s: AiSession) => AiSession) => {
    setSessions(prev => prev.map(s => s.id === activeSessionId ? updater({ ...s, updatedAt: Date.now() }) : s))
  }, [activeSessionId])

  const newSession = useCallback(() => {
    const fresh: AiSession = { id: uid(), title: 'New conversation', createdAt: Date.now(), updatedAt: Date.now(), messages: [], fileName }
    setSessions(prev => [fresh, ...prev])
    setActiveSessionId(fresh.id)
    setShowHistory(false)
    setSearchQuery('')
  }, [fileName])

  const deleteSession = useCallback((id: string) => {
    setSessions(prev => {
      const next = prev.filter(s => s.id !== id)
      if (id === activeSessionId) {
        setActiveSessionId(next[0]?.id || '')
        if (next.length === 0) {
          // create one
          const fresh: AiSession = { id: uid(), title: 'New conversation', createdAt: Date.now(), updatedAt: Date.now(), messages: [], fileName }
          setActiveSessionId(fresh.id)
          return [fresh]
        }
      }
      return next
    })
  }, [activeSessionId, fileName])

  const renameSession = useCallback((id: string, title: string) => {
    setSessions(prev => prev.map(s => s.id === id ? { ...s, title: title.trim() || 'Untitled' } : s))
  }, [])

  const clearChat = useCallback(() => {
    if (!activeSession) return
    updateActiveSession(s => ({ ...s, messages: [] }))
    setError('')
  }, [activeSession, updateActiveSession])

  // ── Toast helper ─────────────────────────────────────────────────────────
  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(''), 1800)
  }, [])

  // ── Per-message actions ──────────────────────────────────────────────────
  const onCopyMsg = useCallback(async (msg: AiMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content)
      showToast('Copied to clipboard')
    } catch { showToast('Copy failed') }
  }, [showToast])

  const onPinMsg = useCallback((id: string) => {
    updateActiveSession(s => ({ ...s, messages: s.messages.map(m => m.id === id ? { ...m, pinned: !m.pinned } : m) }))
  }, [updateActiveSession])

  const onDeleteMsg = useCallback((id: string) => {
    updateActiveSession(s => ({ ...s, messages: s.messages.filter(m => m.id !== id) }))
  }, [updateActiveSession])

  // forward decl for regenerate, defined after sendMessage
  const onRegenRef = useRef<(id: string) => void>(() => {})

  // ── Stop generation ──────────────────────────────────────────────────────
  const stopGeneration = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
    setLoading(false)
    setStreamingMsgId('')
  }, [])

  // ── Data health metrics ──────────────────────────────────────────────────
  const healthMetrics = useMemo<DataHealthMetric[]>(() => {
    if (!data.length || !columns.all.length) return []
    const completeness = columns.all.reduce((s, c) => {
      const nonNull = data.filter(r => r[c] != null && r[c] !== '').length
      return s + nonNull / data.length
    }, 0) / columns.all.length * 100

    const numericRatio = (columns.num.length / Math.max(columns.all.length, 1)) * 100
    const categoryRatio = (columns.cat.length / Math.max(columns.all.length, 1)) * 100
    const hasDate = columns.dt.length > 0
    const variety = Math.min(100, (columns.all.length / 5) * 100)

    return [
      { label: 'Completeness', value: completeness, max: 100, color: '#10b981', icon: '✅', desc: `${completeness.toFixed(1)}% non-null values across all columns` },
      { label: 'Numeric Columns', value: numericRatio, max: 100, color: '#6366f1', icon: '🔢', desc: `${columns.num.length} of ${columns.all.length} columns are numeric` },
      { label: 'Category Coverage', value: categoryRatio, max: 100, color: '#ec4899', icon: '🏷️', desc: `${columns.cat.length} categorical columns for segmentation` },
      { label: 'Dataset Size', value: Math.min(100, (data.length / 500) * 100), max: 100, color: '#f59e0b', icon: '📦', desc: `${data.length.toLocaleString()} rows loaded` },
      { label: 'Column Variety', value: variety, max: 100, color: '#06b6d4', icon: '🎨', desc: `${columns.all.length} total columns` },
      { label: 'Time Series Ready', value: hasDate ? 100 : 0, max: 100, color: '#a855f7', icon: '📅', desc: hasDate ? `${columns.dt.length} date column(s) detected` : 'No date columns detected' },
    ]
  }, [data, columns])

  // ── Quick KPI snapshot ───────────────────────────────────────────────────
  const kpiSnapshot = useMemo(() => {
    if (!data.length) return []
    const snap: { icon: string; label: string; value: string; color: string }[] = []
    if (columns.num.length > 0) {
      const col = columns.num[0]
      snap.push({ icon: '📊', label: 'Avg ' + col, value: fmtNum(avgCol(data, col)), color: '#6366f1' })
      snap.push({ icon: '🏆', label: 'Max ' + col, value: fmtNum(maxCol(data, col)), color: '#10b981' })
    }
    if (columns.num.length > 1) {
      const col = columns.num[1]
      snap.push({ icon: '💰', label: 'Sum ' + col, value: fmtNum(sumCol(data, col)), color: '#f59e0b' })
    }
    snap.push({ icon: '📋', label: 'Records', value: data.length.toLocaleString(), color: '#ec4899' })
    return snap.slice(0, 4)
  }, [data, columns])

  // ── Smart suggestions based on actual columns ────────────────────────────
  const smartSuggestions = useMemo<string[]>(() => {
    const out: string[] = []
    const numCol = columns.num[0]
    const catCol = columns.cat[0]
    const dtCol = columns.dt[0]
    if (catCol && numCol) out.push(`Which ${catCol} has the highest total ${numCol}?`)
    if (numCol) out.push(`What is the distribution of ${numCol} and any outliers?`)
    if (dtCol && numCol) out.push(`Show ${numCol} trend over ${dtCol} and explain it`)
    if (catCol) out.push(`Compare top 3 vs bottom 3 ${catCol} groups`)
    if (columns.num.length >= 2) out.push(`Find the strongest correlation between ${columns.num[0]} and ${columns.num[1]}`)
    return out.slice(0, 4)
  }, [columns])

  // ── Send message ─────────────────────────────────────────────────────────
  const sendMessage = useCallback(async (overrideText?: string, opts?: { regenOfId?: string; promptMode?: AnalysisMode }) => {
    const text = (overrideText ?? input).trim()
    if (!text || loading) return
    if (!activeSession) return

    setInput('')
    setError('')
    setLoading(true)

    const currentMode: AnalysisMode = opts?.promptMode ?? mode
    const userMsg: AiMessage = { id: uid() + '-u', role: 'user', content: text, ts: Date.now(), mode: currentMode }
    const aiMsgId = uid() + '-a'
    setStreamingMsgId(aiMsgId)

    // If regenerating, drop messages after the target user message and re-run
    let baseMessages: AiMessage[] = activeSession.messages
    if (opts?.regenOfId) {
      const idx = baseMessages.findIndex(m => m.id === opts.regenOfId)
      if (idx >= 0) baseMessages = baseMessages.slice(0, idx) // remove the assistant msg & after
      // Don't add another user message; reuse last user message as the prompt
      updateActiveSession(s => ({
        ...s,
        messages: [...baseMessages, { id: aiMsgId, role: 'assistant' as const, content: '', ts: Date.now(), mode: currentMode }],
      }))
    } else {
      updateActiveSession(s => {
        const isFirst = s.messages.length === 0
        return {
          ...s,
          title: isFirst ? genTitle(text) : s.title,
          fileName: s.fileName || fileName,
          messages: [...s.messages, userMsg, { id: aiMsgId, role: 'assistant' as const, content: '', ts: Date.now(), mode: currentMode }],
        }
      })
    }

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const ctx = buildFullDataContext(store.filteredData, store.columns, store.fileName, store.filterState)
      const modeHint = MODE_CONFIG[currentMode].systemHint

      const historyBlock = baseMessages.slice(-4).map((m, i) =>
        `Turn ${i + 1}\n${m.role === 'user' ? 'Q' : 'A'}: ${m.content}`
      ).join('\n\n')

      const prompt = ctx
        + (historyBlock ? `\n\nCONVERSATION HISTORY:\n${historyBlock}` : '')
        + `\n\nAI STUDIO MODE: ${currentMode.toUpperCase()}\nInstruction: ${modeHint}`
        + `\n\nCurrent question: ${text}`
        + `\n\nAnswer in GitHub-flavored Markdown. After your answer, append:\nFOLLOWUP_1: <short follow-up question>\nFOLLOWUP_2: <short follow-up question>\nFOLLOWUP_3: <short follow-up question>`

      const res = await fetch('/api/ai-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, apiKey: apiKey.trim(), question: text }),
        signal: controller.signal,
      })

      if (!res.ok || !res.body) {
        let msg = `API error ${res.status}`
        try { const j = await res.json(); msg = j?.error || msg } catch { /* ignore */ }
        throw new Error(msg)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''
      let streamed = ''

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
            const payload = line.slice(5).trim()
            if (!payload) continue
            try {
              const ev = JSON.parse(payload)
              if (ev.type === 'token' && typeof ev.text === 'string') {
                streamed += ev.text
                updateActiveSession(s => ({
                  ...s,
                  messages: s.messages.map(m => m.id === aiMsgId ? { ...m, content: streamed } : m),
                }))
              }
            } catch { /* skip non-JSON lines */ }
          }
        }
      }

      const followupRe = /FOLLOWUP_\d+:\s*(.+)/g
      const followups: string[] = []
      let fm: RegExpExecArray | null
      while ((fm = followupRe.exec(streamed)) !== null) followups.push(fm[1].trim())
      const clean = streamed.replace(/FOLLOWUP_\d+:\s*.+\n?/g, '').trim()

      updateActiveSession(s => ({
        ...s,
        messages: s.messages.map(m =>
          m.id === aiMsgId ? { ...m, content: clean || streamed, followups } : m
        ),
      }))
    } catch (e: unknown) {
      const isAbort = e instanceof Error && e.name === 'AbortError'
      if (!isAbort) {
        const errMsg = e instanceof Error ? e.message : 'Unknown error'
        setError(`Failed to reach AI: ${errMsg}`)
      }
      // Remove placeholder if empty
      updateActiveSession(s => ({
        ...s,
        messages: s.messages.filter(m => !(m.id === aiMsgId && !m.content)),
      }))
    } finally {
      setLoading(false)
      setStreamingMsgId('')
      abortRef.current = null
    }
  }, [input, loading, apiKey, mode, activeSession, store, updateActiveSession, fileName])

  // Wire regen via ref so MessageBubble can call it without circular deps
  useEffect(() => {
    onRegenRef.current = (id: string) => {
      if (!activeSession) return
      // find assistant msg and the user question that preceded it
      const idx = activeSession.messages.findIndex(m => m.id === id)
      if (idx <= 0) return
      const prior = activeSession.messages.slice(0, idx).reverse().find(m => m.role === 'user')
      if (!prior) return
      sendMessage(prior.content, { regenOfId: id, promptMode: prior.mode })
    }
  }, [activeSession, sendMessage])

  // ── Followup listener ────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e: Event) => {
      const fq = (e as CustomEvent).detail as string
      setInput(fq)
      window.setTimeout(() => sendMessage(fq), 50)
    }
    window.addEventListener('ai-studio-followup', handler)
    return () => window.removeEventListener('ai-studio-followup', handler)
  }, [sendMessage])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  // ── Voice input (Web Speech API) ─────────────────────────────────────────
  const toggleVoice = useCallback(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SR = (typeof window !== 'undefined') ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null
    if (!SR) {
      showToast('Voice input not supported in this browser')
      return
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop()
      return
    }
    const rec = new SR()
    rec.continuous = false
    rec.interimResults = true
    rec.lang = 'en-US'
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (e: any) => {
      let text = ''
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript
      setInput(text)
    }
    rec.onerror = () => { setListening(false); showToast('Voice error') }
    rec.onend = () => { setListening(false); recognitionRef.current = null }
    rec.start()
    recognitionRef.current = rec
    setListening(true)
  }, [listening, showToast])

  // ── Export conversation ──────────────────────────────────────────────────
  const exportConversation = useCallback((format: 'md' | 'json') => {
    if (!activeSession) return
    let content = ''
    let mime = 'text/plain'
    let ext = 'txt'
    if (format === 'json') {
      content = JSON.stringify(activeSession, null, 2)
      mime = 'application/json'; ext = 'json'
    } else {
      const lines: string[] = [`# ${activeSession.title}`, `_Exported ${new Date().toLocaleString()}_`, '']
      activeSession.messages.forEach(m => {
        lines.push(`## ${m.role === 'user' ? '👤 You' : MODE_CONFIG[m.mode].icon + ' AI Studio (' + MODE_CONFIG[m.mode].label + ')'}`)
        lines.push('')
        lines.push(m.content)
        lines.push('')
      })
      content = lines.join('\n')
      mime = 'text/markdown'; ext = 'md'
    }
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${activeSession.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase() || 'ai-studio'}.${ext}`
    a.click()
    URL.revokeObjectURL(url)
    showToast(`Exported as .${ext}`)
  }, [activeSession, showToast])

  const noData = !data.length

  // ── Stats for header ─────────────────────────────────────────────────────
  const sessionStats = useMemo(() => {
    const msgCount = messages.length
    const aiMsgs = messages.filter(m => m.role === 'assistant')
    const wordCount = aiMsgs.reduce((s, m) => s + m.content.split(/\s+/).filter(Boolean).length, 0)
    return { msgCount, wordCount, pinned: pinnedMessages.length }
  }, [messages, pinnedMessages])

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 relative">
      <style jsx global>{`
        @keyframes aurora-blink { 50% { opacity: 0; } }
      `}</style>

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl" style={{ background: 'linear-gradient(135deg, #6366f1, #a855f7)', boxShadow: '0 0 20px #6366f160' }}>
            🤖
          </div>
          <div>
            <h1 className="font-display font-black text-xl text-[var(--aurora-ink)] leading-none">AI Studio</h1>
            <p className="text-xs text-[var(--aurora-mute)] mt-0.5">
              {activeSession ? activeSession.title : 'Intelligent data analysis powered by Gemini AI'}
              {sessionStats.msgCount > 0 && (
                <span className="ml-2">· {sessionStats.msgCount} msgs · {sessionStats.wordCount.toLocaleString()} words{sessionStats.pinned ? ` · 📌 ${sessionStats.pinned}` : ''}</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            data-testid="ai-studio-history-btn"
            onClick={() => setShowHistory(v => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all hover:opacity-80"
            style={{ borderColor: 'var(--aurora-line)', color: 'var(--aurora-mute)' }}
            title="Conversation history"
          >📚 History ({sessions.length})</button>

          {pinnedMessages.length > 0 && (
            <button
              data-testid="ai-studio-pinned-btn"
              onClick={() => setShowPinned(v => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all hover:opacity-80"
              style={{ borderColor: '#a855f740', color: '#a855f7', background: '#a855f712' }}
              title="View pinned messages"
            >📌 Pinned ({pinnedMessages.length})</button>
          )}

          <button
            data-testid="ai-studio-newchat-btn"
            onClick={newSession}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all hover:opacity-80"
            style={{ borderColor: '#6366f140', color: '#6366f1', background: '#6366f112' }}
          >＋ New Chat</button>

          <button
            data-testid="ai-studio-key-btn"
            onClick={() => setShowKeyInput(v => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all"
            style={{
              borderColor: apiKey ? '#10b98140' : '#ef444440',
              background: apiKey ? '#10b98112' : '#ef444412',
              color: apiKey ? '#10b981' : '#ef4444',
            }}
          >
            <span>{apiKey ? '🔑' : '⚠️'}</span>
            <span>{apiKey ? 'API Key Set' : 'Set API Key'}</span>
          </button>

          {messages.length > 0 && (
            <>
              <div className="relative group">
                <button
                  data-testid="ai-studio-export-btn"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all hover:opacity-80"
                  style={{ borderColor: 'var(--aurora-line)', color: 'var(--aurora-mute)' }}
                >⬇ Export ▾</button>
                <div className="absolute right-0 top-full mt-1 hidden group-hover:flex group-focus-within:flex flex-col rounded-lg overflow-hidden shadow-xl z-50 min-w-[140px]" style={{ background: 'var(--aurora-card-strong)', border: '1px solid var(--aurora-line)' }}>
                  <button onClick={() => exportConversation('md')} className="px-3 py-2 text-xs text-left text-[var(--aurora-ink)] hover:bg-[var(--aurora-glass)]">📄 Markdown</button>
                  <button onClick={() => exportConversation('json')} className="px-3 py-2 text-xs text-left text-[var(--aurora-ink)] hover:bg-[var(--aurora-glass)]">🗂️ JSON</button>
                </div>
              </div>

              <button
                data-testid="ai-studio-clear-btn"
                onClick={clearChat}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all hover:opacity-80"
                style={{ borderColor: 'var(--aurora-line)', color: 'var(--aurora-mute)' }}
              >🗑️ Clear</button>
            </>
          )}
        </div>
      </div>

      {/* API Key input */}
      {showKeyInput && (
        <div className="aurora-card rounded-2xl p-4 flex flex-col gap-3">
          <p className="text-sm font-semibold text-[var(--aurora-ink)] flex items-center gap-2">
            <span>🔑</span> Gemini API Key
          </p>
          <p className="text-xs text-[var(--aurora-mute)]">
            Get your free key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="underline text-[#6366f1]">aistudio.google.com/apikey</a>. Stored locally only.
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={apiKey}
              onChange={e => setApiKey(e.target.value)}
              placeholder="AIza…"
              className="flex-1 rounded-lg px-3 py-2 text-sm border bg-transparent text-[var(--aurora-ink)]"
              style={{ borderColor: 'var(--aurora-line)' }}
              data-testid="ai-studio-key-input"
            />
            <button
              onClick={() => {
                if (typeof window !== 'undefined') {
                  if (apiKey.trim()) window.localStorage.setItem('GEMINI_API_KEY', apiKey.trim())
                  else window.localStorage.removeItem('GEMINI_API_KEY')
                }
                setShowKeyInput(false)
                setError('')
                showToast('API key saved')
              }}
              className="px-4 py-2 rounded-lg text-sm font-bold text-white"
              style={{ background: '#6366f1' }}
              data-testid="ai-studio-key-save"
            >Save</button>
          </div>
        </div>
      )}

      {/* No data warning */}
      {noData && (
        <div className="aurora-card rounded-2xl p-6 text-center">
          <div className="text-4xl mb-3">📂</div>
          <h3 className="font-display font-bold text-[var(--aurora-ink)] mb-1">No Data Loaded</h3>
          <p className="text-sm text-[var(--aurora-mute)]">Upload a CSV or connect a data source to use AI Studio.</p>
        </div>
      )}

      {!noData && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-6">

          {/* LEFT: Chat panel */}
          <div className="flex flex-col gap-4">

            {/* Quick KPI snapshot */}
            {kpiSnapshot.length > 0 && (
              <div className="flex gap-3 flex-wrap">
                {kpiSnapshot.map((k, i) => (
                  <QuickInsightChip key={i} icon={k.icon} label={k.label} value={k.value} color={k.color} />
                ))}
              </div>
            )}

            {/* Mode + search row */}
            <div className="flex gap-2 flex-wrap items-center">
              {(['analysis', 'story', 'predict', 'compare'] as AnalysisMode[]).map(m => (
                <ModeButton key={m} mode={m} active={mode === m} onClick={() => setMode(m)} />
              ))}
              <div className="flex-1 min-w-[180px] flex items-center gap-2 px-3 py-1.5 rounded-lg border" style={{ borderColor: 'var(--aurora-line)' }}>
                <span className="text-[var(--aurora-mute)] text-xs">🔍</span>
                <input
                  data-testid="ai-studio-search"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search this conversation… (⌘K)"
                  className="flex-1 bg-transparent outline-none text-xs text-[var(--aurora-ink)] placeholder:text-[var(--aurora-mute)]"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="text-[10px] text-[var(--aurora-mute)] hover:opacity-80">✕</button>
                )}
              </div>
            </div>

            {/* Chat window */}
            <div
              className="aurora-card rounded-2xl flex flex-col"
              style={{ minHeight: '440px', maxHeight: '640px' }}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--aurora-line)' }}>
                <div className="flex items-center gap-2">
                  <span className="text-base">{MODE_CONFIG[mode].icon}</span>
                  <span className="font-display font-bold text-sm text-[var(--aurora-ink)]">{MODE_CONFIG[mode].label} Mode</span>
                  {searchQuery && (
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--aurora-glass)] text-[var(--aurora-mute)]">
                      {visibleMessages.length}/{messages.length} match
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <div className={`w-2 h-2 rounded-full ${loading ? 'bg-[#f59e0b]' : 'bg-[#10b981]'} animate-pulse`} />
                  <span className="text-[10px] text-[var(--aurora-mute)] font-medium uppercase tracking-wider">{loading ? 'Streaming…' : 'Gemini AI'}</span>
                </div>
              </div>

              <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-none">
                {messages.length === 0 && (
                  <div className="flex flex-col items-center justify-center h-full text-center gap-3 py-8">
                    <div className="text-5xl opacity-40">🤖</div>
                    <div>
                      <p className="font-display font-bold text-[var(--aurora-ink)] opacity-60 text-sm">Ready to analyze</p>
                      <p className="text-xs text-[var(--aurora-mute)] mt-1">
                        {fileName ? `Working with: ${fileName}` : 'Select a quick prompt or type below'}
                      </p>
                    </div>
                    {smartSuggestions.length > 0 && (
                      <div className="mt-4 w-full max-w-md">
                        <p className="text-[10px] uppercase tracking-widest text-[var(--aurora-mute)] mb-2 font-bold">✨ Smart suggestions for your data</p>
                        <div className="flex flex-col gap-2">
                          {smartSuggestions.map((s, i) => (
                            <button
                              key={i}
                              onClick={() => sendMessage(s)}
                              className="text-left text-xs px-3 py-2 rounded-lg border transition-all hover:opacity-80"
                              style={{ borderColor: `${MODE_CONFIG[mode].color}30`, background: `${MODE_CONFIG[mode].color}08`, color: 'var(--aurora-ink)' }}
                            >→ {s}</button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {visibleMessages.map(msg => (
                  <MessageBubble
                    key={msg.id}
                    msg={msg}
                    isStreaming={msg.id === streamingMsgId}
                    onCopy={onCopyMsg}
                    onPin={onPinMsg}
                    onRegenerate={(id) => onRegenRef.current(id)}
                    onDelete={onDeleteMsg}
                  />
                ))}

                {loading && !streamingMsgId && (
                  <div className="flex gap-3 items-start">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-sm flex-shrink-0"
                      style={{ background: MODE_CONFIG[mode].color, color: '#fff' }}
                    >{MODE_CONFIG[mode].icon}</div>
                    <div
                      className="rounded-2xl px-4 py-3 flex items-center gap-2"
                      style={{ background: `${MODE_CONFIG[mode].color}15`, border: `1px solid ${MODE_CONFIG[mode].color}30`, borderBottomLeftRadius: '4px' }}
                    >
                      <div className="flex gap-1">
                        {[0, 1, 2].map(i => (
                          <div key={i} className="w-2 h-2 rounded-full animate-bounce" style={{ background: MODE_CONFIG[mode].color, animationDelay: `${i * 150}ms` }} />
                        ))}
                      </div>
                      <span className="text-xs text-[var(--aurora-mute)]">Thinking…</span>
                    </div>
                  </div>
                )}
              </div>

              {!autoScroll && messages.length > 2 && (
                <button
                  onClick={() => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight; setAutoScroll(true) }}
                  className="absolute bottom-32 right-8 w-9 h-9 rounded-full text-white text-sm flex items-center justify-center shadow-lg transition-all hover:scale-105"
                  style={{ background: MODE_CONFIG[mode].color, boxShadow: `0 4px 14px ${MODE_CONFIG[mode].color}60` }}
                  data-testid="ai-studio-scrollbottom"
                >↓</button>
              )}

              {error && (
                <div className="px-4 pb-2">
                  <div className="px-3 py-2 rounded-lg text-xs text-red-600 bg-red-50 border border-red-200 dark:bg-red-900/20 dark:border-red-800 dark:text-red-400">
                    ⚠️ {error}
                  </div>
                </div>
              )}

              <div className="p-3 border-t" style={{ borderColor: 'var(--aurora-line)' }}>
                <div className="flex gap-2 items-end">
                  <button
                    onClick={toggleVoice}
                    title={listening ? 'Stop voice' : 'Voice input'}
                    data-testid="ai-studio-voice-btn"
                    disabled={loading}
                    className="flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center border transition-all hover:opacity-80 disabled:opacity-40"
                    style={{
                      background: listening ? '#ef4444' : 'transparent',
                      borderColor: listening ? '#ef4444' : 'var(--aurora-line)',
                      color: listening ? '#fff' : 'var(--aurora-mute)',
                    }}
                  >🎙️</button>

                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={MODE_CONFIG[mode].placeholder}
                    rows={2}
                    disabled={loading}
                    data-testid="ai-studio-input"
                    className="flex-1 resize-none rounded-xl px-3 py-2 text-sm border bg-transparent text-[var(--aurora-ink)] placeholder:text-[var(--aurora-mute)] focus:outline-none focus:ring-2 transition-all disabled:opacity-50"
                    style={{
                      borderColor: 'var(--aurora-line)',
                      // @ts-expect-error css var assignment
                      '--tw-ring-color': MODE_CONFIG[mode].color + '60',
                    }}
                  />

                  {loading ? (
                    <button
                      onClick={stopGeneration}
                      data-testid="ai-studio-stop-btn"
                      className="flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-base transition-all hover:opacity-90"
                      style={{ background: '#ef4444', boxShadow: '0 0 12px #ef444460' }}
                      title="Stop generation"
                    >■</button>
                  ) : (
                    <button
                      onClick={() => sendMessage()}
                      disabled={!input.trim()}
                      data-testid="ai-studio-send-btn"
                      className="flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-base transition-all hover:opacity-90 disabled:opacity-40"
                      style={{ background: MODE_CONFIG[mode].color, boxShadow: `0 0 12px ${MODE_CONFIG[mode].color}60` }}
                    >↑</button>
                  )}
                </div>
                <div className="flex items-center justify-between mt-1.5 px-1">
                  <p className="text-[10px] text-[var(--aurora-mute)]">↵ Enter to send · Shift+↵ newline · ⌘K search · ⌘/ focus</p>
                  <p className="text-[10px] text-[var(--aurora-mute)]">{input.length} chars</p>
                </div>
              </div>
            </div>

            {/* Quick prompts */}
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--aurora-mute)] mb-3">⚡ Quick Prompts</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {QUICK_PROMPTS.map((qp, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      setMode(qp.mode)
                      window.setTimeout(() => sendMessage(qp.prompt, { promptMode: qp.mode }), 50)
                    }}
                    disabled={loading}
                    className="flex flex-col gap-1 px-3 py-3 rounded-xl border text-left transition-all hover:opacity-80 disabled:opacity-40"
                    style={{
                      borderColor: `${MODE_CONFIG[qp.mode].color}30`,
                      background: `${MODE_CONFIG[qp.mode].color}08`,
                    }}
                  >
                    <span className="text-lg">{qp.icon}</span>
                    <span className="text-xs font-bold text-[var(--aurora-ink)] leading-tight">{qp.label}</span>
                    <span className="text-[10px] text-[var(--aurora-mute)] leading-tight line-clamp-2">{qp.prompt.slice(0, 55)}…</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT: Sidebar */}
          <div className="space-y-4">
            <DataHealthCard metrics={healthMetrics} />

            <div className="aurora-card rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-lg">📋</span>
                <span className="font-display font-bold text-sm uppercase tracking-widest text-[var(--aurora-ink)]">Dataset Info</span>
              </div>
              <div className="space-y-2">
                {[
                  { label: 'File', value: fileName || 'Untitled', icon: '📂' },
                  { label: 'Rows', value: data.length.toLocaleString(), icon: '↕️' },
                  { label: 'Columns', value: columns.all.length.toString(), icon: '↔️' },
                  { label: 'Numeric', value: columns.num.length.toString(), icon: '🔢' },
                  { label: 'Categorical', value: columns.cat.length.toString(), icon: '🏷️' },
                  { label: 'Date/Time', value: columns.dt.length.toString(), icon: '📅' },
                ].map(row => (
                  <div key={row.label} className="flex items-center justify-between py-1.5 border-b last:border-0" style={{ borderColor: 'var(--aurora-line)' }}>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs">{row.icon}</span>
                      <span className="text-xs text-[var(--aurora-mute)]">{row.label}</span>
                    </div>
                    <span className="text-xs font-bold text-[var(--aurora-ink)] truncate max-w-[120px] text-right">{row.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {columns.num.length > 0 && (
              <div className="aurora-card rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-4">
                  <span className="text-lg">📊</span>
                  <span className="font-display font-bold text-sm uppercase tracking-widest text-[var(--aurora-ink)]">Column Stats</span>
                </div>
                <div className="space-y-3 max-h-[280px] overflow-y-auto scrollbar-none">
                  {columns.num.slice(0, 8).map((col, i) => {
                    const avg = avgCol(data, col)
                    const mx = maxCol(data, col)
                    const mn = minCol(data, col)
                    const pct = mx !== mn ? ((avg - mn) / (mx - mn)) * 100 : 50
                    const color = CHART_COLORS[i % CHART_COLORS.length]
                    return (
                      <div key={col}>
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-xs font-semibold text-[var(--aurora-ink)] truncate max-w-[140px]">{col}</span>
                          <span className="text-[10px] text-[var(--aurora-mute)]">avg {fmtNum(avg)}</span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--aurora-line)' }}>
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
                        </div>
                        <div className="flex justify-between mt-0.5">
                          <span className="text-[9px] text-[var(--aurora-mute)]">{fmtNum(mn)}</span>
                          <span className="text-[9px] text-[var(--aurora-mute)]">{fmtNum(mx)}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="aurora-card rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-lg">💡</span>
                <span className="font-display font-bold text-sm uppercase tracking-widest text-[var(--aurora-ink)]">Pro Tips</span>
              </div>
              <div className="space-y-2">
                {[
                  { tip: 'Switch modes before asking — each mode shapes how the AI responds.', icon: '🎯' },
                  { tip: 'Pin great answers 📌 — they survive across new chats and exports.', icon: '📌' },
                  { tip: 'Use 🎙️ voice input for quick questions on the go.', icon: '🎙️' },
                  { tip: 'Hit ■ to stop a long response, or 🔄 to regenerate any answer.', icon: '⏹️' },
                  { tip: 'Apply filters first, then ask — AI analyzes only the filtered data.', icon: '🔍' },
                ].map((t, i) => (
                  <div key={i} className="flex gap-2 items-start">
                    <span className="text-sm flex-shrink-0 mt-0.5">{t.icon}</span>
                    <p className="text-[11px] text-[var(--aurora-mute)] leading-relaxed">{t.tip}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>
      )}

      {/* History drawer */}
      {showHistory && (
        <div className="fixed inset-0 z-[400]" role="dialog">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowHistory(false)} />
          <aside className="absolute top-0 right-0 h-full w-[90%] sm:w-[400px] flex flex-col shadow-2xl" style={{ background: 'var(--aurora-card-strong)', borderLeft: '1px solid var(--aurora-line)' }}>
            <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: 'var(--aurora-line)' }}>
              <div className="flex items-center gap-2">
                <span className="text-xl">📚</span>
                <h2 className="font-display font-bold text-base text-[var(--aurora-ink)]">Conversations</h2>
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--aurora-glass)] text-[var(--aurora-mute)]">{sessions.length}</span>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={newSession} className="px-2 py-1 text-xs rounded-md text-white font-bold" style={{ background: '#6366f1' }}>＋ New</button>
                <button onClick={() => setShowHistory(false)} className="text-xl text-[var(--aurora-mute)] hover:opacity-80 px-1">✕</button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {sessions.length === 0 && (
                <p className="text-xs text-center text-[var(--aurora-mute)] py-8">No conversations yet. Start one below.</p>
              )}
              {sessions
                .slice()
                .sort((a, b) => b.updatedAt - a.updatedAt)
                .map(s => (
                  <div
                    key={s.id}
                    className="rounded-xl p-3 border cursor-pointer transition-all hover:opacity-90"
                    style={{
                      borderColor: s.id === activeSessionId ? '#6366f1' : 'var(--aurora-line)',
                      background: s.id === activeSessionId ? '#6366f114' : 'var(--aurora-glass)',
                    }}
                    onClick={() => { setActiveSessionId(s.id); setShowHistory(false); setSearchQuery('') }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-[var(--aurora-ink)] truncate">{s.title}</p>
                        <p className="text-[10px] text-[var(--aurora-mute)] mt-0.5">
                          {s.messages.length} msgs · {new Date(s.updatedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          {s.fileName ? ` · ${s.fileName}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          onClick={(e) => { e.stopPropagation(); const t = window.prompt('Rename conversation', s.title); if (t !== null) renameSession(s.id, t) }}
                          className="text-xs text-[var(--aurora-mute)] hover:opacity-80 px-1.5 py-0.5"
                          title="Rename"
                        >✎</button>
                        <button
                          onClick={(e) => { e.stopPropagation(); if (window.confirm('Delete this conversation?')) deleteSession(s.id) }}
                          className="text-xs text-[#ef4444] hover:opacity-80 px-1.5 py-0.5"
                          title="Delete"
                        >🗑️</button>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </aside>
        </div>
      )}

      {/* Pinned drawer */}
      {showPinned && (
        <div className="fixed inset-0 z-[400]" role="dialog">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowPinned(false)} />
          <aside className="absolute top-0 right-0 h-full w-[90%] sm:w-[440px] flex flex-col shadow-2xl" style={{ background: 'var(--aurora-card-strong)', borderLeft: '1px solid var(--aurora-line)' }}>
            <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: 'var(--aurora-line)' }}>
              <div className="flex items-center gap-2">
                <span className="text-xl">📌</span>
                <h2 className="font-display font-bold text-base text-[var(--aurora-ink)]">Pinned Insights</h2>
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--aurora-glass)] text-[var(--aurora-mute)]">{pinnedMessages.length}</span>
              </div>
              <button onClick={() => setShowPinned(false)} className="text-xl text-[var(--aurora-mute)] hover:opacity-80 px-1">✕</button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {pinnedMessages.map(m => {
                const cfg = MODE_CONFIG[m.mode]
                return (
                  <div key={m.id} className="rounded-xl p-3 border" style={{ borderColor: `${cfg.color}40`, background: `${cfg.color}08` }}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: cfg.color }}>{cfg.icon} {cfg.label}</span>
                      <button onClick={() => onPinMsg(m.id)} className="text-[10px] text-[var(--aurora-mute)] hover:opacity-80">unpin</button>
                    </div>
                    <div className="prose prose-sm max-w-none dark:prose-invert text-xs text-[var(--aurora-ink)]">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                    </div>
                  </div>
                )
              })}
              {pinnedMessages.length === 0 && (
                <p className="text-xs text-center text-[var(--aurora-mute)] py-8">No pinned messages yet. Pin great answers using 📌.</p>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[500] px-4 py-2 rounded-lg text-xs font-bold shadow-xl"
          style={{ background: 'var(--aurora-card-strong)', border: '1px solid var(--aurora-line)', color: 'var(--aurora-ink)' }}
          data-testid="ai-studio-toast"
        >{toast}</div>
      )}
    </div>
  )
}
