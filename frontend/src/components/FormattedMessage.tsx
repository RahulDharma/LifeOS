import type { ReactNode } from 'react'

interface FormattedMessageProps {
  content: string
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  // Match **bold**, `code`, *italic*, or [label](https://url)
  const tokenRegex =
    /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g

  let lastIndex = 0
  let match: RegExpExecArray | null
  let idx = 0

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }

    const token = match[0]
    const key = `${keyPrefix}-${idx++}`

    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-on-surface">
          {token.slice(2, -2)}
        </strong>,
      )
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded border border-outline-variant/60 bg-surface-container-low px-1.5 py-0.5 font-mono text-xs text-primary"
        >
          {token.slice(1, -1)}
        </code>,
      )
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic text-on-surface-variant">
          {token.slice(1, -1)}
        </em>,
      )
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(token)
      if (linkMatch) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline underline-offset-2 hover:text-primary-container"
          >
            {linkMatch[1]}
          </a>,
        )
      } else {
        nodes.push(token)
      }
    }

    lastIndex = match.index + token.length
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }

  return nodes.length > 0 ? nodes : [text]
}

export function FormattedMessage({ content }: FormattedMessageProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const elements: ReactNode[] = []

  let i = 0
  let blockKey = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    // Skip blank lines
    if (!trimmed) {
      i++
      continue
    }

    // Fenced code block ```
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i++
      }
      i++ // skip closing ```
      elements.push(
        <pre
          key={`code-${blockKey++}`}
          className="overflow-x-auto rounded-lg border border-outline-variant bg-surface-container-low p-3 font-mono text-xs leading-relaxed text-on-surface"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>,
      )
      continue
    }

    // Horizontal rule --- or ***
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      elements.push(<hr key={`hr-${blockKey++}`} className="my-1 border-outline-variant" />)
      i++
      continue
    }

    // Headings # .. ####
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed)
    if (headingMatch) {
      const level = headingMatch[1].length
      const headingText = headingMatch[2]
      const key = `h-${blockKey++}`
      if (level === 1) {
        elements.push(
          <h3 key={key} className="pt-1 font-display text-base font-semibold text-on-surface">
            {renderInline(headingText, key)}
          </h3>,
        )
      } else if (level === 2) {
        elements.push(
          <h4 key={key} className="pt-1 font-display text-[15px] font-semibold text-on-surface">
            {renderInline(headingText, key)}
          </h4>,
        )
      } else {
        elements.push(
          <h5
            key={key}
            className="pt-1 font-display text-sm font-semibold text-on-surface"
          >
            {renderInline(headingText, key)}
          </h5>,
        )
      }
      i++
      continue
    }

    // Blockquote >
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''))
        i++
      }
      const key = `bq-${blockKey++}`
      elements.push(
        <blockquote
          key={key}
          className="rounded-r-lg border-l-2 border-primary/50 bg-surface-container-low px-3 py-2 text-[13px] leading-relaxed text-on-surface-variant"
        >
          {quoteLines.map((ql, qIdx) => (
            <p key={`${key}-${qIdx}`}>{renderInline(ql, `${key}-${qIdx}`)}</p>
          ))}
        </blockquote>,
      )
      continue
    }

    // Unordered list (* or -)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''))
        i++
      }
      const key = `ul-${blockKey++}`
      elements.push(
        <ul key={key} className="space-y-1.5 pl-1 text-[13px] leading-relaxed text-on-surface">
          {items.map((item, idx) => (
            <li key={`${key}-${idx}`} className="flex items-start gap-2">
              <span
                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">{renderInline(item, `${key}-${idx}`)}</span>
            </li>
          ))}
        </ul>,
      )
      continue
    }

    // Ordered list (1. 2. etc.)
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: { num: string; text: string }[] = []
      while (i < lines.length) {
        const m = /^(\d+)[.)]\s+(.+)$/.exec(lines[i].trim())
        if (!m) break
        items.push({ num: m[1], text: m[2] })
        i++
      }
      const key = `ol-${blockKey++}`
      elements.push(
        <ol key={key} className="space-y-1.5 pl-1 text-[13px] leading-relaxed text-on-surface">
          {items.map((item, idx) => (
            <li key={`${key}-${idx}`} className="flex items-start gap-2">
              <span className="mt-0.5 min-w-[1.25rem] shrink-0 font-mono text-xs font-semibold text-primary tabular-nums">
                {item.num}.
              </span>
              <span className="min-w-0 flex-1">{renderInline(item.text, `${key}-${idx}`)}</span>
            </li>
          ))}
        </ol>,
      )
      continue
    }

    // Regular paragraph (collect consecutive plain lines)
    const paraLines: string[] = []
    while (i < lines.length) {
      const cur = lines[i].trim()
      if (
        !cur ||
        cur.startsWith('```') ||
        cur.startsWith('>') ||
        /^(#{1,4})\s+/.test(cur) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(cur) ||
        /^[-*•]\s+/.test(cur) ||
        /^\d+[.)]\s+/.test(cur)
      ) {
        break
      }
      paraLines.push(cur)
      i++
    }
    const key = `p-${blockKey++}`
    elements.push(
      <p key={key} className="text-[13px] leading-relaxed text-on-surface">
        {paraLines.map((pl, pIdx) => (
          <span key={`${key}-${pIdx}`}>
            {pIdx > 0 && <br />}
            {renderInline(pl, `${key}-${pIdx}`)}
          </span>
        ))}
      </p>,
    )
  }

  return <div className="space-y-2.5">{elements}</div>
}
