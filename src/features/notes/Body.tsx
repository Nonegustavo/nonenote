import { Check } from 'lucide-react'
import { Fragment, type MouseEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { cx } from '../../components/ui'
import type { Note } from '../../db/types'
import { noteByTitle, parseBody, type Block, type Inline } from './logic'

/**
 * A note's text as it reads (Markdown): headings, lists, checklists (tap to tick), quotes, code, tables,
 * bold, italic, struck and marked words, web addresses, pictures placed in the text and [[links]] to other
 * notes. A link to a note that doesn't exist yet is dashed; tapping it makes the note.
 */
export function Body({
  body,
  notes,
  onToggle,
  onMissingLink,
  onEdit,
  renderMedia,
}: {
  body: string
  notes: Note[]
  onToggle: (line: number) => void
  onMissingLink: (title: string) => void
  /** A tap on the text that isn't on a link or a box: back to writing, with the cursor where it was tapped. */
  onEdit: (at: { x: number; y: number }) => void
  /** A picture, drawing or recording placed in the text (![](media:<id>)). */
  renderMedia?: (id: string) => ReactNode
}) {
  const blocks = parseBody(body)
  // Trailing blank lines read as nothing.
  while (blocks.length > 0 && blocks.at(-1)?.kind === 'blank') blocks.pop()
  const editOnTap = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest('a,button,audio,[data-media]')) return
    onEdit({ x: event.clientX, y: event.clientY })
  }
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the keyboard edits by the Editar button
    <div onClick={editOnTap} className="min-h-[calc(var(--g)*4)] cursor-text break-words">
      {blocks.map((block, index) => (
        <BlockView key={index} block={block} notes={notes} onToggle={onToggle} onMissingLink={onMissingLink} renderMedia={renderMedia} />
      ))}
    </div>
  )
}

function BlockView({
  block,
  notes,
  onToggle,
  onMissingLink,
  renderMedia,
}: {
  block: Block
  notes: Note[]
  onToggle: (line: number) => void
  onMissingLink: (title: string) => void
  renderMedia?: (id: string) => ReactNode
}) {
  const parts = (inline: Inline[]) => <Parts parts={inline} notes={notes} onMissingLink={onMissingLink} />
  const indent = (level: number) => ({ paddingLeft: `calc(var(--g) * ${level})` })
  switch (block.kind) {
    case 'blank':
      return <div className="g-line" />
    case 'heading':
      return <div className={cx('g-line font-semibold', block.level === 1 ? 'text-[1.4em]' : block.level === 2 ? 'text-[1.2em]' : 'text-ink-2')}>{parts(block.parts)}</div>
    case 'bullet':
      return (
        <div className="g-line flex" style={indent(block.indent)}>
          <span className="g-cell flex items-center justify-center pb-0.5" aria-hidden>
            <span className="size-1.5 rounded-full bg-ink-2" />
          </span>
          <span className="min-w-0 flex-1">{parts(block.parts)}</span>
        </div>
      )
    case 'numbered':
      return (
        <div className="g-line flex" style={indent(block.indent)}>
          <span className="g-cell text-center text-ink-2 tabular-nums">{block.number}.</span>
          <span className="min-w-0 flex-1">{parts(block.parts)}</span>
        </div>
      )
    case 'check':
      return (
        <div className="g-line flex" style={indent(block.indent)}>
          <button
            type="button"
            role="checkbox"
            aria-checked={block.checked}
            aria-label={block.checked ? 'Desmarcar' : 'Marcar'}
            onClick={() => onToggle(block.line)}
            className="g-cell flex items-center justify-center pb-1.5"
          >
            <span className={cx('flex size-4 items-center justify-center rounded-[4px] border-2 border-accent-ink transition', block.checked ? 'bg-accent text-on-accent' : 'bg-transparent')}>
              {block.checked && <Check size={12} strokeWidth={3} />}
            </span>
          </button>
          <span className={cx('min-w-0 flex-1', block.checked && 'text-ink-2 line-through decoration-ink-2/70')}>{parts(block.parts)}</span>
        </div>
      )
    case 'quote':
      return <div className="g-line pl-3 text-ink-2 italic shadow-[inset_3px_0_var(--baseline)]">{parts(block.parts)}</div>
    case 'rule':
      return (
        <div className="g-line flex items-center" aria-hidden>
          <span className="h-px flex-1 bg-baseline" />
        </div>
      )
    case 'code':
      return (
        <pre className="overflow-x-auto rounded-md bg-plane px-2 font-mono text-sm">
          {block.lines.length === 0 ? <div className="g-line" /> : block.lines.map((line, index) => <div key={index} className="g-line whitespace-pre">{line || ' '}</div>)}
        </pre>
      )
    case 'table':
      return (
        <div className="overflow-x-auto">
          <table className="min-w-full border-separate border-spacing-0 font-sans text-sm">
            <thead>
              <tr>
                {block.head.map((cell, column) => (
                  <th key={column} style={{ textAlign: block.align[column] ?? 'left' }} className="h-(--g) px-2 py-0 align-middle leading-(--g) font-semibold whitespace-nowrap shadow-[inset_0_-2px_var(--baseline)]">
                    {parts(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, index) => (
                <tr key={index}>
                  {row.map((cell, column) => (
                    <td key={column} style={{ textAlign: block.align[column] ?? 'left' }} className="h-(--g) px-2 py-0 align-middle leading-(--g) shadow-[inset_0_-1px_var(--line)]">
                      {parts(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case 'media':
      return <>{renderMedia?.(block.id) ?? null}</>
    case 'text':
      return <div className="g-line">{parts(block.parts)}</div>
  }
}

function Parts({ parts, notes, onMissingLink }: { parts: Inline[]; notes: Note[]; onMissingLink: (title: string) => void }) {
  return (
    <>
      {parts.map((part, index) => {
        switch (part.kind) {
          case 'text':
            return <Fragment key={index}>{part.text}</Fragment>
          case 'code':
            return (
              <code key={index} className="rounded bg-plane px-1 font-mono text-[0.85em]">
                {part.text}
              </code>
            )
          case 'bold':
            return <strong key={index}><Parts parts={part.parts} notes={notes} onMissingLink={onMissingLink} /></strong>
          case 'italic':
            return <em key={index}><Parts parts={part.parts} notes={notes} onMissingLink={onMissingLink} /></em>
          case 'strike':
            return <s key={index} className="text-muted"><Parts parts={part.parts} notes={notes} onMissingLink={onMissingLink} /></s>
          case 'mark':
            return <mark key={index} className="rounded bg-[color-mix(in_oklab,var(--book-amber)_30%,transparent)] px-0.5 text-inherit"><Parts parts={part.parts} notes={notes} onMissingLink={onMissingLink} /></mark>
          case 'url':
            return (
              <a key={index} href={part.url} target="_blank" rel="noreferrer" className="text-accent-ink underline underline-offset-3">
                {part.label ?? part.url.replace(/^https?:\/\/(www\.)?/, '')}
              </a>
            )
          case 'link': {
            const target = noteByTitle(notes, part.title)
            return target ? (
              <Link key={index} to={`/nota/${target.id}`} className="text-accent-ink underline decoration-accent/40 underline-offset-3 hover:decoration-accent">
                {part.title}
              </Link>
            ) : (
              <button
                key={index}
                type="button"
                onClick={() => onMissingLink(part.title)}
                title="Criar esta nota"
                className="text-ink-2 underline decoration-baseline decoration-dashed underline-offset-3 hover:text-ink"
              >
                {part.title}
              </button>
            )
          }
        }
      })}
    </>
  )
}
