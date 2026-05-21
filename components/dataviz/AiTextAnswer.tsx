'use client'

import { useMemo, useState, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface AiTextAnswerProps {
  /** Raw markdown answer (already stripped of FOLLOWUP_ markers). */
  answer: string
  /** When true, append a blinking caret at the very end of the rendered output. */
  streaming: boolean
}

const PALETTE = {
  ink: '#111',
  cream: '#f4f4f0',
  blue: '#002fa7',
  lime: '#d1ff36',
  orange: '#ff5c39',
  muted: '#52525b',
}

/** Wrap every numeric occurrence in a brutalist highlight chip. Skips text inside code blocks. */
function highlightNumbers(node: ReactNode): ReactNode {
  if (typeof node === 'string') {
    const re = /\$?[\d,]+(?:\.\d+)?[KMB%]?/g
    const out: ReactNode[] = []
    let lastIdx = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(node)) !== null) {
      const match = m[0]
      // Reject pure punctuation matches like "," or "."
      if (!/\d/.test(match)) continue
      if (m.index > lastIdx) out.push(node.slice(lastIdx, m.index))
      out.push(
        <span
          key={`${m.index}-${match}`}
          data-testid="ai-text-num-chip"
          style={{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 11,
            background: PALETTE.blue,
            color: '#fff',
            padding: '1px 4px',
            margin: '0 1px',
            borderRadius: 0,
            fontWeight: 700,
            letterSpacing: '0.02em',
            display: 'inline-block',
            lineHeight: 1.4,
          }}
        >
          {match}
        </span>
      )
      lastIdx = m.index + match.length
    }
    if (lastIdx === 0) return node
    if (lastIdx < node.length) out.push(node.slice(lastIdx))
    return <>{out}</>
  }
  if (Array.isArray(node)) return node.map((c, i) => <span key={i}>{highlightNumbers(c)}</span>)
  return node
}

/** Walk only string-like children; never descend into <code>/<pre>. */
function processChildren(children: ReactNode): ReactNode {
  if (typeof children === 'string') return highlightNumbers(children)
  if (Array.isArray(children)) {
    return children.map((c, i) => {
      if (typeof c === 'string') return <span key={i}>{highlightNumbers(c)}</span>
      return <span key={i}>{c}</span>
    })
  }
  return children
}

export function AiTextAnswer({ answer, streaming }: AiTextAnswerProps) {
  const [expanded, setExpanded] = useState(false)
  const isLong = answer.length > 600

  // Markdown components: brutalist palette + numeric chips on text-only nodes.
  const components = useMemo(
    () => ({
      h1: ({ children }: any) => (
        <h2
          style={{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 13,
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            color: PALETTE.orange,
            borderBottom: `2px solid ${PALETTE.ink}`,
            paddingBottom: 4,
            margin: '16px 0 8px',
          }}
        >
          {processChildren(children)}
        </h2>
      ),
      h2: ({ children }: any) => (
        <h2
          style={{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 13,
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            color: PALETTE.orange,
            borderBottom: `2px solid ${PALETTE.ink}`,
            paddingBottom: 4,
            margin: '16px 0 8px',
          }}
        >
          {processChildren(children)}
        </h2>
      ),
      h3: ({ children }: any) => (
        <h3
          style={{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 11,
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.14em',
            color: PALETTE.ink,
            margin: '12px 0 4px',
          }}
        >
          {processChildren(children)}
        </h3>
      ),
      p: ({ children }: any) => (
        <p style={{ margin: '8px 0', fontSize: 13, lineHeight: 1.65, color: PALETTE.ink }}>
          {processChildren(children)}
        </p>
      ),
      strong: ({ children }: any) => (
        <strong style={{ color: PALETTE.lime, background: PALETTE.ink, padding: '0 4px', fontWeight: 800 }}>
          {processChildren(children)}
        </strong>
      ),
      em: ({ children }: any) => <em style={{ fontStyle: 'italic', color: PALETTE.muted }}>{processChildren(children)}</em>,
      ul: ({ children }: any) => (
        <ul style={{ listStyle: 'none', paddingLeft: 0, margin: '8px 0' }}>{children}</ul>
      ),
      ol: ({ children }: any) => (
        <ol style={{ paddingLeft: 24, margin: '8px 0', color: PALETTE.ink, fontSize: 13, lineHeight: 1.65 }}>
          {children}
        </ol>
      ),
      li: ({ children, ordered }: any) => (
        <li
          style={{
            display: ordered ? 'list-item' : 'flex',
            alignItems: 'flex-start',
            gap: 8,
            margin: '4px 0',
            fontSize: 13,
            lineHeight: 1.65,
            color: PALETTE.ink,
          }}
        >
          {!ordered && (
            <span
              style={{
                color: PALETTE.muted,
                fontWeight: 800,
                flexShrink: 0,
                fontFamily: 'ui-monospace, monospace',
                fontSize: 12,
              }}
            >
              ▸
            </span>
          )}
          <span style={{ flex: 1 }}>{processChildren(children)}</span>
        </li>
      ),
      blockquote: ({ children }: any) => (
        <blockquote
          style={{
            borderLeft: `4px solid ${PALETTE.blue}`,
            paddingLeft: 12,
            margin: '12px 0',
            fontStyle: 'italic',
            color: PALETTE.muted,
            fontSize: 12.5,
            lineHeight: 1.6,
          }}
        >
          {children}
        </blockquote>
      ),
      code: ({ inline, className, children }: any) => {
        if (inline) {
          return (
            <code
              style={{
                background: PALETTE.ink,
                color: PALETTE.lime,
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                fontSize: 10.5,
                padding: '1px 4px',
                border: `2px solid ${PALETTE.ink}`,
                borderRadius: 0,
              }}
            >
              {children}
            </code>
          )
        }
        return <code className={className}>{children}</code>
      },
      pre: ({ children }: any) => (
        <pre
          style={{
            background: PALETTE.ink,
            color: PALETTE.lime,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 10.5,
            padding: 12,
            border: `2px solid ${PALETTE.ink}`,
            borderRadius: 0,
            overflowX: 'auto',
            margin: '8px 0',
            boxShadow: `3px 3px 0 0 ${PALETTE.muted}`,
          }}
        >
          {children}
        </pre>
      ),
      table: ({ children }: any) => (
        <div style={{ overflowX: 'auto', margin: '12px 0' }}>
          <table
            style={{
              borderCollapse: 'collapse',
              width: '100%',
              border: `2px solid ${PALETTE.ink}`,
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              fontSize: 11,
            }}
          >
            {children}
          </table>
        </div>
      ),
      thead: ({ children }: any) => <thead style={{ background: PALETTE.cream }}>{children}</thead>,
      th: ({ children }: any) => (
        <th
          style={{
            border: `2px solid ${PALETTE.ink}`,
            padding: '6px 8px',
            textAlign: 'left',
            fontWeight: 800,
            textTransform: 'uppercase',
            fontSize: 10,
            letterSpacing: '0.08em',
            color: PALETTE.ink,
          }}
        >
          {processChildren(children)}
        </th>
      ),
      td: ({ children }: any) => (
        <td style={{ border: `2px solid ${PALETTE.ink}`, padding: '6px 8px', color: PALETTE.ink }}>
          {processChildren(children)}
        </td>
      ),
      a: ({ children, href }: any) => (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          style={{ color: PALETTE.blue, textDecoration: 'underline', textUnderlineOffset: 2 }}
        >
          {processChildren(children)}
        </a>
      ),
      hr: () => <hr style={{ border: 0, borderTop: `2px solid ${PALETTE.ink}`, margin: '16px 0' }} />,
    }),
    []
  )

  const collapsed = isLong && !expanded

  return (
    <div
      data-testid="ai-text-answer"
      style={{
        background: PALETTE.cream,
        border: `2px solid ${PALETTE.ink}`,
        boxShadow: `3px 3px 0 0 ${PALETTE.ink}`,
        borderRadius: 0,
        padding: '16px 20px',
        color: PALETTE.ink,
        position: 'relative',
      }}
    >
      <div
        style={{
          maxHeight: collapsed ? 320 : 'none',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components as any}>
          {answer || ''}
        </ReactMarkdown>
        {streaming && (
          <span
            data-testid="ai-text-caret"
            style={{
              display: 'inline-block',
              width: 8,
              height: 14,
              background: PALETTE.lime,
              marginLeft: 2,
              verticalAlign: 'text-bottom',
              animation: 'aitextCaretBlink 1s steps(2, start) infinite',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            }}
          />
        )}
        {collapsed && (
          <div
            aria-hidden
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: 80,
              background: `linear-gradient(to bottom, rgba(244,244,240,0), ${PALETTE.cream})`,
              pointerEvents: 'none',
            }}
          />
        )}
      </div>
      {isLong && !expanded && (
        <button
          data-testid="ai-text-show-full"
          onClick={() => setExpanded(true)}
          style={{
            marginTop: 12,
            background: PALETTE.lime,
            color: PALETTE.ink,
            border: `2px solid ${PALETTE.ink}`,
            boxShadow: `3px 3px 0 0 ${PALETTE.ink}`,
            padding: '6px 12px',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 10,
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.14em',
            cursor: 'pointer',
            borderRadius: 0,
          }}
        >
          ▾ Show full answer
        </button>
      )}
      <style jsx>{`
        @keyframes aitextCaretBlink {
          0%, 50% { opacity: 1; }
          50.01%, 100% { opacity: 0; }
        }
      `}</style>
    </div>
  )
}
