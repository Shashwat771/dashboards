'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useDataViz } from '@/lib/dataviz-store'
import { buildReportDataContext, buildReportPrompt } from '@/lib/ai-report-utils'
import type { ReportInput, ReportTone, AiIntelligenceReport } from '@/lib/ai-report-types'

interface Props {
  isOpen: boolean
  onClose: () => void
  apiKey: string
  onApiKeyChange: (k: string) => void
}

const TONES: { id: ReportTone; label: string; sub: string }[] = [
  { id: 'EXECUTIVE', label: 'Executive', sub: 'Crisp · decision-focused' },
  { id: 'ANALYST', label: 'Analyst', sub: 'Technical · evidence-heavy' },
  { id: 'SIMPLE', label: 'Simple', sub: 'Plain English' },
]

export function AiReportModal({ isOpen, onClose, apiKey, onApiKeyChange }: Props) {
  const router = useRouter()
  const store = useDataViz()
  const [title, setTitle] = useState('')
  const [primaryMetric, setPrimaryMetric] = useState(store.columns.num[0] || '')
  const [currency, setCurrency] = useState('$')
  const [tone, setTone] = useState<ReportTone>('EXECUTIVE')
  const [goal, setGoal] = useState('Identify top opportunities and biggest risks')
  const [dateRange, setDateRange] = useState('not applicable')
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')

  if (!isOpen) return null

  const generate = async () => {
    if (!store.filteredData.length) {
      setError('Load a dataset first.')
      return
    }
    if (!title.trim()) {
      setError('Add a report title.')
      return
    }
    if (!primaryMetric) {
      setError('Select a primary metric.')
      return
    }
    setLoading(true)
    setError('')
    try {
      setProgress('Building dataset context…')
      const input: ReportInput = {
        title: title.trim(),
        datasetName: store.fileName || 'dataset',
        primaryMetric,
        currency: currency || '$',
        tone,
        userGoal: goal.trim() || 'General insight discovery',
        dateRange: dateRange.trim() || 'not applicable',
      }
      const ctx = buildReportDataContext(store.filteredData, store.columns, input)
      const prompt = buildReportPrompt(ctx, input)

      setProgress('Calling Gemini · drafting 12 sections…')
      const res = await fetch('/api/ai-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, apiKey: apiKey.trim() || undefined }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || `API error ${res.status}`)

      setProgress('Rendering report…')
      const payload = {
        input,
        report: data.report as AiIntelligenceReport,
        generatedAt: new Date().toISOString(),
        rows: store.filteredData.length,
      }
      sessionStorage.setItem('dvs_intelligence_report', JSON.stringify(payload))
      router.push('/report')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
      setProgress('')
    }
  }

  return (
    <>
      <div
        data-testid="ai-report-modal-backdrop"
        className="fixed inset-0 z-[800] bg-black/70 backdrop-blur-[10px]"
        onClick={() => !loading && onClose()}
      />
      <div className="fixed inset-0 z-[801] flex items-center justify-center p-2 sm:p-4 pointer-events-none">
        <div
          data-testid="ai-report-modal"
          className="bg-[#0D0F18] border border-[rgba(233,196,106,0.22)] rounded-[20px] w-full max-w-[640px] max-h-[92vh] flex flex-col shadow-[0_30px_120px_rgba(0,0,0,0.85)] pointer-events-auto overflow-hidden p-2 sm:p-4"
        >
          {/* gold top stripe */}
          <div className="h-[2px] w-full bg-gradient-to-r from-[#E9C46A] to-[#F4A261]" />

          <div className="px-7 pt-6 pb-4 flex-1 overflow-y-auto">
            <div className="flex items-start justify-between mb-5">
              <div>
                <div className="font-mono text-[9px] tracking-[0.18em] text-[#3D4E6A] uppercase mb-1">
                  Generator · v1
                </div>
                <h2 className="text-[22px] font-extrabold tracking-tight text-[#F0EDE8]" style={{ fontFamily: 'Syne, system-ui' }}>
                  AI Intelligence Report
                </h2>
                <p className="text-[12px] text-[#8A9BB5] mt-1">
                  12-section deep analysis · Dark Luxury Intelligence design
                </p>
              </div>
              <button
                data-testid="ai-report-modal-close"
                onClick={() => !loading && onClose()}
                disabled={loading}
                className="text-[#3D4E6A] hover:text-[#F0EDE8] transition-colors p-1 disabled:opacity-30"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4">
              <Field label="Report Title">
                <input
                  data-testid="report-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Q4 2024 Revenue Intelligence Briefing"
                  className="dvs-input"
                  disabled={loading}
                />
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Primary Metric">
                  <select
                    data-testid="report-metric"
                    value={primaryMetric}
                    onChange={(e) => setPrimaryMetric(e.target.value)}
                    className="dvs-input"
                    disabled={loading}
                  >
                    {store.columns.num.length === 0 && <option value="">no numeric columns</option>}
                    {store.columns.num.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Currency">
                  <select
                    data-testid="report-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="dvs-input"
                    disabled={loading}
                  >
                    <option value="$">$ USD</option>
                    <option value="€">€ EUR</option>
                    <option value="£">£ GBP</option>
                    <option value="₹">₹ INR</option>
                    <option value="¥">¥ JPY</option>
                    <option value="">none</option>
                  </select>
                </Field>
              </div>

              <Field label="Tone">
                <div className="grid grid-cols-3 gap-2">
                  {TONES.map((t) => (
                    <button
                      key={t.id}
                      data-testid={`report-tone-${t.id.toLowerCase()}`}
                      onClick={() => setTone(t.id)}
                      disabled={loading}
                      className={`text-left rounded-[10px] px-3 py-2.5 border transition-all ${
                        tone === t.id
                          ? 'bg-[rgba(233,196,106,0.10)] border-[rgba(233,196,106,0.45)]'
                          : 'bg-[#131728] border-[rgba(255,255,255,0.06)] hover:border-[rgba(255,255,255,0.15)]'
                      }`}
                    >
                      <div className="text-[12px] font-bold" style={{ fontFamily: 'Syne, system-ui', color: tone === t.id ? '#E9C46A' : '#F0EDE8' }}>
                        {t.label}
                      </div>
                      <div className="text-[9.5px] text-[#3D4E6A] font-mono mt-0.5">{t.sub}</div>
                    </button>
                  ))}
                </div>
              </Field>

              <Field label="User Goal">
                <textarea
                  data-testid="report-goal"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  rows={2}
                  className="dvs-input resize-none"
                  disabled={loading}
                />
              </Field>

              <Field label="Date Range (optional)">
                <input
                  data-testid="report-daterange"
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value)}
                  placeholder="Jan 2024 – Dec 2024 or 'not applicable'"
                  className="dvs-input"
                  disabled={loading}
                />
              </Field>

              <Field label="Gemini API Key (optional)">
                <input
                  data-testid="report-apikey"
                  type="password"
                  value={apiKey}
                  onChange={(e) => onApiKeyChange(e.target.value)}
                  placeholder="Uses server key if empty"
                  className="dvs-input"
                  disabled={loading}
                />
              </Field>

              {error && (
                <div data-testid="report-error" className="bg-[rgba(242,92,105,0.10)] border border-[rgba(242,92,105,0.25)] rounded-[10px] px-3.5 py-2.5 font-mono text-[11px] text-[#F25C69]">
                  {error}
                </div>
              )}
              {loading && progress && (
                <div className="bg-[rgba(233,196,106,0.08)] border border-[rgba(233,196,106,0.22)] rounded-[10px] px-3.5 py-2.5 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#E9C46A] animate-pulse" />
                  <span className="font-mono text-[11px] text-[#E9C46A]">{progress}</span>
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-[rgba(255,255,255,0.06)] px-7 py-4 flex flex-col sm:flex-row items-center sm:items-center sm:justify-between gap-3 bg-[#0A0C13]">
            <div className="text-[10px] font-mono text-[#3D4E6A]">
              {store.filteredData.length.toLocaleString()} rows · {store.columns.all.length} columns
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => !loading && onClose()}
                disabled={loading}
                className="text-[12px] text-[#8A9BB5] hover:text-[#F0EDE8] px-4 py-2 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                data-testid="report-generate-btn"
                onClick={generate}
                disabled={loading}
                className="px-5 py-2.5 rounded-[10px] text-[12px] font-bold tracking-wide text-[#07080C] disabled:opacity-50 transition-transform hover:translate-y-[-1px]"
                style={{
                  fontFamily: 'Syne, system-ui',
                  background: 'linear-gradient(135deg, #E9C46A, #F4A261)',
                }}
              >
                {loading ? 'Generating…' : 'Generate Report ✦'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <style jsx>{`
        .dvs-input {
          width: 100%;
          background: #131728;
          border: 1px solid rgba(255, 255, 255, 0.07);
          border-radius: 10px;
          padding: 10px 12px;
          font-size: 12.5px;
          color: #F0EDE8;
          outline: none;
          transition: border-color 0.15s, background 0.15s;
          font-family: 'Epilogue', system-ui;
        }
        .dvs-input:focus {
          border-color: rgba(233, 196, 106, 0.45);
          background: #161B30;
        }
        .dvs-input::placeholder {
          color: #3D4E6A;
        }
      `}</style>
    </>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block font-mono text-[9px] tracking-[0.16em] uppercase text-[#3D4E6A] mb-1.5">
        {label}
      </label>
      {children}
    </div>
  )
}
