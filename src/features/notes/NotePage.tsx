import {
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  Code,
  Eye,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImagePlus,
  LayoutTemplate,
  Link2,
  Pencil,
  PenLine,
  Paperclip,
  Pin,
  PinOff,
  SendHorizontal,
  Tag,
  TextCursorInput,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { Modal } from '../../components/Modal'
import { useToast } from '../../components/Toast'
import { Button, IconButton, TextInput } from '../../components/ui'
import { useBooks, useNote, useNoteMedia, useNotes, useSettings } from '../../db/hooks'
import { patch } from '../../db/repo'
import { RecordTool } from './RecordTool'
import { ShareButton } from './share'
import { db, SETTINGS_ID } from '../../db/schema'
import type { Media, Note } from '../../db/types'
import { formatDay, formatTime, listDay, shiftDay } from '../../lib/dates'
import { useToday } from '../../lib/useToday'
import { isAndroidApp } from '../../lib/platform'
import { primeKeyboard } from '../../lib/keyboard'
import { useSyncState } from '../../sync/controller'
import { supabase } from '../../sync/supabase'
import { SendToTaskSheet } from '../task/SendToTaskSheet'
import { NONETASK_URL, taskStatuses } from '../task/send'
import { Body } from './Body'
import { BookSheet } from './BooksPage'
import { DrawingSheet } from './DrawingSheet'
import { insertMedia } from './commands'
import { Editor, type CursorInfo, type EditorHandle } from './Editor'
import { FormatBar } from './FormatBar'
import { shrinkPicture } from './image'
import { backlinks, linksIn, noteByTitle, normalizeTag, shownTitle, tagCounts, toggleCheck, withTags } from './logic'
import { MEDIA_LINE, mediaIn, mediaRef, withoutMedia } from './markdown'
import { takeOutLine } from './livePreview'
import { MediaBlock } from './MediaBlock'
import { BookSpine, MediaThumb, TagChip, Tool } from './parts'
import { addPicture, createNote, deleteMedia, deleteNote, isEmptyNote, moveToTrash, relinkRenamed, restoreFromTrash, restoreMedia, saveDrawing } from './store'
import { Viewer } from './Viewer'
import type { EditorState, TransactionSpec } from '@codemirror/state'

/** How long the text waits after the last key before it is saved. */
const SAVE_DELAY_MS = 500

type Sheet = 'book' | 'tags' | 'send' | 'new-book' | undefined

/** One note: its title, book, tags, text, pictures and drawings, its links, and what went to NoneTask. */
export default function NotePage() {
  const { id = '' } = useParams()
  const note = useNote(id)
  if (note === undefined) return <div className="min-h-dvh lg:min-h-0" aria-busy="true" />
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
  const settings = useSettings()
  const media = useNoteMedia(note.id)
  const mode = settings.editorMode ?? 'visual'
  const today = useToday()

  const [title, setTitle] = useState(note.title)
  const [body, setBody] = useState(note.body)
  // A note with nothing written (or one just made from a template) opens ready to write, with the cursor in the text.
  const fresh = (useLocation().state as { fresh?: boolean } | null)?.fresh === true
  const [startedEmpty] = useState(!note.body.trim() || fresh)
  const [editing, setEditing] = useState(startedEmpty)
  const [cursor, setCursor] = useState<CursorInfo>({ inTable: false })
  const [sheet, setSheet] = useState<Sheet>()
  const [viewing, setViewing] = useState<Media>()
  const [drawing, setDrawing] = useState<Media | 'new'>()
  const [adding, setAdding] = useState(0)
  const [attaching, setAttaching] = useState(false)
  // Where a new picture, drawing or recording goes: into the text, or only among the attachments.
  const addTo = useRef<'text' | 'outside'>('text')
  const editor = useRef<EditorHandle>(null)
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const titleAtFocus = useRef(note.title)
  const pendingBody = useRef<string>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const bodyNow = useRef(note.body)

  // Another device (or a renamed link) changes the note: what isn't being typed follows.
  useEffect(() => {
    if (document.activeElement?.id !== 'note-title') setTitle(note.title)
  }, [note.title])
  useEffect(() => {
    if (pendingBody.current === undefined && !editor.current?.view()?.hasFocus) {
      setBody(note.body)
      bodyNow.current = note.body
    }
  }, [note.body])

  const flushBody = () => {
    clearTimeout(timer.current)
    const value = pendingBody.current
    pendingBody.current = undefined
    if (value !== undefined) void patch(db.notes, note.id, { body: value })
  }
  const changeBody = (value: string) => {
    setBody(value)
    bodyNow.current = value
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
  // Every picture, drawing and recording shows under the text too; the ones placed in it are marked.
  const placed = useMemo(() => new Set(mediaIn(body)), [body])
  const attachments = media ?? []

  const openLinked = async (linkTitle: string) => {
    flushBody()
    const created = await createNote({ title: linkTitle, bookId: note.bookId })
    navigate(`/nota/${created.id}`)
  }

  /**
   * Writing again: with the cursor where the text was tapped, or at the end (the Editar button). The
   * keyboard comes up in the tap itself (primeKeyboard), and the editor takes it once it shows.
   */
  const startEditing = (at?: { x: number; y: number }, where: 'end' | 'keep' = 'end') => {
    if (!editor.current?.view()) primeKeyboard()
    setEditing(true)
    // Twice: the editor is drawn in the next frame, and measured in the one after.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (at) editor.current?.focusAt(at)
        else editor.current?.focus(where)
      }),
    )
  }

  /** Runs a change of the bar of marks (or a placed picture) on the text, opening the editor first when needed. */
  const run = (make: (state: EditorState) => TransactionSpec | undefined) => {
    const apply = () => {
      const view = editor.current?.view()
      if (!view) return
      const spec = make(view.state)
      if (spec) view.dispatch(spec)
      view.focus()
    }
    if (editor.current?.view()) apply()
    else {
      setEditing(true)
      requestAnimationFrame(() => requestAnimationFrame(apply))
    }
  }

  /** A new picture, drawing or recording goes into the text at the cursor when writing, or at the end. */
  const place = (id: string) => {
    if (editor.current?.view()) run((state) => insertMedia(state, id))
    else {
      const current = bodyNow.current.replace(/\s+$/, '')
      changeBody(`${current}${current ? '\n' : ''}${mediaRef(id)}\n`)
    }
  }

  /** Takes a picture, drawing or recording out of the text; it stays among the attachments. */
  const unplace = (id: string) => {
    const view = editor.current?.view()
    if (!view) {
      changeBody(withoutMedia(bodyNow.current, id))
      return
    }
    // From the last line up, so each removal leaves the lines above where they were.
    for (let number = view.state.doc.lines; number >= 1; number--) {
      if (MEDIA_LINE.exec(view.state.doc.line(number).text)?.[1] === id) view.dispatch(takeOutLine(view.state, number))
    }
  }

  /** A new attachment goes into the text, or stays only under it when added from the attachments. */
  const added = (id: string) => {
    if (addTo.current === 'text') place(id)
  }

  /** Opens the camera, the gallery or the drawing, for the text or only for the attachments. */
  const pick = (to: 'text' | 'outside', what: 'camera' | 'gallery' | 'drawing') => {
    addTo.current = to
    if (what === 'drawing') setDrawing('new')
    else (what === 'camera' ? camera : gallery).current?.click()
  }

  const addFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])]
    event.target.value = ''
    if (files.length === 0) return
    setAdding((n) => n + files.length)
    let failed = 0
    for (const file of files) {
      try {
        const picture = await addPicture(note.id, await shrinkPicture(file))
        added(picture.id)
      } catch {
        failed++
      } finally {
        setAdding((n) => n - 1)
      }
    }
    if (failed > 0) toast({ message: failed === 1 ? 'Uma imagem não pôde ser lida.' : `${failed} imagens não puderam ser lidas.` })
  }

  const toTrash = async () => {
    flushBody()
    await moveToTrash(note.id)
    navigate('/', { replace: true })
    toast({ message: 'Nota na lixeira.', action: { label: 'Desfazer', onClick: () => void restoreFromTrash(note.id) } })
  }

  const removeMedia = async (item: Media) => {
    setViewing(undefined)
    flushBody()
    const before = bodyNow.current
    const after = withoutMedia(before, item.id)
    if (after !== before) changeBody(after)
    await deleteMedia(item.id)
    const name = item.kind === 'drawing' ? 'Desenho apagado.' : item.kind === 'audio' ? 'Gravação apagada.' : 'Imagem apagada.'
    toast({
      message: name,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreMedia(item.id)
          if (after !== before) changeBody(before)
        },
      },
    })
  }

  const toggleTemplate = async () => {
    const template = !note.template
    await patch(db.notes, note.id, { template })
    toast({ message: template ? 'Agora é um modelo. Ele aparece em Modelos e no botão de nota nova.' : 'Não é mais um modelo.' })
  }

  const toggleMode = () => void patch(db.settings, SETTINGS_ID, { editorMode: mode === 'visual' ? 'text' : 'visual' })
  const edited = `editada ${listDay(note.updatedAt, today)}, ${formatTime(note.updatedAt)}`

  const created = formatDay(new Date(note.createdAt).toISOString().slice(0, 10), "d 'de' MMMM 'de' yyyy")

  return (
    // As tall as the screen, the paper filling it: on the phone the bottom stops just above the bar of
    // tools, so nothing blank is left under the last line. Besides the safe area, the bar covers 65.5 px
    // (its line and 8 px around a 48.5 px Tool) or, while writing, 110.5 px (the marks add 49 px and the
    // tools' row has 6 px around it); the room is that and a gap of about 12 px. On the computer, the
    // rest of the column beside the list (NotesShell).
    <div
      data-tone="notes"
      className={`mx-auto flex min-h-dvh w-full max-w-3xl flex-col lg:min-h-0 lg:max-w-none lg:flex-1 lg:pb-0 ${editing ? 'pb-[calc(env(safe-area-inset-bottom)+7.75rem)]' : 'pb-[calc(env(safe-area-inset-bottom)+4.875rem)]'}`}
    >
      <header className="sticky top-0 z-20 flex items-center gap-1 bg-plane/90 px-2 pt-[max(env(safe-area-inset-top),0.5rem)] pb-1 backdrop-blur lg:-mx-1 lg:px-0 lg:pt-2 lg:pb-2">
        {/* On the computer the list is beside the note: no way back needed. */}
        <IconButton label="Voltar" className="lg:hidden" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}>
          <ArrowLeft size={22} />
        </IconButton>
        {note.daily && (
          <>
            <IconButton label="Dia anterior" onClick={() => navigate(`/dia/${shiftDay(note.daily!, -1)}`, { replace: true })}>
              <ChevronLeft size={20} />
            </IconButton>
            <IconButton label="Dia seguinte" onClick={() => navigate(`/dia/${shiftDay(note.daily!, 1)}`, { replace: true })}>
              <ChevronRight size={20} />
            </IconButton>
          </>
        )}
        <div className="flex-1" />
        {editing && (
          <>
            <IconButton
              label={mode === 'visual' ? 'Escrever em texto puro (markdown)' : 'Escrever vendo como fica'}
              // The editor keeps the focus (and the keyboard stays up).
              onMouseDown={(event) => event.preventDefault()}
              onClick={toggleMode}
              aria-pressed={mode === 'text'}
              className={mode === 'text' ? 'text-accent-ink lg:hidden' : 'lg:hidden'}
            >
              {mode === 'visual' ? <Code size={20} /> : <Eye size={20} />}
            </IconButton>
            {/* The computer has room to say it in words. */}
            <Button
              size="sm"
              variant="ghost"
              className="mr-1 hidden border border-line text-ink lg:inline-flex"
              onMouseDown={(event) => event.preventDefault()}
              onClick={toggleMode}
              title={mode === 'visual' ? 'Escrever em markdown, com os sinais à vista' : 'Escrever vendo como fica'}
            >
              {mode === 'visual' ? <Code size={16} /> : <Eye size={16} />}
              {mode === 'visual' ? 'Texto puro' : 'Visual'}
            </Button>
          </>
        )}
        <ShareButton note={{ ...note, title, body }} media={media ?? []} />
        <IconButton label={note.template ? 'Deixar de ser modelo' : 'Usar como modelo'} onClick={() => void toggleTemplate()} aria-pressed={Boolean(note.template)} className={note.template ? 'text-accent-ink' : undefined}>
          <LayoutTemplate size={20} />
        </IconButton>
        <IconButton label={note.pinned ? 'Desafixar' : 'Fixar no topo'} onClick={() => void patch(db.notes, note.id, { pinned: !note.pinned })} aria-pressed={Boolean(note.pinned)}>
          {note.pinned ? <PinOff size={20} /> : <Pin size={20} />}
        </IconButton>
        {!note.trashedAt && (
          <IconButton label="Pôr na lixeira" onClick={() => void toTrash()}>
            <Trash2 size={20} />
          </IconButton>
        )}
      </header>

      <div className="flex flex-1 flex-col px-4 lg:px-0 lg:pb-6">
        {note.trashedAt && (
          <div className="mt-2 flex items-center gap-3 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm">
            <Trash2 size={16} className="shrink-0 text-muted" />
            <span className="flex-1 text-ink-2">Esta nota está na lixeira.</span>
            <Button onClick={() => void restoreFromTrash(note.id)}>
              <Undo2 size={16} /> Restaurar
            </Button>
          </div>
        )}
        {note.template && <p className="mt-2 text-xs text-muted">Modelo. Em uma nota nova, {'{{data}}'} vira a data do dia, {'{{hora}}'} a hora e {'{{dia}}'} o dia da semana.</p>}
        {/* The page: what the note is filed under, its title and its text, each on the paper's rows. */}
        <div className="paper -mx-4 mt-1 flex-1 rounded-none lg:mx-0 lg:mt-0 lg:rounded-[4px_12px_12px_4px]">
          <div className="scroll-fade-x flex h-[calc(var(--g)*2)] items-end gap-1.5 overflow-x-auto pb-2 font-sans text-[13px] whitespace-nowrap">
            <button type="button" onClick={() => setSheet('book')} className="inline-flex h-[26px] shrink-0 items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 text-ink-2 transition hover:text-ink">
              {book ? <BookSpine color={book.color} className="h-3" /> : <BookOpen size={13} />}
              {book ? book.name : 'Sem livro'}
            </button>
            {note.tags.map((t) => (
              <button key={t} type="button" onClick={() => navigate(`/?tag=${encodeURIComponent(t)}`)} className="inline-flex h-[26px] shrink-0 items-center rounded-full bg-paper px-1.5 font-medium text-accent-ink hover:underline">
                #{t}
              </button>
            ))}
            <button type="button" onClick={() => setSheet('tags')} className="inline-flex h-[26px] shrink-0 items-center gap-1 rounded-full bg-paper px-1.5 text-ink-2 transition hover:text-ink">
              <Tag size={13} /> {note.tags.length > 0 ? 'Tags' : 'Pôr tags'}
            </button>
            <span className="min-w-2 flex-1" />
            <span className="hidden shrink-0 bg-paper px-1 text-ink-2 lg:inline">{edited}</span>
          </div>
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
                startEditing(undefined, 'keep')
              }
            }}
            placeholder="Título"
            aria-label="Título"
            maxLength={200}
            className="paper-title bg-transparent text-ink outline-none placeholder:text-muted"
          />
          {editing ? (
            <Editor
              value={body}
              onChange={changeBody}
              notes={all}
              selfId={note.id}
              handle={editor}
              onBlur={flushBody}
              onOpenMedia={setViewing}
              onCursor={setCursor}
              autoFocus={startedEmpty}
              mode={mode}
              checkedToBottom={settings.checkedToBottom !== false}
            />
          ) : (
            <Body
              body={body}
              notes={all}
              onToggle={(line) => changeBody(toggleCheck(body, line, settings.checkedToBottom !== false))}
              onMissingLink={(linkTitle) => void openLinked(linkTitle)}
              onEdit={(at) => startEditing(at)}
              renderMedia={(id) => <MediaBlock id={id} onOpen={setViewing} />}
            />
          )}
        </div>

        <section className="mt-4" aria-label="Anexos">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">{attachments.length > 0 ? 'Anexos' : ''}</h2>
            <button
              type="button"
              onClick={() => setAttaching((open) => !open)}
              aria-expanded={attaching}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-sm text-ink-2 hover:bg-surface-2"
            >
              {attaching ? <X size={15} /> : <Paperclip size={15} />} {attaching ? 'Fechar' : 'Anexar'}
            </button>
          </div>
          {attaching && (
            // These keep the new attachment out of the text; Pôr no texto puts it there later.
            <div className="mt-2 flex items-center justify-around rounded-xl border border-line bg-surface py-1" aria-label="Anexar fora do texto">
              <Tool label="Foto" onClick={() => pick('outside', 'camera')}>
                <Camera size={22} />
              </Tool>
              <Tool label="Imagem" onClick={() => pick('outside', 'gallery')}>
                <ImagePlus size={22} />
              </Tool>
              <Tool label="Desenho" onClick={() => pick('outside', 'drawing')}>
                <PenLine size={22} />
              </Tool>
              <RecordTool noteId={note.id} onRecorded={() => undefined} />
            </div>
          )}
          {(attachments.length > 0 || adding > 0) && (
            <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {attachments.map((item) =>
                item.kind === 'audio' ? (
                  <li key={item.id} className="col-span-3 sm:col-span-4">
                    <MediaBlock id={item.id} />
                    <div className="mt-1 flex items-center gap-1">
                      {placed.has(item.id) && <InText />}
                      <span className="flex-1" />
                      {placed.has(item.id) ? (
                        <IconButton label="Tirar do texto" onClick={() => unplace(item.id)}>
                          <TextCursorInput size={18} className="opacity-50" />
                        </IconButton>
                      ) : (
                        <IconButton label="Pôr no texto" onClick={() => place(item.id)}>
                          <TextCursorInput size={18} />
                        </IconButton>
                      )}
                      <IconButton label="Apagar gravação" onClick={() => void removeMedia(item)}>
                        <Trash2 size={18} />
                      </IconButton>
                    </div>
                  </li>
                ) : (
                  <li key={item.id} className="relative">
                    <button type="button" onClick={() => setViewing(item)} aria-label={item.kind === 'drawing' ? 'Abrir desenho' : 'Abrir imagem'} className="block aspect-square w-full overflow-hidden rounded-xl border border-line">
                      <MediaThumb media={item} className="size-full" />
                    </button>
                    {placed.has(item.id) && <InText className="absolute bottom-1 left-1" />}
                  </li>
                ),
              )}
              {Array.from({ length: adding }, (_, index) => (
                <li key={`adding-${index}`} className="aspect-square animate-pulse rounded-xl bg-surface-2" aria-label="Preparando imagem" />
              ))}
            </ul>
          )}
        </section>

        {(outgoing.length > 0 || incoming.length > 0) && (
          <div className="mt-6 space-y-4">
            {outgoing.length > 0 && <LinkList title="Liga para" notes={outgoing} />}
            {incoming.length > 0 && <LinkList title="Citada em" notes={incoming} />}
          </div>
        )}

        <SentList note={note} />

        <p className="mt-6 text-xs text-muted">Criada em {created}</p>
      </div>

      {/* On the phone, a bar at the bottom of the screen; on the computer, at the bottom of the note's column. */}
      <nav
        aria-label="Ferramentas da nota"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:sticky lg:inset-x-auto lg:bottom-4 lg:mt-auto lg:overflow-hidden lg:rounded-xl lg:border lg:pb-0 lg:shadow-lg lg:shadow-black/30 lg:light:shadow-black/10"
      >
        {editing ? (
          <>
            <FormatBar run={run} inTable={cursor.inTable} />
            <div className="mx-auto flex max-w-3xl items-center justify-around px-2 py-1.5">
              <Tool label="Foto" onClick={() => pick('text', 'camera')}>
                <Camera size={22} />
              </Tool>
              <Tool label="Imagem" onClick={() => pick('text', 'gallery')}>
                <ImagePlus size={22} />
              </Tool>
              <Tool label="Desenho" onClick={() => pick('text', 'drawing')}>
                <PenLine size={22} />
              </Tool>
              <RecordTool noteId={note.id} onRecorded={place} />
              <Tool
                label="Pronto"
                className="text-accent-ink"
                onClick={() => {
                  flushBody()
                  setEditing(false)
                }}
              >
                <Check size={22} />
              </Tool>
            </div>
          </>
        ) : (
          <div className="mx-auto flex max-w-3xl items-center gap-2 px-3 py-2">
            <Button variant="primary" className="flex-1" onClick={() => startEditing()}>
              <Pencil size={18} /> Editar
            </Button>
            <Tool
              label="NoneTask"
              onClick={() => {
                flushBody()
                setSheet('send')
              }}
            >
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
          inText={placed.has(viewing.id)}
          onPlace={() => {
            const id = viewing.id
            setViewing(undefined)
            place(id)
          }}
          onUnplace={() => unplace(viewing.id)}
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
            void saveDrawing(note.id, strokes, background, editingId).then((saved) => {
              if (saved && !editingId) added(saved.id)
            })
          }}
        />
      )}
    </div>
  )
}

/** The mark on an attachment that is also in the text. */
function InText({ className = '' }: { className?: string }) {
  return <span className={`rounded-full bg-surface/90 px-2 py-0.5 text-[11px] font-medium text-ink-2 ${className}`}>no texto</span>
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
              className="inline-flex h-8 items-center gap-1 rounded-full bg-accent px-3 text-sm font-medium text-on-accent"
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
