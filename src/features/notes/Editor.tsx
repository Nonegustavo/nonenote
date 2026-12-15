import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorSelection, EditorState, Facet, RangeSetBuilder, StateField, type Extension, type Text } from '@codemirror/state'
import { Decoration, EditorView, MatchDecorator, ViewPlugin, WidgetType, keymap, placeholder, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { FilePlus2, Link2 } from 'lucide-react'
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type { Media, Note } from '../../db/types'
import { completeLink, filterNotes, fold, openLinkAt, shownTitle, sortNotes } from './logic'
import { MEDIA_LINE } from './markdown'
import { MediaBlock } from './MediaBlock'
import { showKeyboard } from '../../lib/keyboard'

/** What the note's page can ask of the editor: focus it, and reach the editor to change the text. */
export interface EditorHandle {
  focus: (where?: 'end' | 'keep') => void
  view: () => EditorView | null
}

/** Where the cursor is, for the bar of marks: in a table or not. */
export interface CursorInfo {
  inTable: boolean
}

/**
 * The note's text while writing: Markdown with its marks in view, the formatting shown as it goes
 * (headings bigger, **bold** bold, the marks themselves faded), on the page's grid. Pictures and drawings
 * placed in the text show under their line. Typing [[ opens the list of notes to link.
 */
export function Editor({
  value,
  onChange,
  notes,
  selfId,
  handle,
  onBlur,
  onOpenMedia,
  onCursor,
  autoFocus,
}: {
  value: string
  onChange: (value: string) => void
  notes: Note[]
  selfId: string
  handle: Ref<EditorHandle>
  onBlur: () => void
  onOpenMedia: (media: Media) => void
  onCursor?: (info: CursorInfo) => void
  autoFocus?: boolean
}) {
  const host = useRef<HTMLDivElement>(null)
  const wrapper = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const [open, setOpen] = useState<{ typed: string; cursor: number; top: number }>()
  // The latest callbacks, for the editor made once.
  const latest = useRef({ onChange, onBlur, onOpenMedia, onCursor })
  useEffect(() => {
    latest.current = { onChange, onBlur, onOpenMedia, onCursor }
  })

  useEffect(() => {
    if (!host.current) return
    const track = (update: ViewUpdate) => {
      const state = update.state
      const head = state.selection.main.head
      const line = state.doc.lineAt(head)
      latest.current.onCursor?.({ inTable: /^\s*\|/.test(line.text) })
      const link = update.view.hasFocus ? openLinkAt(line.text, head - line.from) : undefined
      if (!link) {
        setOpen(undefined)
        return
      }
      // Measured after the update, when the editor can tell where the cursor is on the screen.
      update.view.requestMeasure({
        read: (v) => {
          const coords = v.coordsAtPos(head)
          const box = wrapper.current?.getBoundingClientRect()
          return coords && box ? coords.bottom - box.top : 0
        },
        write: (top) => setOpen({ typed: link.typed, cursor: head, top }),
      })
    }
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          markdown({ base: markdownLanguage }),
          syntaxHighlighting(noteHighlight),
          EditorView.lineWrapping,
          placeholder('Escreva aqui. # faz um título, **negrito**, - [ ] uma caixa de marcar e [[ liga outra nota.'),
          EditorView.contentAttributes.of({ 'aria-label': 'Texto da nota', autocapitalize: 'sentences', autocorrect: 'on', spellcheck: 'true' }),
          noteTheme,
          wikiLinks,
          marked,
          tableLines,
          mediaOpener.of((media) => latest.current.onOpenMedia(media)),
          mediaField,
          EditorView.updateListener.of((update) => {
            if (update.docChanged) latest.current.onChange(update.state.doc.toString())
            if (update.docChanged || update.selectionSet || update.focusChanged) track(update)
            if (update.focusChanged && !update.view.hasFocus) {
              // A tap on a suggestion blurs first; it keeps the list long enough to be picked.
              setTimeout(() => setOpen(undefined), 150)
              latest.current.onBlur()
            }
          }),
        ],
      }),
    })
    viewRef.current = view
    if (autoFocus) {
      view.dispatch({ selection: EditorSelection.cursor(view.state.doc.length) })
      view.focus()
      showKeyboard()
    }
    return () => {
      view.destroy()
      viewRef.current = null
    }
    // The editor is made once; the text from outside follows below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Another device (or a renamed link) changed the text: the editor shows it.
  useEffect(() => {
    const view = viewRef.current
    if (!view || view.state.doc.toString() === value) return
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
  }, [value])

  useImperativeHandle(handle, () => ({
    focus: (where = 'keep') => {
      const view = viewRef.current
      if (!view) return
      if (where === 'end') view.dispatch({ selection: EditorSelection.cursor(view.state.doc.length), scrollIntoView: true })
      view.focus()
    },
    view: () => viewRef.current,
  }))

  const suggestions = useMemo(() => {
    if (!open) return []
    return sortNotes(filterNotes(notes, { query: open.typed }).filter((note) => note.id !== selfId && note.title.trim())).slice(0, 6)
  }, [open, notes, selfId])
  const typed = open?.typed.trim() ?? ''
  const exists = typed && notes.some((note) => fold(note.title) === fold(typed))

  const pick = (title: string) => {
    const view = viewRef.current
    if (!view || !open) return
    const line = view.state.doc.lineAt(open.cursor)
    const next = completeLink(line.text, open.cursor - line.from, title)
    view.dispatch({ changes: { from: line.from, to: line.to, insert: next.text }, selection: EditorSelection.cursor(line.from + next.cursor) })
    view.focus()
    setOpen(undefined)
  }

  return (
    <div ref={wrapper} className="relative">
      <div ref={host} className="min-h-[calc(var(--g)*4)]" />
      {open && (suggestions.length > 0 || typed) && (
        <ul role="listbox" aria-label="Ligar a uma nota" style={{ top: open.top + 4 }} className="absolute inset-x-0 z-20 overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
          {suggestions.map((note) => (
            <li key={note.id}>
              <button type="button" role="option" aria-selected={false} onMouseDown={(event) => event.preventDefault()} onClick={() => pick(note.title.trim())} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-surface-2">
                <Link2 size={15} className="shrink-0 text-muted" />
                <span className="truncate">{shownTitle(note)}</span>
              </button>
            </li>
          ))}
          {typed && !exists && (
            <li>
              <button type="button" role="option" aria-selected={false} onMouseDown={(event) => event.preventDefault()} onClick={() => pick(typed)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-ink-2 hover:bg-surface-2">
                <FilePlus2 size={15} className="shrink-0 text-muted" />
                <span className="truncate">Ligar a uma nota nova: “{typed}”</span>
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

// --- How the text looks -------------------------------------------------------------------------

const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace'

const noteHighlight = HighlightStyle.define([
  { tag: tags.heading1, fontSize: '1.25rem', fontWeight: '600' },
  { tag: tags.heading2, fontSize: '1.125rem', fontWeight: '600' },
  { tag: [tags.heading3, tags.heading4, tags.heading5, tags.heading6], fontWeight: '600', color: 'var(--ink-2)' },
  { tag: tags.heading, fontWeight: '600' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through', color: 'var(--muted)' },
  { tag: tags.monospace, fontFamily: MONO, fontSize: '0.9em', backgroundColor: 'var(--surface-2)', borderRadius: '3px' },
  { tag: tags.quote, color: 'var(--ink-2)', fontStyle: 'italic' },
  { tag: [tags.link, tags.url], color: 'var(--accent-ink)' },
  // The marks themselves (# * ` > - | and the like): in view, but faded.
  { tag: [tags.processingInstruction, tags.contentSeparator, tags.labelName], color: 'var(--muted)', fontWeight: '400', fontStyle: 'normal', textDecoration: 'none' },
  { tag: tags.atom, color: 'var(--accent-ink)' },
])

const noteTheme = EditorView.theme({
  '&': { backgroundColor: 'transparent', fontSize: '1rem' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'inherit', lineHeight: 'var(--g)', overflow: 'visible' },
  '.cm-content': { padding: '0', minHeight: 'calc(var(--g) * 4)', caretColor: 'var(--accent-ink)' },
  '.cm-line': { padding: '0', lineHeight: 'var(--g)' },
  '.cm-placeholder': { color: 'var(--muted)' },
  '.cm-cursor': { borderLeftColor: 'var(--accent-ink)', borderLeftWidth: '2px' },
  '.cm-wikilink': { color: 'var(--accent-ink)', fontWeight: '500' },
  '.cm-marked': { backgroundColor: 'color-mix(in oklab, var(--book-amber) 30%, transparent)', borderRadius: '3px' },
  '.cm-table-line': { fontFamily: MONO, fontSize: '0.875rem' },
  '.cm-media-line': { fontSize: '0.75rem', color: 'var(--muted)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': { backgroundColor: 'color-mix(in oklab, var(--accent) 25%, transparent) !important' },
})

/** [[links]] to other notes, in the accent color. */
const wikiLinks = matchPlugin(/\[\[[^[\]\n]+?\]\]/g, 'cm-wikilink')

/** ==marked== words. */
const marked = matchPlugin(/==[^=\n]+==/g, 'cm-marked')

function matchPlugin(regexp: RegExp, className: string): Extension {
  const decorator = new MatchDecorator({ regexp, decoration: Decoration.mark({ class: className }) })
  return ViewPlugin.define(
    (view) => {
      const plugin = {
        decorations: decorator.createDeco(view),
        update(update: ViewUpdate) {
          plugin.decorations = decorator.updateDeco(update, plugin.decorations)
        },
      }
      return plugin
    },
    { decorations: (plugin) => plugin.decorations },
  )
}

const tableLine = Decoration.line({ class: 'cm-table-line' })

function tableDeco(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to; ) {
      const line = view.state.doc.lineAt(pos)
      if (/^\s*\|.*\|\s*$/.test(line.text)) builder.add(line.from, line.from, tableLine)
      pos = line.to + 1
    }
  }
  return builder.finish()
}

/** A table's lines in a fixed-width font, so its columns line up. */
const tableLines = ViewPlugin.define(
  (view) => {
    const plugin = {
      decorations: tableDeco(view),
      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged) plugin.decorations = tableDeco(update.view)
      },
    }
    return plugin
  },
  { decorations: (plugin) => plugin.decorations },
)

// --- Pictures in the text -----------------------------------------------------------------------

/** What a tap on a picture in the editor does. */
const mediaOpener = Facet.define<(media: Media) => void, (media: Media) => void>({ combine: (values) => values[0] ?? (() => {}) })

class MediaWidget extends WidgetType {
  private root?: Root
  constructor(readonly id: string) {
    super()
  }
  eq(other: MediaWidget) {
    return other.id === this.id
  }
  toDOM(view: EditorView) {
    const element = document.createElement('div')
    element.className = 'cm-media'
    element.contentEditable = 'false'
    this.root = createRoot(element)
    this.root.render(<MediaBlock id={this.id} onOpen={view.state.facet(mediaOpener)} />)
    return element
  }
  destroy() {
    const root = this.root
    // Not while the editor is still drawing.
    if (root) queueMicrotask(() => root.unmount())
  }
  ignoreEvent() {
    return true
  }
}

const mediaLine = Decoration.line({ class: 'cm-media-line' })

function mediaDeco(doc: Text): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  for (let number = 1; number <= doc.lines; number++) {
    const line = doc.line(number)
    if (!line.text.includes('](media:')) continue
    const match = MEDIA_LINE.exec(line.text)
    if (!match) continue
    builder.add(line.from, line.from, mediaLine)
    builder.add(line.to, line.to, Decoration.widget({ widget: new MediaWidget(match[1]), block: true, side: 1 }))
  }
  return builder.finish()
}

/** The pictures under their lines (a block widget, so it comes from the state). */
const mediaField = StateField.define<DecorationSet>({
  create: (state) => mediaDeco(state.doc),
  update: (deco, tr) => (tr.docChanged ? mediaDeco(tr.state.doc) : deco),
  provide: (field) => EditorView.decorations.from(field),
})
