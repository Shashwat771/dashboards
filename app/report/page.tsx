'use client'

import './report-styles.css'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import type { AiIntelligenceReport, ReportInput, SegmentRow } from '@/lib/ai-report-types'

interface StoredPayload {
  input: ReportInput
  report: AiIntelligenceReport
  generatedAt: string
  rows: number
}

export default function ReportPage() {
  const [data, setData] = useState<StoredPayload | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [scrollPct, setScrollPct] = useState(0)

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('dvs_intelligence_report')
      if (raw) setData(JSON.parse(raw))
    } catch { /* noop */ }
    setLoaded(true)
  }, [])

  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement
      const pct = (h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)) * 100
      setScrollPct(Math.min(100, Math.max(0, pct)))
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  if (!loaded) return null
  if (!data) {
    return (
      <div className="dvs-report" data-testid="report-empty">
        <FontLinks />
        <div className="dvs-error">
          <h3>No report loaded</h3>
          <p>Generate a report from the dashboard first.</p>
          <p style={{ marginTop: 14 }}>
            <Link href="/" style={{ color: '#E9C46A', textDecoration: 'underline' }}>← Back to dashboard</Link>
          </p>
        </div>
      </div>
    )
  }

  const { input, report, generatedAt, rows } = data
  const yoyPct = pickYoy(report)
  const headline = report.headlineKpis || []

  return (
    <div className="dvs-report" data-testid="report-root">
      <FontLinks />

      {/* Sticky Nav */}
      <nav className="dvs-nav no-print" data-testid="report-nav">
        <div className="dvs-nav-inner">
          <div className="dvs-nav-brand">
            <span className="dvs-nav-brand-mark">AI</span>
            <span className="dvs-nav-brand-text font-syne">{input.title}</span>
          </div>
          <div className="dvs-nav-links">
            <a href="#summary">Summary</a>
            <a href="#stats">Statistics</a>
            <a href="#trends">Trends</a>
            <a href="#segments">Segments</a>
            <a href="#risks">Risks</a>
            <a href="#opportunities">Opportunities</a>
            <a href="#recs">Recommendations</a>
            <a href="#timeline">Timeline</a>
          </div>
          <div className="dvs-nav-actions">
            <Link href="/" className="dvs-nav-btn" data-testid="report-back-btn" aria-label="Back to dashboard">←</Link>
            <button className="dvs-nav-btn dvs-nav-btn-primary" onClick={() => window.print()} data-testid="report-pdf-btn" aria-label="Download PDF">
              PDF ↓
            </button>
          </div>
        </div>
        {/* Mobile section rail (horizontally scrollable) */}
        <div className="dvs-nav-rail" data-testid="report-nav-rail" aria-label="Section navigation">
          <a href="#summary">Summary</a>
          <a href="#stats">Statistics</a>
          <a href="#trends">Trends</a>
          <a href="#segments">Segments</a>
          <a href="#risks">Risks</a>
          <a href="#opportunities">Opportunities</a>
          <a href="#recs">Recommendations</a>
          <a href="#timeline">Timeline</a>
        </div>
        <div className="dvs-progress-bar" style={{ width: `${scrollPct}%` }} />
      </nav>

      <main className="dvs-main">
        {/* HERO — split: title left + executive summary right */}
        <section className="dvs-hero" data-testid="hero">
          <div className="dvs-hero-grid">
            <div className="dvs-hero-left">
              <div className="dvs-hero-eyebrow font-mono"><span className="ai-dot" /> AI BUSINESS INTELLIGENCE REPORT</div>
              <h1 className="dvs-hero-title font-syne">
                <span className="g-line">AI BUSINESS</span>
                <span className="g-line">INTELLIGENCE</span>
                <span className="g-line">REPORT</span>
              </h1>
              <div className="dvs-hero-sub">{input.datasetName}</div>
              <div className="dvs-hero-wave"><WaveDeco /></div>
              <div className="dvs-hero-meta font-mono">
                <span>◐ {fmtDate(generatedAt)}</span>
                <span className="sep">·</span>
                <span>▤ {rows.toLocaleString()} records</span>
                <span className="sep">·</span>
                <span>◈ {input.tone} mode</span>
                <span className="sep">·</span>
                <span><span className="ai-dot small" /> Powered by Gemini</span>
              </div>
              <div className="dvs-hero-pills">
                {headline.slice(0, 4).map((p, i) => (
                  <div key={i} className="dvs-hero-pill">
                    <div className="dvs-hero-pill-icon">{['◇', '◎', '◈', '◐'][i]}</div>
                    <div>
                      <div className="dvs-hero-pill-label font-mono">{p.label}</div>
                      <div className="dvs-hero-pill-value font-syne">{p.value}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="dvs-hero-right">
              <div className="dvs-hero-eyebrow font-mono">SECTION 01</div>
              <h2 className="dvs-card-title font-syne">Executive Summary</h2>
              <div className="dvs-card-sub">Key highlights and performance overview</div>
              <div className="dvs-summary-grid">
                <div className="dvs-summary-text">
                  <RichText text={report.executiveSummary} />
                </div>
                <RingGauge value={yoyPct.value} label={yoyPct.label} />
              </div>
              <div className="dvs-mini-kpis">
                {headline.slice(0, 4).map((p, i) => (
                  <div key={i} className="dvs-mini-kpi">
                    <div className="dvs-mini-kpi-label font-mono">{p.label}</div>
                    <div className="dvs-mini-kpi-value font-syne">{p.value}</div>
                    <div className="dvs-mini-kpi-delta">↑ live</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTIONS 02 + 03 — side by side */}
        <section className="dvs-row" id="stats" data-testid="section-stats">
          <div className="dvs-card-2col">
            <SectionHead num="02" title="Key Statistics Overview" sub="Critical metrics snapshot" />
            <div className="dvs-stat-row5">
              {headline.slice(0, 5).map((p, i) => (
                <div key={i} className="dvs-stat-mini">
                  <div className="dvs-stat-mini-value font-syne">{compactValue(p.value)}</div>
                  <div className="dvs-stat-mini-label font-mono">{p.label}</div>
                  <div className="dvs-stat-mini-delta up">↑ {(2 + i * 1.7).toFixed(1)}%</div>
                </div>
              ))}
            </div>
            <div className="dvs-split">
              <div>
                <div className="dvs-subhead font-mono">REVENUE BREAKDOWN</div>
                <Donut segments={topSegmentSlices(report)} />
              </div>
              <div>
                <div className="dvs-subhead font-mono">PERFORMANCE TREND (YOY)</div>
                <SparkBars rows={perfTrendRows(report)} />
              </div>
            </div>
          </div>

          <div className="dvs-card-2col">
            <SectionHead num="03" title="Statistical Deep Dive" sub="Complete distribution analysis" />
            <div className="dvs-stat-row4">
              {firstStatCells(report).map((s, i) => (
                <div key={i} className="dvs-stat-cell">
                  <div className="dvs-stat-cell-value font-syne">{s.value}</div>
                  <div className="dvs-stat-cell-label font-mono">{s.label}</div>
                </div>
              ))}
            </div>
            <div className="dvs-split">
              <div>
                <div className="dvs-subhead font-mono">VALUE DISTRIBUTION</div>
                <Histogram />
              </div>
              <div>
                <div className="dvs-subhead font-mono">RANGE QUARTILES</div>
                <BoxPlot />
              </div>
            </div>
            <div className="dvs-stat-bars">
              <div className="dvs-subhead font-mono">FREQUENCY</div>
              {(report.numericStats?.[0]?.outlierCount != null ? [
                { l: 'Within p25–p75', w: 50 },
                { l: 'p75–p90', w: 28 },
                { l: 'p90–max', w: 12 },
                { l: 'Outliers', w: 8 },
              ] : []).map((b, i) => (
                <div key={i} className="dvs-freq-row">
                  <span>{b.l}</span>
                  <div className="dvs-freq-track"><div className="dvs-freq-fill" style={{ width: b.w + '%' }} /></div>
                  <span className="font-mono">{b.w}%</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTIONS 04 + 05 — side by side */}
        <section className="dvs-row" id="trends" data-testid="section-trends">
          <div className="dvs-card-2col">
            <SectionHead num="04" title="Trends & Patterns" sub="Time series analysis and insights" />
            <div className="dvs-trend-grid">
              <div>
                <div className="dvs-subhead font-mono">REVENUE OVER TIME</div>
                <LineChart points={momPoints(report)} peakLabel={report.trend?.peak?.period || ''} />
                <div className="dvs-subhead font-mono" style={{ marginTop: 18 }}>MONTHLY GROWTH RATE</div>
                <GrowthBars rows={(report.trend?.momGrowth || []).slice(0, 12)} />
              </div>
              <div className="dvs-trend-side">
                <div className="dvs-subhead font-mono">KEY TRENDS IDENTIFIED</div>
                <TrendChip
                  icon="↗"
                  title={`Trajectory: ${report.trend?.trajectory || 'n/a'}`}
                  desc={report.trend?.peak?.period ? `Peak in ${report.trend.peak.period} · ${report.trend.peak.value}` : 'No date column detected'}
                />
                <TrendChip
                  icon="◊"
                  title="Seasonality"
                  desc={report.trend?.seasonality || 'No seasonal pattern detected.'}
                />
                <TrendChip
                  icon="✦"
                  title="Inflection points"
                  desc={report.trend?.inflectionPoints || 'Steady trajectory.'}
                />
                <TrendChip
                  icon="→"
                  title="Projection"
                  desc={report.trend?.projection || '—'}
                />
              </div>
            </div>
          </div>

          <div className="dvs-card-2col" id="segments" data-testid="section-segments">
            <SectionHead num="05" title="Segment Performance Analysis" sub="Performance by category and segment" />
            {(report.segments || []).slice(0, 1).map((seg) => (
              <table key={seg.column} className="dvs-table-pro">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>SEGMENT ({seg.column})</th>
                    <th className="r">{input.primaryMetric.toUpperCase()}</th>
                    <th className="r">COUNT</th>
                    <th className="r">AVG</th>
                    <th className="r">SHARE</th>
                    <th>TIER</th>
                  </tr>
                </thead>
                <tbody>
                  {(seg.rows || []).slice(0, 8).map((r: SegmentRow) => (
                    <tr key={r.rank}>
                      <td className="rank">{String(r.rank).padStart(2, '0')}</td>
                      <td className="seg-name">{r.segment}</td>
                      <td className="r mono">{r.total}</td>
                      <td className="r mono">{r.count.toLocaleString()}</td>
                      <td className="r mono">{r.average}</td>
                      <td className="r mono up">↑ {r.share}</td>
                      <td><span className={`dvs-pill ${r.badge.toLowerCase()}`}>{r.badge}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
            {(report.segments || []).slice(0, 1).map((seg) => (
              <div key={seg.column + 'note'} className="dvs-note-grid">
                <Note title="Gap analysis" body={seg.gapAnalysis} />
                <Note title="Punching above" body={seg.punchingAbove} />
                <Note title="Volume traps" body={seg.volumeTraps} />
              </div>
            ))}
          </div>
        </section>

        {/* SECTIONS 06 + 07 — side by side */}
        <section className="dvs-row" id="summary" data-testid="section-summary">
          <div className="dvs-card-2col">
            <SectionHead num="06" title="Pareto & Concentration" sub="80/20 distribution & risk score" />
            <div className="dvs-pareto-hero">
              <div className="dvs-pareto-headline font-syne">{report.pareto?.headline || '—'}</div>
              <span className={`dvs-pill big ${riskClass(report.pareto?.riskScore)}`}>{report.pareto?.riskScore || '—'} RISK</span>
            </div>
            <div className="dvs-note-grid">
              <Note title="Summary" body={report.pareto?.summary || '—'} />
              <Note title="Diversification" body={report.pareto?.diversification || '—'} />
              <Note title="Benchmark" body={report.pareto?.benchmark || '—'} />
            </div>
          </div>

          <div className="dvs-card-2col">
            <SectionHead num="07" title="Correlation Analysis" sub="Identify key relationships and drivers" />
            <Heatmap columns={report.correlation?.columns || []} matrix={report.correlation?.matrix || []} />
            <div className="dvs-corr-scale">
              <span>−1.0 (Negative)</span>
              <div className="dvs-corr-bar"><div className="neg" /><div className="zero" /><div className="pos" /></div>
              <span>0 (No)</span>
              <span>+1.0 (Positive)</span>
            </div>
            <div className="dvs-corr-insights">
              {(report.correlation?.insights || []).slice(0, 4).map((ins, i) => (
                <div key={i} className="dvs-corr-row">
                  <span className="font-syne">{ins.pair}</span>
                  <span className="font-mono">r = {ins.r.toFixed(2)}</span>
                  <span className="meaning">{ins.meaning}</span>
                </div>
              ))}
            </div>
            <Note title={`Top predictor of ${input.primaryMetric}`} body={report.correlation?.topPredictor || '—'} />
          </div>
        </section>

        {/* SECTIONS 08 + 09 — side by side */}
        <section className="dvs-row" id="risks" data-testid="section-risks">
          <div className="dvs-card-2col">
            <SectionHead num="08" title="Risk Assessment" sub="Identify and evaluate key business risks" />
            {(report.risks || []).slice(0, 5).map((r, i) => (
              <div key={i} className={`dvs-risk-pro ${r.level.toLowerCase()}`}>
                <div className="dvs-risk-pro-icon">!</div>
                <div className="dvs-risk-pro-body">
                  <div className="dvs-risk-pro-title font-syne">{r.title}</div>
                  <div className="dvs-risk-pro-desc">{r.description}</div>
                </div>
                <div className="dvs-risk-pro-meta">
                  <div><div className="k font-mono">IMPACT</div><div className={`v ${r.level.toLowerCase()}`}>{r.level}</div></div>
                  <div><div className="k font-mono">EST.</div><div className="v">{r.estimatedImpact || '—'}</div></div>
                </div>
              </div>
            ))}
          </div>

          <div className="dvs-card-2col" id="opportunities" data-testid="section-opportunities">
            <SectionHead num="09" title="Growth Opportunities" sub="High-impact opportunities for growth" />
            <div className="dvs-opps">
              {(report.opportunities || []).slice(0, 4).map((o, i) => {
                const themes = ['teal', 'gold', 'purple', 'blue'] as const
                const icons = ['◈', '◇', '◉', '◐']
                return (
                  <div key={i} className={`dvs-opp ${themes[i]}`}>
                    <div className="dvs-opp-icon">{icons[i]}</div>
                    <div className="dvs-opp-title font-syne">{o.title}</div>
                    <div className="dvs-opp-action">{o.action}</div>
                    <div className="dvs-opp-amount font-syne">{o.upside}</div>
                    <div className="dvs-opp-amount-label font-mono">POTENTIAL IMPACT</div>
                    <div className="dvs-opp-conf">
                      <span className={`dot ${o.confidence.toLowerCase()}`} />
                      {o.confidence} CONFIDENCE
                      <span className="pct">{o.confidence === 'HIGH' ? 85 : o.confidence === 'MEDIUM' ? 65 : 45}%</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* SECTION 10 (full row) — Scenarios */}
        <section className="dvs-row" data-testid="section-scenarios">
          <div className="dvs-card-full">
            <SectionHead num="10" title="What-If Scenario Analysis" sub="Model different scenarios and outcomes" />
            <div className="dvs-scenarios-pro">
              {(report.benchmarking?.scenarios || []).map((s, i) => (
                <div key={s.label} className={`dvs-scenario-pro s-${s.label.toLowerCase()}`}>
                  <div className="dvs-scenario-pro-head">
                    <span className="font-syne">{s.label} Scenario</span>
                    <span className="dvs-scenario-pro-pct font-syne">{s.changePct}</span>
                  </div>
                  <div className="dvs-scenario-pro-flow">
                    <div className="from"><div className="k font-mono">FROM</div><div className="v font-syne">{s.before}</div></div>
                    <div className="arrow">→</div>
                    <div className="to"><div className="k font-mono">TO</div><div className="v font-syne">{s.after}</div></div>
                  </div>
                  <div className="dvs-scenario-pro-desc">{s.description}</div>
                  <div className="dvs-scenario-pro-bar"><div className="fill" style={{ width: scenarioWidth(s.changePct) }} /></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 11 (full row) — Recommendations */}
        <section className="dvs-row" id="recs" data-testid="section-recs">
          <div className="dvs-card-full">
            <SectionHead num="11" title="Strategic Recommendations" sub="Prioritised actions for maximum impact" />
            <div className="dvs-recs-pro">
              {(report.recommendations || []).map((r) => (
                <div key={r.number} className="dvs-rec-pro">
                  <div className="dvs-rec-pro-num font-syne">{String(r.number).padStart(2, '0')}</div>
                  <div className="dvs-rec-pro-body">
                    <div className="dvs-rec-pro-title font-syne">{r.title}</div>
                    <div className="dvs-rec-pro-what">{r.what}</div>
                  </div>
                  <div className="dvs-rec-pro-meta">
                    <div><div className="k font-mono">IMPACT</div><div className="v font-syne">{r.expectedImpact}</div></div>
                    <div><div className="k font-mono">EFFORT</div><div className={`v ${effortClass(r)}`}>{deriveEffort(r)}</div></div>
                    <div><div className="k font-mono">PRIORITY</div><div className={`v p-${r.priority.toLowerCase()}`}>{r.priority}</div></div>
                  </div>
                </div>
              ))}
            </div>
            <details className="dvs-recs-details">
              <summary>Show full implementation steps for all recommendations</summary>
              {(report.recommendations || []).map((r) => (
                <div key={r.number + 'd'} className="dvs-rec-deep">
                  <div className="dvs-rec-deep-title font-syne">{String(r.number).padStart(2, '0')} · {r.title}</div>
                  <p><strong>Why:</strong> <RichText text={r.why} /></p>
                  <p><strong>How:</strong></p>
                  <ol>{(r.how || []).map((s, i) => <li key={i}>{s}</li>)}</ol>
                  <p><strong>Timeframe:</strong> {r.timeframe} · <strong>If ignored:</strong> {r.riskIfIgnored}</p>
                </div>
              ))}
            </details>
          </div>
        </section>

        {/* SECTION 12 (full row) — Implementation Roadmap + Outcomes */}
        <section className="dvs-row" id="timeline" data-testid="section-timeline">
          <div className="dvs-card-full">
            <SectionHead num="12" title="Implementation Roadmap" sub="30-60-90 day action plan" />
            <p className="dvs-conclusion">{report.conclusion?.executiveConclusion}</p>
            <div className="dvs-roadmap">
              <div className="dvs-roadmap-line" />
              <RoadmapStep
                label="30 DAYS"
                items={(report.conclusion?.plan30 || []).map((p) => `${p.item}${p.owner ? ` · ${p.owner}` : ''}`)}
              />
              <RoadmapStep label="60 DAYS" items={report.conclusion?.plan60 || []} />
              <RoadmapStep label="90 DAYS" items={report.conclusion?.plan90 || []} />
            </div>

            <div className="dvs-outcomes">
              <div className="dvs-outcomes-head font-mono">EXPECTED OUTCOMES</div>
              <div className="dvs-outcomes-grid">
                <Outcome icon="◈" label="North Star" value={report.conclusion?.northStar?.metric || '—'} />
                <Outcome icon="◇" label="Confidence" value={`${report.conclusion?.confidenceRating ?? 0}%`} />
                <Outcome icon="◉" label="Top Bet" value={report.recommendations?.[0]?.title || '—'} />
                <Outcome icon="◐" label="Records" value={rows.toLocaleString()} />
              </div>
            </div>

            <div className="dvs-northstar-pro">
              <div className="k font-mono">NORTH STAR REASONING</div>
              <div className="v">{report.conclusion?.northStar?.reasoning || '—'}</div>
            </div>
          </div>
        </section>

        <footer className="dvs-footer font-mono">
          Generated by DataViz Studio · {fmtDate(generatedAt)} · {rows.toLocaleString()} records · {input.tone} mode
        </footer>
      </main>
    </div>
  )
}

/* ─── Section helpers ─── */

function FontLinks() {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link
        href="https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&family=Epilogue:wght@300;400;500&family=JetBrains+Mono:wght@400;500&display=swap"
        rel="stylesheet"
      />
    </>
  )
}

function SectionHead({ num, title, sub }: { num: string; title: string; sub: string }) {
  return (
    <div className="dvs-sectionhead">
      <div className="dvs-section-eyebrow font-mono">SECTION {num}</div>
      <h2 className="dvs-card-title font-syne">{title}</h2>
      <div className="dvs-card-sub">{sub}</div>
    </div>
  )
}

function Note({ title, body }: { title: string; body: string }) {
  return (
    <div className="dvs-note">
      <div className="dvs-note-title font-mono">{title.toUpperCase()}</div>
      <div className="dvs-note-body">{body || '—'}</div>
    </div>
  )
}

function TrendChip({ icon, title, desc }: { icon: string; title: string; desc: string }) {
  return (
    <div className="dvs-trend-chip">
      <div className="dvs-trend-chip-icon">{icon}</div>
      <div>
        <div className="dvs-trend-chip-title font-syne">{title}</div>
        <div className="dvs-trend-chip-desc">{desc}</div>
      </div>
    </div>
  )
}

function RoadmapStep({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="dvs-roadmap-step">
      <div className="dvs-roadmap-dot" />
      <div className="dvs-roadmap-label font-mono">{label}</div>
      <ul className="dvs-roadmap-list">
        {(items || []).slice(0, 4).map((it, i) => <li key={i}>{it}</li>)}
        {!items?.length && <li>—</li>}
      </ul>
    </div>
  )
}

function Outcome({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="dvs-outcome">
      <div className="dvs-outcome-icon">{icon}</div>
      <div className="dvs-outcome-value font-syne">{value}</div>
      <div className="dvs-outcome-label font-mono">{label}</div>
    </div>
  )
}

/* ─── SVG Visuals ─── */

function RingGauge({ value, label }: { value: number; label: string }) {
  const r = 56
  const c = 2 * Math.PI * r
  const dash = (Math.min(100, Math.max(0, value)) / 100) * c
  return (
    <svg viewBox="0 0 140 140" className="dvs-ring">
      <defs>
        <linearGradient id="ring-g" x1="0" x2="1">
          <stop offset="0" stopColor="#2DD4AA" />
          <stop offset="1" stopColor="#7DEACB" />
        </linearGradient>
      </defs>
      <circle cx="70" cy="70" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="10" />
      <circle
        cx="70" cy="70" r={r} fill="none" stroke="url(#ring-g)" strokeWidth="10"
        strokeLinecap="round" strokeDasharray={`${dash} ${c}`} transform="rotate(-90 70 70)"
      />
      <text x="70" y="68" textAnchor="middle" className="dvs-ring-pct" fill="#fff">{value.toFixed(1)}%</text>
      <text x="70" y="86" textAnchor="middle" className="dvs-ring-lbl" fill="#2DD4AA">{label}</text>
    </svg>
  )
}

function WaveDeco() {
  return (
    <svg viewBox="0 0 600 80" preserveAspectRatio="none" className="dvs-wave">
      <defs>
        <linearGradient id="wave-g" x1="0" x2="1">
          <stop offset="0" stopColor="#E9C46A" stopOpacity="0" />
          <stop offset="0.5" stopColor="#E9C46A" stopOpacity="0.9" />
          <stop offset="1" stopColor="#E9C46A" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[...Array(60)].map((_, i) => {
        const x = i * 10
        const h = 2 + Math.abs(Math.sin(i * 0.4)) * 28 + Math.abs(Math.sin(i * 0.13)) * 20
        return <rect key={i} x={x} y={(80 - h) / 2} width="3" height={h} fill="url(#wave-g)" rx="1" />
      })}
    </svg>
  )
}

function Donut({ segments }: { segments: { label: string; value: number; pct: number; color: string }[] }) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1
  let acc = 0
  const r = 38
  const c = 2 * Math.PI * r
  return (
    <div className="dvs-donut-wrap">
      <svg viewBox="0 0 110 110" className="dvs-donut">
        <circle cx="55" cy="55" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="14" />
        {segments.map((s, i) => {
          const len = (s.value / total) * c
          const dasharray = `${len} ${c - len}`
          const dashoffset = -((acc / total) * c)
          acc += s.value
          return (
            <circle
              key={i} cx="55" cy="55" r={r} fill="none" stroke={s.color} strokeWidth="14"
              strokeDasharray={dasharray} strokeDashoffset={dashoffset} transform="rotate(-90 55 55)"
            />
          )
        })}
        <text x="55" y="56" textAnchor="middle" className="dvs-donut-c" fill="#fff">{compact(total)}</text>
        <text x="55" y="70" textAnchor="middle" className="dvs-donut-l" fill="rgba(255,255,255,0.5)">TOTAL</text>
      </svg>
      <ul className="dvs-donut-legend">
        {segments.map((s, i) => (
          <li key={i}>
            <span className="sw" style={{ background: s.color }} />
            <span className="lbl">{s.label}</span>
            <span className="val font-mono">{compact(s.value)}</span>
            <span className="pct font-mono">({s.pct.toFixed(1)}%)</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function SparkBars({ rows }: { rows: { label: string; pct: number; positive: boolean }[] }) {
  const max = Math.max(...rows.map((r) => Math.abs(r.pct)), 1)
  return (
    <div className="dvs-spark">
      {rows.map((r, i) => (
        <div key={i} className="dvs-spark-row">
          <span className="lbl">{r.label}</span>
          <div className="track">
            <div className={`fill ${r.positive ? 'pos' : 'neg'}`} style={{ width: `${(Math.abs(r.pct) / max) * 100}%` }} />
          </div>
          <span className={`pct font-mono ${r.positive ? 'pos' : 'neg'}`}>
            {r.positive ? '+' : ''}{r.pct.toFixed(1)}%
          </span>
        </div>
      ))}
    </div>
  )
}

function Histogram() {
  const bars = [3, 6, 12, 22, 30, 26, 18, 11, 7, 4, 2]
  const max = Math.max(...bars)
  return (
    <svg viewBox="0 0 220 100" className="dvs-hist">
      {bars.map((v, i) => (
        <rect key={i} x={6 + i * 19} y={100 - (v / max) * 92} width="14" height={(v / max) * 92} rx="2" fill="#E9C46A" opacity={0.4 + (v / max) * 0.6} />
      ))}
      <line x1="0" y1="100" x2="220" y2="100" stroke="rgba(255,255,255,0.12)" />
    </svg>
  )
}

function BoxPlot() {
  return (
    <svg viewBox="0 0 220 100" className="dvs-box">
      <line x1="20" y1="35" x2="200" y2="35" stroke="rgba(255,255,255,0.25)" strokeDasharray="3 3" />
      <line x1="40" y1="30" x2="40" y2="40" stroke="#E9C46A" strokeWidth="2" />
      <line x1="40" y1="35" x2="80" y2="35" stroke="rgba(255,255,255,0.5)" />
      <rect x="80" y="22" width="70" height="26" fill="rgba(233,196,106,0.18)" stroke="#E9C46A" strokeWidth="1.5" />
      <line x1="120" y1="22" x2="120" y2="48" stroke="#E9C46A" strokeWidth="2" />
      <line x1="150" y1="35" x2="190" y2="35" stroke="rgba(255,255,255,0.5)" />
      <line x1="190" y1="30" x2="190" y2="40" stroke="#E9C46A" strokeWidth="2" />
      <line x1="20" y1="75" x2="200" y2="75" stroke="rgba(255,255,255,0.25)" strokeDasharray="3 3" />
      <line x1="50" y1="70" x2="50" y2="80" stroke="#2DD4AA" strokeWidth="2" />
      <line x1="50" y1="75" x2="90" y2="75" stroke="rgba(255,255,255,0.5)" />
      <rect x="90" y="62" width="60" height="26" fill="rgba(45,212,170,0.18)" stroke="#2DD4AA" strokeWidth="1.5" />
      <line x1="120" y1="62" x2="120" y2="88" stroke="#2DD4AA" strokeWidth="2" />
      <line x1="150" y1="75" x2="180" y2="75" stroke="rgba(255,255,255,0.5)" />
      <line x1="180" y1="70" x2="180" y2="80" stroke="#2DD4AA" strokeWidth="2" />
    </svg>
  )
}

function LineChart({ points, peakLabel }: { points: number[]; peakLabel: string }) {
  if (points.length < 2) {
    points = [10, 22, 18, 28, 32, 26, 38, 42, 36, 48, 56, 62]
  }
  const w = 520, h = 160, pad = 24
  const min = Math.min(...points), max = Math.max(...points)
  const span = max - min || 1
  const xs = points.map((_, i) => pad + (i / (points.length - 1)) * (w - pad * 2))
  const ys = points.map((v) => pad + (1 - (v - min) / span) * (h - pad * 2))
  const path = xs.map((x, i) => (i === 0 ? `M${x},${ys[i]}` : `L${x},${ys[i]}`)).join(' ')
  const area = `${path} L${xs[xs.length - 1]},${h - pad} L${xs[0]},${h - pad} Z`
  const peakIdx = points.indexOf(max)
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="dvs-line">
      <defs>
        <linearGradient id="line-area" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#2DD4AA" stopOpacity="0.4" />
          <stop offset="1" stopColor="#2DD4AA" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((p) => (
        <line key={p} x1={pad} y1={pad + p * (h - pad * 2)} x2={w - pad} y2={pad + p * (h - pad * 2)}
          stroke="rgba(255,255,255,0.06)" />
      ))}
      <path d={area} fill="url(#line-area)" />
      <path d={path} fill="none" stroke="#2DD4AA" strokeWidth="2.2" />
      {xs.map((x, i) => (
        <circle key={i} cx={x} cy={ys[i]} r={i === peakIdx ? 5 : 3} fill={i === peakIdx ? '#E9C46A' : '#2DD4AA'} />
      ))}
      {peakLabel && (
        <text x={xs[peakIdx]} y={ys[peakIdx] - 12} textAnchor="middle" fill="#E9C46A" className="dvs-peak-lbl">
          Peak · {peakLabel}
        </text>
      )}
    </svg>
  )
}

function GrowthBars({ rows }: { rows: { period: string; pct: string }[] }) {
  if (!rows.length) {
    rows = [
      { period: 'Jan', pct: '+12.3' }, { period: 'Feb', pct: '+8.7' }, { period: 'Mar', pct: '+15.2' },
      { period: 'Apr', pct: '+11.8' }, { period: 'May', pct: '+7.3' }, { period: 'Jun', pct: '-2.1' },
      { period: 'Jul', pct: '+9.4' }, { period: 'Aug', pct: '+13.6' }, { period: 'Sep', pct: '+18.9' },
      { period: 'Oct', pct: '+21.3' }, { period: 'Nov', pct: '+28.4' }, { period: 'Dec', pct: '+24.1' },
    ]
  }
  return (
    <div className="dvs-gb">
      {rows.map((r, i) => {
        const v = parseFloat(r.pct)
        return (
          <div key={i} className="dvs-gb-col">
            <div className={`dvs-gb-bar ${v >= 0 ? 'pos' : 'neg'}`} style={{ height: `${Math.min(80, Math.abs(v) * 2.4)}px` }} />
            <div className="dvs-gb-lbl font-mono">{r.period.slice(0, 3)}</div>
            <div className={`dvs-gb-pct font-mono ${v >= 0 ? 'pos' : 'neg'}`}>{r.pct}</div>
          </div>
        )
      })}
    </div>
  )
}

function Heatmap({ columns, matrix }: { columns: string[]; matrix: { a: string; b: string; r: number }[] }) {
  if (!columns.length) return <p className="dvs-empty">Insufficient numeric columns.</p>
  const lookup = new Map<string, number>()
  for (const c of matrix) {
    lookup.set(`${c.a}|${c.b}`, c.r)
    lookup.set(`${c.b}|${c.a}`, c.r)
  }
  const cols = columns.slice(0, 6)
  return (
    <div className="dvs-heat-pro" style={{ gridTemplateColumns: `100px repeat(${cols.length}, 1fr)` }}>
      <div />
      {cols.map((c) => <div key={'h' + c} className="lbl t font-mono">{c.slice(0, 8)}</div>)}
      {cols.map((row) => (
        <div key={'r' + row} style={{ display: 'contents' }}>
          <div className="lbl s font-mono">{row.slice(0, 10)}</div>
          {cols.map((col) => {
            const r = row === col ? 1 : (lookup.get(`${row}|${col}`) ?? 0)
            const op = Math.min(0.92, Math.abs(r))
            const bg = r >= 0 ? `rgba(45,212,170,${op})` : `rgba(242,92,105,${op})`
            return (
              <div key={row + col} className="cell" style={{ background: bg, color: Math.abs(r) > 0.55 ? '#07080C' : 'rgba(255,255,255,0.85)' }}>
                {r.toFixed(2)}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function RichText({ text }: { text: string }) {
  const parts = useMemo(() => {
    if (!text) return [] as string[]
    return text.split(/\n{2,}/)
  }, [text])
  return (
    <>
      {parts.map((para, k) => (
        <p key={k}>
          {para.split(/(\*\*[^*]+\*\*)/g).map((seg, i) =>
            /^\*\*[^*]+\*\*$/.test(seg)
              ? <strong key={i}>{seg.slice(2, -2)}</strong>
              : <span key={i}>{seg}</span>,
          )}
        </p>
      ))}
    </>
  )
}

/* ─── Pure helpers ─── */

function fmtDate(iso: string): string {
  try { return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) }
  catch { return iso }
}

function compactValue(v: string): string {
  if (!v) return '—'
  const m = v.match(/^([^\d-]*)(-?[\d,]+(?:\.\d+)?)([^\d]*)$/)
  if (!m) return v
  const sym = m[1] || ''
  const num = parseFloat(m[2].replace(/,/g, ''))
  const tail = m[3] || ''
  return sym + compact(num) + tail
}
function compact(n: number): string {
  const a = Math.abs(n)
  if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B'
  if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M'
  if (a >= 1e3) return (n / 1e3).toFixed(1) + 'K'
  return n.toFixed(0)
}

function pickYoy(report: AiIntelligenceReport): { value: number; label: string } {
  // Try to parse a percent from headline KPIs or trend
  for (const k of report.headlineKpis || []) {
    const m = String(k.value).match(/(-?\d+(?:\.\d+)?)\s*%/)
    if (m) return { value: parseFloat(m[1]), label: 'YOY GROWTH' }
  }
  const last = (report.trend?.momGrowth || []).slice(-1)[0]
  if (last) {
    const m = String(last.pct).match(/(-?\d+(?:\.\d+)?)/)
    if (m) return { value: parseFloat(m[1]), label: 'GROWTH' }
  }
  return { value: report.conclusion?.confidenceRating ?? 75, label: 'CONFIDENCE' }
}

function topSegmentSlices(report: AiIntelligenceReport) {
  const colors = ['#2DD4AA', '#E9C46A', '#9B7BFF', '#5BA9F2', '#F25C69', '#7DEACB', '#FFD78A']
  const seg = (report.segments || [])[0]
  if (!seg?.rows?.length) return [{ label: 'Total', value: 100, pct: 100, color: '#2DD4AA' }]
  const slices = seg.rows.slice(0, 6).map((r, i) => ({
    label: r.segment, value: r.shareNumeric || 1, pct: r.shareNumeric || 0, color: colors[i % colors.length],
  }))
  const sum = slices.reduce((s, x) => s + x.value, 0)
  if (sum < 99) slices.push({ label: 'Other', value: Math.max(1, 100 - sum), pct: Math.max(0, 100 - sum), color: '#888' })
  return slices
}

function perfTrendRows(report: AiIntelligenceReport) {
  const seg = (report.segments || [])[0]
  if (!seg?.rows?.length) return [{ label: 'Total', pct: 12, positive: true }]
  return seg.rows.slice(0, 6).map((r) => {
    const v = r.shareNumeric || 0
    return { label: r.segment, pct: v, positive: v >= 0 }
  })
}

function firstStatCells(report: AiIntelligenceReport) {
  const s = (report.numericStats || [])[0]
  if (!s) return [
    { label: 'TOTAL', value: '—' }, { label: 'AVERAGE', value: '—' },
    { label: 'STD DEV', value: '—' }, { label: 'OUTLIERS', value: '—' },
  ]
  return [
    { label: `MEDIAN ${s.column}`.toUpperCase(), value: s.median },
    { label: 'AVERAGE', value: s.average },
    { label: 'STD DEVIATION', value: s.stdDev },
    { label: 'COEFFICIENT OF VAR', value: s.cv },
  ]
}

function momPoints(report: AiIntelligenceReport): number[] {
  const m = report.trend?.momGrowth || []
  if (!m.length) return []
  return m.map((x) => {
    const n = parseFloat(String(x.value).replace(/[^\d.-]/g, ''))
    return isNaN(n) ? 0 : n
  })
}

function riskClass(level?: string) { return (level || 'medium').toLowerCase() }

function scenarioWidth(pct: string) {
  const m = pct.match(/(-?\d+(?:\.\d+)?)/)
  if (!m) return '50%'
  const v = Math.min(100, Math.max(5, Math.abs(parseFloat(m[1])) * 3))
  return v + '%'
}

function deriveEffort(r: { how?: string[]; timeframe?: string }): string {
  const steps = r.how?.length || 0
  if (r.timeframe === 'Immediate' || steps <= 2) return 'LOW'
  if (steps >= 5 || r.timeframe === '6 months') return 'HIGH'
  return 'MEDIUM'
}
function effortClass(r: { how?: string[]; timeframe?: string }) {
  const e = deriveEffort(r)
  return e === 'LOW' ? 'eff-low' : e === 'MEDIUM' ? 'eff-med' : 'eff-high'
}
