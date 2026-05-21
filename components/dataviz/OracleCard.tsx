'use client'

import { useState } from 'react'
import { useDataViz } from '@/lib/dataviz-store'
import { buildFullDataContext } from '@/lib/ai-utils'

const QUICK_PROMPTS = [
  { label: 'Key findings', q: 'Summarize the key findings in 5 bullet points' },
  { label: 'Top segment', q: 'Which segment is the top performer and why?' },
  { label: 'Anomalies', q: 'Are there any outliers or anomalies?' },
  { label: 'Trends', q: 'What growth trends do you see?' },
  { label: 'Recommendations', q: 'Give 3 actionable business recommendations' },
]

export function OracleCard() {
  const store = useDataViz()
  const [question, setQuestion] = useState('')
  const [response, setResponse] = useState('')
  const [followUps, setFollowUps] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [showKeyInput, setShowKeyInput] = useState(false)

  const data = store.filteredData
  const columns = store.columns

  const ask = async (q: string) => {
    if (!q.trim() || loading) return
    if (!data.length) { setError('Upload a dataset first.'); return }

    setLoading(true)
    setError('')
    setResponse('')
    setFollowUps([])
    setQuestion('')

    try {
      const context = buildFullDataContext(data, columns, store.fileName, store.filterState)
      const prompt = context + '\n\nUser question: ' + q + '\n\nAnswer using the dataset above.'

      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, apiKey: apiKey.trim() || undefined, question: q }),
      })

      if (!res.ok) {
        const json = await res.json()
        throw new Error(json?.error || `API error ${res.status}`)
      }

      // Handle streaming SSE response
      if (!res.body) throw new Error('No response body')

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let fullText = ''
      let followUpQuestions: string[] = []
      let hasError = false
      let errorMsg = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value, { stream: true })
        const lines = chunk.split('\n')

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const data = JSON.parse(line.slice(6))
            if (data.type === 'token' && data.text) {
              fullText += data.text
              setResponse(fullText)
            } else if (data.type === 'meta') {
              if (Array.isArray(data.followUpQuestions) && data.followUpQuestions.length > 0) {
                followUpQuestions = data.followUpQuestions
                setFollowUps(followUpQuestions)
              }
            } else if (data.type === 'error') {
              hasError = true
              errorMsg = data.error || 'Unknown error'
            } else if (data.type === 'done') {
              // Response complete
            }
          } catch {
            // Ignore JSON parse errors on non-JSON lines
          }
        }
      }

      if (hasError) {
        throw new Error(errorMsg)
      }

      if (!fullText.trim()) {
        throw new Error('Empty response from Gemini')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      const fallback = analyzeLocally(q, store)
      if (fallback) {
        let errorNote = '\n\n⚠️ **AI unavailable** — Showing local analysis'
        if (/no_key|no api key|GEMINI/i.test(msg)) {
          errorNote += '\n\n📝 **To enable AI-powered insights:**\n- [Free Gemini API key](https://aistudio.google.com/app/apikey)\n- Paste in UI above or add to `.env.local`: `GEMINI_API_KEY=your_key`'
        } else if (/rate|quota|429/i.test(msg)) {
          errorNote += '\n\n⏳ API rate limited. Try again in ~60s or paste your own key.'
        } else if (/invalid|403/i.test(msg)) {
          errorNote += '\n\n❌ API key invalid. Check your key or get a new one from [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)'
        }
        setResponse(fallback + errorNote)
        setError('')
      } else {
        setError(msg)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div data-testid="oracle-card" className="bg-[var(--surface)] border border-[rgba(155,127,244,0.2)] rounded-[var(--radius-2)] p-6 mb-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-[rgba(91,141,238,0.03)] to-[rgba(155,127,244,0.05)] pointer-events-none" />

      <div className="flex items-center gap-3 mb-4 relative">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#5b8dee] to-[#9b7ff4] flex items-center justify-center text-lg flex-shrink-0 text-white font-bold">
          ◉
        </div>
        <div>
          <div className="font-display text-[17px] font-extrabold text-[var(--foreground)] flex items-center gap-2">
            Instant Data Oracle
            <span className="bg-gradient-to-r from-[#5b8dee] to-[#9b7ff4] text-white font-mono text-[9px] font-bold tracking-widest uppercase px-2.5 py-1 rounded-full">
              AI
            </span>
          </div>
          <div className="text-[12px] text-[var(--foreground-dim)] mt-0.5">
            Ask anything about your data — powered by Gemini
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-4 relative">
        {QUICK_PROMPTS.map(p => (
          <button
            key={p.label}
            data-testid={`oracle-quick-${p.label.replace(/\s+/g, '-').toLowerCase()}`}
            onClick={() => ask(p.q)}
            disabled={loading}
            className="bg-[var(--surface-2)] border border-[var(--border)] rounded-[var(--radius)] px-3 py-1.5 font-mono text-[10px] text-[var(--foreground-dim)] cursor-pointer transition-all hover:border-[var(--c1)] hover:text-[var(--c1)] disabled:opacity-40"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex gap-2 mb-3 relative">
        <input
          data-testid="oracle-input"
          type="text"
          value={question}
          onChange={e => setQuestion(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && ask(question)}
          placeholder="Ask anything about your data…"
          disabled={loading}
          className="flex-1 bg-[var(--surface-2)] border border-[var(--border-2)] rounded-[var(--radius)] px-4 py-2.5 font-sans text-[13px] text-[var(--foreground)] outline-none transition-all focus:border-[#9b7ff4] focus:bg-[var(--surface)] focus:shadow-[0_0_0_3px_rgba(155,127,244,0.12)] placeholder:text-[var(--foreground-dim)] disabled:opacity-50"
        />
        <button
          data-testid="oracle-ask-btn"
          onClick={() => ask(question)}
          disabled={loading || !question.trim()}
          className="bg-gradient-to-r from-[#5b8dee] to-[#9b7ff4] border-none rounded-[var(--radius)] px-4 py-2.5 text-white font-display font-bold text-[12px] tracking-wide cursor-pointer transition-all hover:opacity-90 hover:-translate-y-px hover:shadow-[0_8px_20px_rgba(91,141,238,0.4)] disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none flex-shrink-0"
        >
          Ask AI
        </button>
      </div>

      {showKeyInput && (
        <div className="flex gap-2 mb-3 relative">
          <input
            data-testid="oracle-api-key"
            type="password"
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
            placeholder="Optional: Paste Gemini API key (free at aistudio.google.com)"
            className="flex-1 bg-[var(--surface-2)] border border-[rgba(245,197,66,0.3)] rounded-[var(--radius)] px-4 py-2 font-mono text-[11px] text-[var(--foreground)] outline-none focus:border-[#f5c542]"
          />
          <button
            onClick={() => { setShowKeyInput(false); setError('') }}
            className="text-[var(--foreground-dim)] hover:text-[var(--foreground)] px-3 text-xs"
          >
            ✕
          </button>
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 py-3 relative">
          <div className="flex gap-1">
            {[0, 150, 300].map(d => (
              <div key={d} className="w-1.5 h-1.5 bg-[var(--c1)] rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />
            ))}
          </div>
          <span className="font-mono text-[11px] text-[var(--foreground-dim)]">Analyzing your data…</span>
        </div>
      )}

      {response && !loading && (
        <div data-testid="oracle-response" className="bg-[var(--background-3)] border border-[var(--border)] rounded-[var(--radius-2)] p-4 mt-2 font-sans text-[13px] text-[var(--foreground-muted)] leading-relaxed whitespace-pre-wrap relative">
          {response.split('\n').map((line, i) => (
            <p key={i} className={line ? 'mb-1' : 'mb-2'}>
              {line.split('**').map((part, j) =>
                j % 2 === 1 ? <strong key={j} className="text-[var(--foreground)] font-semibold">{part}</strong> : part
              )}
            </p>
          ))}
        </div>
      )}

      {followUps.length > 0 && !loading && (
        <div data-testid="oracle-followups" className="mt-3 relative">
          <div className="flex items-center gap-1.5 mb-2">
            <div className="w-1 h-1 rounded-full bg-[var(--c1)] opacity-60" />
            <span className="font-mono text-[10px] text-[var(--foreground-dim)] uppercase tracking-widest">
              Suggested follow-ups
            </span>
          </div>
          <div className="flex flex-col gap-2">
            {followUps.map((fq, i) => (
              <button
                key={i}
                data-testid={`oracle-followup-${i}`}
                onClick={() => ask(fq)}
                disabled={loading}
                className="w-full text-left bg-[var(--surface-2)] border border-[rgba(155,127,244,0.18)] rounded-[var(--radius)] px-3.5 py-2.5 font-sans text-[12px] text-[var(--foreground-muted)] cursor-pointer transition-all hover:border-[#9b7ff4] hover:text-[var(--foreground)] hover:bg-[rgba(155,127,244,0.07)] hover:shadow-[0_0_0_2px_rgba(155,127,244,0.08)] group disabled:opacity-40"
              >
                <span className="font-mono text-[9px] text-[#9b7ff4] font-bold mr-2 opacity-70 group-hover:opacity-100">
                  {i + 1}→
                </span>
                {fq}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && !loading && (
        <div data-testid="oracle-error" className="bg-[rgba(242,80,106,0.08)] border border-[rgba(242,80,106,0.2)] text-[var(--c2)] px-4 py-3 rounded-[var(--radius)] text-[12px] mt-2 font-mono relative">
          ⚠️ {error}
          {!showKeyInput && (
            <button
              onClick={() => setShowKeyInput(true)}
              className="ml-3 text-[var(--c1)] underline text-[11px]"
            >
              Add API key →
            </button>
          )}
        </div>
      )}

      {!showKeyInput && !apiKey && (
        <div className="mt-3 relative">
          <button
            onClick={() => setShowKeyInput(true)}
            className="text-[var(--foreground-dim)] text-[10px] font-mono hover:text-[var(--foreground)] transition-colors"
          >
            Set Gemini API key (free at aistudio.google.com)
          </button>
        </div>
      )}
    </div>
  )
}

function analyzeLocally(q: string, store: ReturnType<typeof useDataViz>): string {
  const data = store.filteredData
  const cols = store.columns
  const lower = q.toLowerCase()

  if (!data.length || !cols.num.length) return ''

  const numCol = cols.num[0]
  const catCol = cols.cat[0]

  const sum = (col: string) => data.reduce((s, r) => s + (Number(r[col]) || 0), 0)
  const avg = (col: string) => { const s = sum(col); return s / data.length }

  if (lower.includes('total') || lower.includes('sum')) {
    return `**Grand Total (${numCol}):** ${sum(numCol).toLocaleString()}\n**Average:** ${avg(numCol).toFixed(2)}\n**Records:** ${data.length}`
  }
  if (lower.includes('average') || lower.includes('mean')) {
    return `**Average ${numCol}:** ${avg(numCol).toFixed(2)} across ${data.length} records`
  }
  if ((lower.includes('top') || lower.includes('best') || lower.includes('highest')) && catCol) {
    const groups: Record<string, number> = {}
    data.forEach(r => { const k = String(r[catCol] ?? 'Unknown'); groups[k] = (groups[k] || 0) + (Number(r[numCol]) || 0) })
    const top3 = Object.entries(groups).sort((a, b) => b[1] - a[1]).slice(0, 3)
    return `**Top 3 ${catCol}:**\n` + top3.map((([k, v], i) => `${i + 1}. **${k}**: ${v.toLocaleString()}`)).join('\n')
  }
  if (lower.includes('how many') || lower.includes('count')) {
    return `**Total records:** ${data.length}\n**Columns:** ${cols.all.join(', ')}`
  }
  return `**Dataset summary:** ${data.length} rows, ${cols.all.length} columns.\n**${numCol} total:** ${sum(numCol).toLocaleString()}, avg: ${avg(numCol).toFixed(2)}`
}
