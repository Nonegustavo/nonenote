import { NotebookPen, Pin, Plus, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Empty, IconButton, Page, SkeletonCard, cx } from '../../components/ui'
import { useBooks, useCovers, useNotes } from '../../db/hooks'
import type { Book, Media, Note } from '../../db/types'
import { excerpt, filterNotes, shownTitle, sortNotes, tagCounts } from './logic'
import { BookSpine, MediaThumb, TagChip } from './parts'
import { createNote } from './store'

/** The notes: a search, the books and tags as filters, and the list, newest first. */
export default function NotesPage() {
  const notes = useNotes()
  const books = useBooks()
  const covers = useCovers()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const bookId = params.get('livro') ?? undefined
  const tag = params.get('tag') ?? undefined
  const book = books?.find((b) => b.id === bookId)

  const shown = useMemo(() => sortNotes(filterNotes(notes ?? [], { query, bookId, tag })), [notes, query, bookId, tag])
  const tags = useMemo(() => tagCounts(notes ?? []).slice(0, 12), [notes])
  const bookOf = useMemo(() => new Map((books ?? []).map((b) => [b.id, b])), [books])

  const setFilter = (key: 'livro' | 'tag', value: string | undefined) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const add = async () => {
    const note = await createNote({ bookId: bookId === 'none' ? undefined : bookId, tags: tag ? [tag] : [] })
    navigate(`/nota/${note.id}`)
  }

  const subtitle = bookId === 'none' ? 'Sem livro' : book ? book.name : tag ? `#${tag}` : undefined

  return (
    <Page title="Notas" subtitle={subtitle} icon={NotebookPen} tone="notes" wide>
      <label className="flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-accent-ink">
        <Search size={18} className="shrink-0 text-muted" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar nas notas"
          aria-label="Buscar nas notas"
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        />
        {query && <IconButton label="Limpar busca" className="-mr-2 size-9" onClick={() => setQuery('')}><X size={16} /></IconButton>}
      </label>

      <div className="scroll-fade-x -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <Filter active={!bookId && !tag} onClick={() => setParams({}, { replace: true })}>
          Todas
        </Filter>
        {(books ?? []).map((b) => (
          <Filter key={b.id} active={bookId === b.id} onClick={() => setFilter('livro', bookId === b.id ? undefined : b.id)}>
            <BookSpine color={b.color} className="h-3.5" />
            {b.name}
          </Filter>
        ))}
        {(books?.length ?? 0) > 0 && (
          <Filter active={bookId === 'none'} onClick={() => setFilter('livro', bookId === 'none' ? undefined : 'none')}>
            Sem livro
          </Filter>
        )}
        {tags.map(({ tag: t }) => (
          <Filter key={t} active={tag === t} onClick={() => setFilter('tag', tag === t ? undefined : t)}>
            <span className="text-muted">#</span>
            {t}
          </Filter>
        ))}
      </div>

      {!notes ? (
        <SkeletonCard lines={4} />
      ) : shown.length === 0 ? (
        <Empty>{notes.length === 0 ? 'Nenhuma nota ainda. Toque em + para escrever a primeira.' : 'Nenhuma nota com esse filtro.'}</Empty>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((note) => (
            <NoteCard key={note.id} note={note} book={note.bookId ? bookOf.get(note.bookId) : undefined} cover={covers?.get(note.id)} />
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={() => void add()}
        aria-label="Nova nota"
        className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-30 flex size-14 items-center justify-center rounded-2xl bg-accent text-white shadow-lg transition active:scale-95 lg:bottom-8"
      >
        <Plus size={26} />
      </button>
    </Page>
  )
}

function Filter({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition active:scale-95',
        active ? 'border-transparent bg-accent text-white [&_.text-muted]:text-white/70' : 'border-line bg-surface text-ink-2',
      )}
    >
      {children}
    </button>
  )
}

function NoteCard({ note, book, cover }: { note: Note; book?: Book; cover?: Media }) {
  const text = excerpt(note.body)
  return (
    <li>
      <Link
        to={`/nota/${note.id}`}
        className="flex h-full gap-3 rounded-2xl border border-line bg-surface p-3 transition hover:bg-surface-2 active:scale-[0.99]"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {book && <BookSpine color={book.color} />}
            <h2 className={cx('min-w-0 truncate font-semibold', !note.title.trim() && 'text-muted')}>{shownTitle(note)}</h2>
            {note.pinned && <Pin size={14} className="shrink-0 text-accent-ink" aria-label="Fixada" />}
          </div>
          {text && <p className="mt-1 line-clamp-3 text-sm text-ink-2">{text}</p>}
          {note.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {note.tags.slice(0, 4).map((t) => (
                <TagChip key={t} tag={t} />
              ))}
            </div>
          )}
        </div>
        {cover && <MediaThumb media={cover} className="size-16 shrink-0 overflow-hidden rounded-xl border border-line" />}
      </Link>
    </li>
  )
}
