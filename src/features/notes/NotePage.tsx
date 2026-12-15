import {
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  ExternalLink,
  ImagePlus,
  Link2,
  ListChecks,
  Pencil,
  PenLine,
  Pin,
  PinOff,
  SendHorizontal,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Modal } from '../../components/Modal'
import { useToast } from '../../components/Toast'
import { Button, IconButton, TextInput } from '../../components/ui'
import { useBooks, useNote, useNoteMedia, useNotes } from '../../db/hooks'
import { patch } from '../../db/repo'
import { db } from '../../db/schema'
import type { Media, Note } from '../../db/types'
import { formatDay } from '../../lib/dates'
import { isAndroidApp } from '../../lib/platform'
import { useSyncState } from '../../sync/controller'
import { supabase } from '../../sync/supabase'
import { SendToTaskSheet } from '../task/SendToTaskSheet'
import { NONETASK_URL, taskStatuses } from '../task/send'
import { Body } from './Body'
import { BookSheet } from './BooksPage'
import { DrawingSheet } from './DrawingSheet'
import { Editor, startCheck, startLink } from './Editor'
import { shrinkPicture } from './image'
import { backlinks, linksIn, noteByTitle, normalizeTag, shownTitle, tagCounts, toggleCheck, withTags } from './logic'
import { BookSpine, MediaThumb, TagChip } from './parts'
import { addPicture, createNote, deleteMedia, deleteNote, isEmptyNote, relinkRenamed, restoreMedia, restoreNote, saveDrawing } from './store'
import { Viewer } from './Viewer'

/** How long the text waits after the last key before it is saved. */
const SAVE_DELAY_MS = 500

type Sheet = 'book' | 'tags' | 'send' | 'new-book' | undefined

/** One note: its title, book, tags, text, pictures and drawings, its links, and what went to NoneTask. */
export default function NotePage() {
  const { id = '' } = useParams()
  const note = useNote(id)
  if (note === undefined) return <div className="min-h-dvh" aria-busy="true" />
  if (note === null || note.deleted) return <Missing />
  return <NoteView key={note.id} note={note} />
}

function Missing() {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-[max(env(safe-area-inset-top),1rem)]">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-ink-2">
        <ArrowLeft size={16} /> Notas
      </Link>
      <p className="mt-8 text-center text-ink-2">Esta nota não está aqui. Ela pode ter sido apagada, ou ainda não chegou deste aparelho.</p>
    </div>
  )
}

function NoteView({ note }: { note: Note }) {
  const navigate = useNavigate()
  const toast = useToast()
  const notes = useNotes()
  const books = useBooks()
  const media = useNoteMedia(note.id)

  const [title, setTitle] = useState(note.title)
  const [body, setBody] = useState(note.body)
  const [editing, setEditing] = useState(!note.body.trim())
  const [sheet, setSheet] = useState<Sheet>()
  const [viewing, setViewing] = useState<Media>()
  const [drawing, setDrawing] = useState<Media | 'new'>()
  const [adding, setAdding] = useState(0)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const titleAtFocus = useRef(note.title)
  const pendingBody = useRef<string>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Another device (or a renamed link) changes the note: what isn't being typed follows.
  useEffect(() => {
    if (document.activeElement?.id !== 'note-title') setTitle(note.title)
  }, [note.title])
  useEffect(() => {
    if (pendingBody.current === undefined && document.activeElement !== textarea.current) setBody(note.body)
  }, [note.body])

  const flushBody = () => {
    clearTimeout(timer.current)
    const value = pendingBody.current
    pendingBody.current = undefined
    if (value !== undefined) void patch(db.notes, note.id, { body: value })
  }
  const changeBody = (value: string) => {
    setBody(value)
    pendingBody.current = value
    clearTimeout(timer.current)
    timer.current = setTimeout(flushBody, SAVE_DELAY_MS)
  }

  // Leaving: what was typed is saved, and a note left with nothing in it is dropped.
  const flushOnLeave = useEffectEvent(() => flushBody())
  useEffect(
    () => () => {
      flushOnLeave()
      void isEmptyNote(note.id).then(async (empty) => {
        if (empty) await deleteNote(note.id)
      })
    },
    [note.id],
  )

  const saveTitle = () => {
    const old = titleAtFocus.current
    titleAtFocus.current = title
    if (old.trim() && old.trim() !== title.trim()) {
      void relinkRenamed(note.id, old).then((count) => {
        if (count > 0) toast({ message: count === 1 ? 'Link atualizado em 1 nota.' : `Links atualizados em ${count} notas.` })
      })
    }
  }

  const book = books?.find((b) => b.id === note.bookId)
  const all = useMemo(() => notes ?? [], [notes])
  const outgoing = useMemo(() => {
    const seen = new Set<string>()
    return linksIn(body).flatMap((linkTitle) => {
      const target = noteByTitle(all, linkTitle)
      if (!target || target.id === note.id || seen.has(target.id)) return []
      seen.add(target.id)
      return [target]
    })
  }, [body, all, note.id])
  const incoming = useMemo(() => backlinks(all, { id: note.id, title }), [all, note.id, title])

  const openLinked = async (linkTitle: string) => {
    flushBody()
    const created = await createNote({ title: linkTitle, bookId: note.bookId })
    navigate(`/nota/${created.id}`)
  }

  const addFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])]
    event.target.value = ''
    if (files.length === 0) return
    setAdding((n) => n + files.length)
    let failed = 0
    for (const file of files) {
      try {
        await addPicture(note.id, await shrinkPicture(file))
      } catch {
        failed++
      } finally {
        setAdding((n) => n - 1)
      }
    }
    if (failed > 0) toast({ message: failed === 1 ? 'Uma imagem não pôde ser lida.' : `${failed} imagens não puderam ser lidas.` })
  }

  const insert = (make: typeof startLink) => {
    const box = textarea.current
    const run = () => {
      const target = textarea.current
      if (!target) return
      const next = make(target, body)
      changeBody(next.text)
      requestAnimationFrame(() => {
        target.focus()
        target.setSelectionRange(next.cursor, next.cursor)
      })
    }
    if (box) run()
    else {
      setEditing(true)
      requestAnimationFrame(() => requestAnimationFrame(run))
    }
  }

  const removeNote = async () => {
    flushBody()
    const { media: removed } = await deleteNote(note.id)
    navigate('/', { replace: true })
    toast({ message: 'Nota apagada.', action: { label: 'Desfazer', onClick: () => void restoreNote(note.id, removed) } })
  }

  const removeMedia = async (item: Media) => {
    setViewing(undefined)
    await deleteMedia(item.id)
    toast({ message: item.kind === 'drawing' ? 'Desenho apagado.' : 'Imagem apagada.', action: { label: 'Desfazer', onClick: () => void restoreMedia(item.id) } })
  }

  const created = formatDay(new Date(note.createdAt).toISOString().slice(0, 10), "d 'de' MMMM 'de' yyyy")

  return (
    <div data-tone="notes" className="mx-auto w-full max-w-3xl pb-[calc(env(safe-area-inset-bottom)+5.5rem)]">
      <header className="sticky top-0 z-20 flex items-center gap-1 bg-plane/90 px-2 pt-[max(env(safe-area-inset-top),0.5rem)] pb-1 backdrop-blur">
        <IconButton label="Voltar" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}>
          <ArrowLeft size={22} />
        </IconButton>
        <div className="flex-1" />
        <IconButton label={note.pinned ? 'Desafixar' : 'Fixar no topo'} onClick={() => void patch(db.notes, note.id, { pinned: !note.pinned })} aria-pressed={Boolean(note.pinned)}>
          {note.pinned ? <PinOff size={20} /> : <Pin size={20} />}
        </IconButton>
        <IconButton label="Apagar nota" onClick={() => void removeNote()}>
          <Trash2 size={20} />
        </IconButton>
      </header>

      <div className="px-4">
        <input
          id="note-title"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value)
            void patch(db.notes, note.id, { title: event.target.value })
          }}
          onFocus={() => (titleAtFocus.current = title)}
          onBlur={saveTitle}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              setEditing(true)
              requestAnimationFrame(() => textarea.current?.focus())
            }
          }}
          placeholder="Título"
          aria-label="Título"
          maxLength={200}
          className="mt-1 w-full bg-transparent text-2xl font-semibold outline-none placeholder:text-muted"
        />

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
          <button type="button" onClick={() => setSheet('book')} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-ink-2 hover:bg-surface-2">
            {book ? <BookSpine color={book.color} className="h-3.5" /> : <BookOpen size={14} />}
            {book ? book.name : 'Sem livro'}
          </button>
          {note.tags.map((t) => (
            <TagChip key={t} tag={t} onClick={() => navigate(`/?tag=${encodeURIComponent(t)}`)} />
          ))}
          <button type="button" onClick={() => setSheet('tags')} className="inline-flex h-8 items-center gap-1 rounded-full px-2 text-ink-2 hover:bg-surface-2">
            <Tag size={14} /> {note.tags.length > 0 ? 'Tags' : 'Pôr tags'}
          </button>
        </div>

        <div className="paper g-line mt-4 -mx-4 px-4 py-1">
          {editing ? (
            <Editor value={body} onChange={changeBody} notes={all} selfId={note.id} textarea={textarea} onBlur={flushBody} />
          ) : (
            <Body
              body={body}
              notes={all}
              onToggle={(line) => changeBody(toggleCheck(body, line))}
              onMissingLink={(linkTitle) => void openLinked(linkTitle)}
              onEdit={() => {
                setEditing(true)
                requestAnimationFrame(() => textarea.current?.focus())
              }}
            />
          )}
        </div>

        {((media?.length ?? 0) > 0 || adding > 0) && (
          <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Imagens e desenhos">
            {media?.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => setViewing(item)} aria-label={item.kind === 'drawing' ? 'Abrir desenho' : 'Abrir imagem'} className="block aspect-square w-full overflow-hidden rounded-xl border border-line">
                  <MediaThumb media={item} className="size-full" />
                </button>
              </li>
            ))}
            {Array.from({ length: adding }, (_, index) => (
              <li key={`adding-${index}`} className="aspect-square animate-pulse rounded-xl bg-surface-2" aria-label="Preparando imagem" />
            ))}
          </ul>
        )}

        {(outgoing.length > 0 || incoming.length > 0) && (
          <div className="mt-6 space-y-4">
            {outgoing.length > 0 && <LinkList title="Liga para" notes={outgoing} />}
            {incoming.length > 0 && <LinkList title="Citada em" notes={incoming} />}
          </div>
        )}

        <SentList note={note} />

        <p className="mt-6 text-xs text-muted">Criada em {created}</p>
      </div>

      <nav aria-label="Ferramentas da nota" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        {editing ? (
          <div className="mx-auto flex max-w-3xl items-center justify-around px-2 py-1.5">
            <Tool label="Foto" onClick={() => camera.current?.click()}>
              <Camera size={22} />
            </Tool>
            <Tool label="Imagem" onClick={() => gallery.current?.click()}>
              <ImagePlus size={22} />
            </Tool>
            <Tool label="Desenho" onClick={() => setDrawing('new')}>
              <PenLine size={22} />
            </Tool>
            <Tool label="Link" onMouseDown={(event) => event.preventDefault()} onClick={() => insert(startLink)}>
              <Link2 size={22} />
            </Tool>
            <Tool label="Lista" onMouseDown={(event) => event.preventDefault()} onClick={() => insert(startCheck)}>
              <ListChecks size={22} />
            </Tool>
            <Tool label="Pronto" className="text-accent-ink" onClick={() => { flushBody(); setEditing(false) }}>
              <Check size={22} />
            </Tool>
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl items-center gap-2 px-3 py-2">
            <Button variant="primary" className="flex-1" onClick={() => { setEditing(true); requestAnimationFrame(() => textarea.current?.focus()) }}>
              <Pencil size={18} /> Editar
            </Button>
            <Tool label="NoneTask" onClick={() => { flushBody(); setSheet('send') }}>
              <SendHorizontal size={22} />
            </Tool>
          </div>
        )}
      </nav>

      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(event) => void addFiles(event)} />
      <input ref={gallery} type="file" accept="image/*" multiple hidden onChange={(event) => void addFiles(event)} />

      {sheet === 'book' && (
        <Modal open title="Livro" onClose={() => setSheet(undefined)}>
          <ul className="-mx-2">
            {[undefined, ...(books ?? [])].map((b) => (
              <li key={b?.id ?? 'none'}>
                <button
                  type="button"
                  onClick={() => {
                    void patch(db.notes, note.id, { bookId: b?.id })
                    setSheet(undefined)
                  }}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-surface-2"
                >
                  {b ? <BookSpine color={b.color} className="h-6" /> : <span className="h-6 w-1.5 rounded-full border border-dashed border-line" />}
                  <span className="flex-1">{b ? b.name : 'Sem livro'}</span>
                  {note.bookId === b?.id && <Check size={18} className="text-accent-ink" />}
                </button>
              </li>
            ))}
          </ul>
          <Button className="mt-3 w-full" onClick={() => setSheet('new-book')}>
            Novo livro
          </Button>
        </Modal>
      )}
      {sheet === 'new-book' && (
        <BookSheet onClose={() => setSheet(undefined)} onCreated={(created) => void patch(db.notes, note.id, { bookId: created.id })} />
      )}
      {sheet === 'tags' && <TagSheet note={note} notes={all} onClose={() => setSheet(undefined)} />}
      {sheet === 'send' && (
        <SendToTaskSheet note={{ ...note, body }} onClose={() => setSheet(undefined)} onSent={(where) => toast({ message: `Enviada ao NoneTask, em ${where}.` })} />
      )}
      {viewing && !drawing && (
        <Viewer
          media={viewing}
          onClose={() => setViewing(undefined)}
          onDelete={() => void removeMedia(viewing)}
          onEdit={viewing.kind === 'drawing' ? () => setDrawing(viewing) : undefined}
        />
      )}
      {drawing && (
        <DrawingSheet
          drawing={drawing === 'new' ? undefined : drawing}
          onClose={() => setDrawing(undefined)}
          onSave={(strokes, background) => {
            const editingId = drawing === 'new' ? undefined : drawing.id
            setDrawing(undefined)
            setViewing(undefined)
            if (strokes.length === 0 && !editingId) return
            void saveDrawing(note.id, strokes, background, editingId)
          }}
        />
      )}
    </div>
  )
}

function Tool({ label, children, className, ...props }: { label: string; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} className={`flex min-w-12 flex-col items-center gap-0.5 rounded-xl px-2 py-1 transition hover:bg-surface-2 active:scale-90 ${className ?? 'text-ink-2'}`} {...props}>
      {children}
      <span className="text-[11px] font-medium">{label}</span>
    </button>
  )
}

function LinkList({ title, notes }: { title: string; notes: Note[] }) {
  return (
    <section>
      <h2 className="mb-1.5 text-xs font-semibold tracking-wide text-muted uppercase">{title}</h2>
      <ul className="flex flex-wrap gap-1.5">
        {notes.map((n) => (
          <li key={n.id}>
            <Link to={`/nota/${n.id}`} className="inline-flex h-8 max-w-64 items-center gap-1.5 rounded-full border border-line px-3 text-sm hover:bg-surface-2">
              <Link2 size={14} className="shrink-0 text-muted" />
              <span className="truncate">{shownTitle(n)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const STATUS_NAMES: Record<string, string> = {
  open: 'Aberta',
  done: 'Feita',
  migrated: 'Migrada',
  scheduled: 'Agendada',
  cancelled: 'Cancelada',
  deleted: 'Apagada',
}

/** The bullets made from this note in NoneTask, and what became of them there. */
function SentList({ note }: { note: Note }) {
  const sync = useSyncState()
  const sent = note.sentToTask ?? []
  const [statuses, setStatuses] = useState<Record<string, string>>({})
  const ids = sent.map((item) => item.entryId).join(',')
  useEffect(() => {
    if (!supabase || !sync.email || !ids) return
    let live = true
    taskStatuses(supabase, ids.split(','))
      .then((result) => live && setStatuses(result))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [ids, sync.email])
  if (sent.length === 0) return null
  const open = (where: string) => {
    // NoneTask opens on the day (or month) asked for once it reads ?dia= and ?mes= (docs/nonetask-link-da-nota.md);
    // until then it opens on today's page or the month's.
    const path = where.length === 10 ? `?dia=${where}` : `mes?mes=${where}`
    // In the Android app, a nonetask:// address leaves the WebView and opens NoneTask (Capacitor hands it to Android).
    if (isAndroidApp()) window.location.href = `nonetask://app/${path}`
    else window.open(`${NONETASK_URL}#/${path}`, '_blank', 'noopener')
  }
  return (
    <section className="mt-6">
      <h2 className="mb-1.5 text-xs font-semibold tracking-wide text-muted uppercase">No NoneTask</h2>
      <ul className="divide-y divide-line rounded-2xl border border-line">
        {sent.map((item) => (
          <li key={item.entryId}>
            <button type="button" onClick={() => open(item.where)} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{item.text}</span>
                <span className="block text-xs text-muted">
                  {item.where.length === 10 ? formatDay(item.where, "d 'de' MMMM") : `mês ${item.where.slice(5)}/${item.where.slice(0, 4)}`}
                  {statuses[item.entryId] && ` · ${STATUS_NAMES[statuses[item.entryId]] ?? statuses[item.entryId]}`}
                </span>
              </span>
              <ExternalLink size={16} className="shrink-0 text-muted" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Tags of the note: add by typing (or picking one in use), remove with the ×. */
function TagSheet({ note, notes, onClose }: { note: Note; notes: Note[]; onClose: () => void }) {
  const [typed, setTyped] = useState('')
  const used = useMemo(() => tagCounts(notes).map((t) => t.tag), [notes])
  const wanted = normalizeTag(typed)
  const suggestions = used.filter((t) => !note.tags.includes(t) && (!wanted || t.includes(wanted))).slice(0, 12)
  const add = (tag: string) => {
    const next = withTags(note.tags, [tag])
    if (next.length !== note.tags.length) void patch(db.notes, note.id, { tags: next })
    setTyped('')
  }
  return (
    <Modal open title="Tags" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (wanted) add(wanted)
        }}
        className="flex gap-2"
      >
        <TextInput value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="Nova tag" aria-label="Nova tag" autoCapitalize="none" className="flex-1" />
        <Button type="submit" disabled={!wanted}>
          Pôr
        </Button>
      </form>
      {note.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {note.tags.map((t) => (
            <button
              key={t}
              type="button"
              aria-label={`Tirar a tag ${t}`}
              onClick={() => void patch(db.notes, note.id, { tags: note.tags.filter((other) => other !== t) })}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-accent px-3 text-sm font-medium text-white"
            >
              #{t} <X size={14} />
            </button>
          ))}
        </div>
      )}
      {suggestions.length > 0 && (
        <>
          <h3 className="mt-5 mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Em uso</h3>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((t) => (
              <TagChip key={t} tag={t} onClick={() => add(t)} />
            ))}
          </div>
        </>
      )}
      <Button variant="primary" className="mt-5 w-full" onClick={onClose}>
        Pronto
      </Button>
    </Modal>
  )
}
