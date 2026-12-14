import { Check } from 'lucide-react'
import { Fragment, type MouseEvent } from 'react'
import { Link } from 'react-router'
import { cx } from '../../components/ui'
import type { Note } from '../../db/types'
import { noteByTitle, parseBody, type Block, type Inline } from './logic'

/**
 * A note's text as it reads: headings, lists, checklists (tap to tick), bold, web addresses and
 * [[links]] to other notes. A link to a note that doesn't exist yet is dashed; tapping it makes the note.
 */
export function Body({
  body,
  notes,
  onToggle,
  onMissingLink,
  onEdit,
}: {
  body: string
  notes: Note[]
  onToggle: (line: number) => void
  onMissingLink: (title: string) => void
  /** A tap on the text that isn't on a link or a box: back to writing. */
  onEdit: () => void
}) {
  const blocks = parseBody(body)
  // Trailing blank lines read as nothing.
  while (blocks.length > 0 && blocks.at(-1)?.kind === 'blank') blocks.pop()
  const editOnTap = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest('a,button')) return
    onEdit()
  }
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the keyboard edits by the Editar button
    <div onClick={editOnTap} className="min-h-[calc(var(--g)*4)] cursor-text break-words">
      {blocks.map((block, index) => (
        <BlockView key={index} block={block} notes={notes} onToggle={onToggle} onMissingLink={onMissingLink} />
      ))}
    </div>
  )
}

function BlockView({ block, notes, onToggle, onMissingLink }: { block: Block; notes: Note[]; onToggle: (line: number) => void; onMissingLink: (title: string) => void }) {
  const parts = (inline: Inline[]) => <Parts parts={inline} notes={notes} onMissingLink={onMissingLink} />
  const indent = (level: number) => ({ paddingLeft: `calc(var(--g) * ${level})` })
  switch (block.kind) {
    case 'blank':
      return <div className="g-line" />
    case 'heading':
      return <div className={cx('g-line font-semibold', block.level === 1 ? 'text-xl' : block.level === 2 ? 'text-lg' : 'text-base text-ink-2')}>{parts(block.parts)}</div>
    case 'bullet':
      return (
        <div className="g-line flex" style={indent(block.indent)}>
          <span className="g-cell flex items-center justify-center" aria-hidden>
            <span className="size-1.5 rounded-full bg-ink" />
          </span>
          <span className="min-w-0 flex-1">{parts(block.parts)}</span>
        </div>
      )
    case 'numbered':
      return (
        <div className="g-line flex" style={indent(block.indent)}>
          <span className="g-cell text-center text-sm text-ink-2 tabular-nums">{block.number}.</span>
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
            className="g-cell flex items-center justify-center"
          >
            <span className={cx('flex size-4.5 items-center justify-center rounded-[5px] border-2 transition', block.checked ? 'border-accent bg-accent text-white' : 'border-baseline')}>
              {block.checked && <Check size={12} strokeWidth={3} />}
            </span>
          </button>
          <span className={cx('min-w-0 flex-1', block.checked && 'text-muted line-through')}>{parts(block.parts)}</span>
        </div>
      )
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
          case 'bold':
            return <strong key={index}>{part.text}</strong>
          case 'url':
            return (
              <a key={index} href={part.url} target="_blank" rel="noreferrer" className="text-accent-ink underline underline-offset-2">
                {part.url.replace(/^https?:\/\/(www\.)?/, '')}
              </a>
            )
          case 'link': {
            const target = noteByTitle(notes, part.title)
            return target ? (
              <Link key={index} to={`/nota/${target.id}`} className="rounded bg-[color-mix(in_oklab,var(--accent)_12%,transparent)] px-1 font-medium text-accent-ink">
                {part.title}
              </Link>
            ) : (
              <button
                key={index}
                type="button"
                onClick={() => onMissingLink(part.title)}
                title="Criar esta nota"
                className="rounded border border-dashed border-baseline px-1 text-ink-2"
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
