import { LayoutTemplate, Pin, Search, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Modal } from '../../components/Modal'
import { Button, Empty, IconButton, SkeletonLines, cx } from '../../components/ui'
import { useBooks, useCovers, useNotes, useTrash } from '../../db/hooks'
import type { Book, Media, Note } from '../../db/types'
import { listDay } from '../../lib/dates'
import { primeKeyboard } from '../../lib/keyboard'
import { useToday } from '../../lib/useToday'
import { excerpt, filterNotes, shownTitle, sortNotes, tagCounts } from './logic'
import { BookSpine, MediaThumb } from './parts'
import { createFromTemplate, createNote } from './store'

/** What the list shows: a book (or 'none', the notes without one), a tag, or only the templates. */
export interface ListFilter {
  bookId?: string
  tag?: string
  onlyTemplates: boolean
}

export const NO_FILTER: ListFilter = { onlyTemplates: false }

/** The filter as the address of the notes' screen keeps it (?livro=, ?tag=, ?modelos=1). */
export const filterFromParams = (params: URLSearchParams): ListFilter => ({
  bookId: params.get('livro') ?? undefined,
  tag: params.get('tag') ?? undefined,
  onlyTemplates: params.get('modelos') === '1',
})

export function filterToParams(filter: ListFilter): URLSearchParams {
  const params = new URLSearchParams()
  if (filter.bookId) params.set('livro', filter.bookId)
  if (filter.tag) params.set('tag', filter.tag)
  if (filter.onlyTemplates) params.set('modelos', '1')
  return params
}

/** The filter in a few words, for a subtitle ("Modelos", a book's name, "#tag"). */
export function filterName(filter: ListFilter, books: Book[] | undefined): string | undefined {
  if (filter.onlyTemplates) return 'Modelos'
  if (filter.bookId === 'none') return 'Sem livro'
  const book = books?.find((b) => b.id === filter.bookId)
  if (book) return book.name
  return filter.tag ? `#${filter.tag}` : undefined
}

/** A new note under the filter in use (its book, its tag, a template among the templates), open to write. */
export function useNewNote(filter: ListFilter) {
  const navigate = useNavigate()
  return async () => {
    // In the tap itself, so the phone's keyboard opens with the new note.
    primeKeyboard()
    const note = await createNote({
      bookId: filter.bookId === 'none' ? undefined : filter.bookId,
      tags: filter.tag ? [filter.tag] : [],
      ...(filter.onlyTemplates ? { template: true } : {}),
    })
    navigate(`/nota/${note.id}`)
  }
}

/** The templates, newest first. */
export function useTemplates(): Note[] {
  const notes = useNotes()
  return useMemo(() => sortNotes((notes ?? []).filter((n) => n.template)), [notes])
}

/** The sheet that starts a note from a template. */
export function TemplateChooser({ onClose, onShowAll }: { onClose: () => void; onShowAll: () => void }) {
  const navigate = useNavigate()
  const templates = useTemplates()
  const fromTemplate = async (templateId: string) => {
    primeKeyboard()
    onClose()
    const note = await createFromTemplate(templateId)
    navigate(`/nota/${note.id}`, { state: { fresh: true } })
  }
  return (
    <Modal open title="Nova nota de um modelo" onClose={onClose}>
      <ul className="-mx-2">
        {templates.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => void fromTemplate(t.id)}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-surface-2"
            >
              <LayoutTemplate size={18} className="shrink-0 text-muted" />
              <span className="flex-1 truncate font-serif text-[17px] font-semibold">{shownTitle(t)}</span>
            </button>
          </li>
        ))}
      </ul>
      <Button
        className="mt-3 w-full"
        onClick={() => {
          onClose()
          onShowAll()
        }}
      >
        Ver os modelos
      </Button>
    </Modal>
  )
}

/**
 * The notes: a search, the books, templates and tags as filters, and the list, pinned first and then the
 * newest. On the phone it is the notes' screen; on the computer, the column beside the open note
 * (`activeId` marks it).
 */
export function NoteList({
  filter,
  onFilter,
  activeId,
}: {
  filter: ListFilter
  onFilter: (filter: ListFilter) => void
  activeId?: string
}) {
  const notes = useNotes()
  const books = useBooks()
  const covers = useCovers()
  const trash = useTrash()
  const today = useToday()
  const [query, setQuery] = useState('')
  const { bookId, tag, onlyTemplates } = filter

  const hasTemplates = useMemo(() => (notes ?? []).some((n) => n.template), [notes])
  // Templates show only under their own filter, not among the notes.
  const shown = useMemo(
    () => sortNotes(filterNotes((notes ?? []).filter((n) => Boolean(n.template) === onlyTemplates), { query, bookId, tag })),
    [notes, query, bookId, tag, onlyTemplates],
  )
  const tags = useMemo(() => tagCounts(notes ?? []).slice(0, 12), [notes])
  const bookOf = useMemo(() => new Map((books ?? []).map((b) => [b.id, b])), [books])

  /** Picks a book, a tag or the templates (or, picked again, drops it), keeping the others. */
  const toggle = (next: Partial<ListFilter>) => {
    if (next.bookId !== undefined) onFilter({ ...filter, bookId: bookId === next.bookId ? undefined : next.bookId })
    else if (next.tag !== undefined) onFilter({ ...filter, tag: tag === next.tag ? undefined : next.tag })
    else if (next.onlyTemplates) onFilter({ ...filter, onlyTemplates: !onlyTemplates })
  }

  return (
    <div className="flex flex-col gap-3.5">
      <label className="flex h-10 items-center gap-2 border-b border-line px-3 text-ink-2 transition focus-within:border-accent-ink">
        <Search size={16} className="shrink-0" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar nas notas"
          aria-label="Buscar nas notas"
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted lg:text-sm"
        />
        {query && (
          <IconButton label="Limpar busca" className="-mr-2 size-9" onClick={() => setQuery('')}>
            <X size={16} />
          </IconButton>
        )}
      </label>

      <div className="scroll-fade-x -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
        <Filter active={!bookId && !tag} onClick={() => onFilter(NO_FILTER)}>
          Todas
        </Filter>
        {(books ?? []).map((b) => (
          <Filter key={b.id} active={bookId === b.id} onClick={() => toggle({ bookId: b.id })}>
            <BookSpine color={b.color} className="h-3" />
            {b.name}
          </Filter>
        ))}
        {(books?.length ?? 0) > 0 && (
          <Filter active={bookId === 'none'} onClick={() => toggle({ bookId: 'none' })}>
            Sem livro
          </Filter>
        )}
        {hasTemplates && (
          <Filter active={onlyTemplates} onClick={() => toggle({ onlyTemplates: true })}>
            <LayoutTemplate size={13} />
            Modelos
          </Filter>
        )}
        {tags.map(({ tag: t }) => (
          <Filter key={t} active={tag === t} onClick={() => toggle({ tag: t })}>
            <span className="opacity-70">#</span>
            {t}
          </Filter>
        ))}
      </div>

      {!notes ? (
        <div className="px-3 py-2">
          <SkeletonLines lines={5} />
        </div>
      ) : shown.length === 0 ? (
        <Empty>
          {onlyTemplates
            ? 'Nenhum modelo com esse filtro.'
            : notes.length === 0
              ? 'Nenhuma nota ainda. Toque em + para escrever a primeira.'
              : 'Nenhuma nota com esse filtro.'}
        </Empty>
      ) : (
        <ul className="-mx-4 flex flex-col gap-0.5 lg:mx-0">
          {shown.map((note) => (
            <NoteRow
              key={note.id}
              note={note}
              book={note.bookId ? bookOf.get(note.bookId) : undefined}
              cover={covers?.get(note.id)}
              when={listDay(note.updatedAt, today)}
              active={note.id === activeId}
            />
          ))}
        </ul>
      )}

      {(trash?.length ?? 0) > 0 && (
        <Link to="/lixeira" className="flex items-center justify-center gap-1.5 py-2 text-sm text-muted hover:text-ink-2">
          <Trash2 size={14} /> Lixeira ({trash?.length})
        </Link>
      )}
    </div>
  )
}

function Filter({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition active:scale-95 lg:h-7 lg:px-2.5',
        active ? 'border-accent/40 bg-accent/12 text-accent-ink' : 'border-line text-ink-2 hover:text-ink',
      )}
    >
      {children}
    </button>
  )
}

/** One note in the list: its title in the notes' type, its book (or first tags) and when it last changed. */
function NoteRow({ note, book, cover, when, active }: { note: Note; book?: Book; cover?: Media; when: string; active: boolean }) {
  const text = excerpt(note.body)
  const where = book ? book.name : note.tags.length > 0 ? note.tags.slice(0, 2).map((t) => `#${t}`).join(' ') : undefined
  return (
    <li>
      <Link
        to={`/nota/${note.id}`}
        aria-current={active ? 'page' : undefined}
        className={cx(
          'flex items-start gap-3 border-l-2 px-4 py-2.5 transition lg:px-3 lg:py-2',
          active ? 'border-accent bg-accent/8' : 'border-transparent hover:bg-surface active:bg-surface',
        )}
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span className={cx('min-w-0 truncate font-serif text-[17px] leading-snug font-semibold lg:text-base', !note.title.trim() && 'text-muted')}>
              {shownTitle(note)}
            </span>
            {note.pinned && <Pin size={13} className="shrink-0 self-center text-accent-ink" aria-label="Fixada" />}
          </span>
          {text && <span className="line-clamp-2 text-sm text-ink-2 lg:hidden">{text}</span>}
          {where && (
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-ink-2">
              {book && <BookSpine color={book.color} className="h-3 w-1" />}
              <span className="truncate">{where}</span>
            </span>
          )}
        </span>
        <span className="shrink-0 pt-1 text-xs text-ink-2 tabular-nums">{when}</span>
        {cover && <MediaThumb media={cover} className="size-14 shrink-0 overflow-hidden rounded-lg lg:hidden" />}
      </Link>
    </li>
  )
}
