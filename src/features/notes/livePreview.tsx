import { EditorState, Facet, StateEffect, StateField, type Extension, type Range as CMRange, type Text, type Transaction, type TransactionSpec } from '@codemirror/state'
import { X } from 'lucide-react'
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { createRoot, type Root } from 'react-dom/client'
import type { Media, Note } from '../../db/types'
import { Body } from './Body'
import { MEDIA_LINE } from './markdown'
import { MediaBlock } from './MediaBlock'
import { previewLines, type LinePreview } from './preview'

/**
 * The two ways of writing a note: `visual`, the text as it reads (the marks of Markdown out of view, on
 * the line with the cursor too, lists with dots, checklists with boxes, tables and attachments drawn), and
 * `text`, the plain Markdown with every mark in view.
 */
export type EditMode = 'visual' | 'text'

/** Switches the editor between the two ways of writing. */
export const setEditMode = StateEffect.define<EditMode>()

export const editModeField = StateField.define<EditMode>({
  create: () => 'visual',
  update: (mode, tr) => tr.effects.reduce((current, effect) => (effect.is(setEditMode) ? effect.value : current), mode),
})

/** Whether the editor has the focus (the line with the cursor shows its marks only while writing). */
export const setFocused = StateEffect.define<boolean>()
const focusedField = StateField.define<boolean>({
  create: () => false,
  update: (focused, tr) => tr.effects.reduce((current, effect) => (effect.is(setFocused) ? effect.value : current), focused),
})
const focusTracker = EditorView.focusChangeEffect.of((_, focusing) => setFocused.of(focusing))

/** What the drawings in the text need from the note's page. */
export interface PreviewContext {
  notes: () => Note[]
  openMedia: (media: Media) => void
  /** Ticks or unticks the item on that line (counted from 0). */
  toggle: (view: EditorView, line: number) => void
}

export const previewContext = Facet.define<PreviewContext, PreviewContext>({
  combine: (values) => values[0] ?? { notes: () => [], openMedia: () => {}, toggle: () => {} },
})

/** The numbers (from 1) of the lines that hold the cursor or the selection, while writing. */
function activeLines(state: EditorState): Set<number> {
  const lines = new Set<number>()
  if (!state.field(focusedField)) return lines
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number
    const last = state.doc.lineAt(range.to).number
    for (let number = first; number <= last; number++) lines.add(number)
  }
  return lines
}

// --- Pictures and tables: blocks, so they come from the state -----------------------------------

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
    const context = view.state.facet(previewContext)
    this.root.render(
      <InTextMedia
        id={this.id}
        onOpen={context.openMedia}
        onTakeOut={() => {
          // Out of the text only: the attachment stays in the note's attachments.
          const line = view.state.doc.lineAt(view.posAtDOM(element))
          view.dispatch(takeOutLine(view.state, line.number))
        }}
      />,
    )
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

/** An attachment in the text while writing: as on the page, with a way to take it out of the text. */
function InTextMedia({ id, onOpen, onTakeOut }: { id: string; onOpen: (media: Media) => void; onTakeOut: () => void }) {
  return (
    <div className="relative">
      <MediaBlock id={id} onOpen={onOpen} />
      <button
        type="button"
        aria-label="Tirar do texto (fica nos anexos)"
        title="Tirar do texto (fica nos anexos)"
        onMouseDown={(event) => event.preventDefault()}
        onClick={onTakeOut}
        className="absolute top-1 right-1 flex size-8 items-center justify-center rounded-full border border-line bg-surface/90 text-ink-2 shadow-sm"
      >
        <X size={16} />
      </button>
    </div>
  )
}

/** Takes one line (and its line break) out of the text, the cursor staying where the line was. */
export function takeOutLine(state: EditorState, number: number): TransactionSpec {
  const line = state.doc.line(number)
  const from = number < state.doc.lines ? line.from : Math.max(0, line.from - 1)
  const to = number < state.doc.lines ? line.to + 1 : line.to
  return { changes: { from, to }, selection: { anchor: Math.min(from, state.doc.length - (to - from)) }, userEvent: 'delete.media' }
}

/** A table as it reads; a tap puts the cursor in it, and its lines come back as Markdown. */
class TableWidget extends WidgetType {
  private root?: Root
  constructor(readonly source: string) {
    super()
  }
  eq(other: TableWidget) {
    return other.source === this.source
  }
  toDOM(view: EditorView) {
    const element = document.createElement('div')
    element.className = 'cm-preview-table'
    element.contentEditable = 'false'
    element.addEventListener('mousedown', (event) => {
      if ((event.target as HTMLElement).closest('a')) return
      event.preventDefault()
      const at = view.posAtDOM(element)
      // The end of the header's first cell: inside the table, where typing is safe.
      const line = view.state.doc.lineAt(at)
      const cell = line.text.indexOf('|', line.text.indexOf('|') + 1)
      view.dispatch({ selection: { anchor: cell > 0 ? line.from + cell - 1 : line.from } })
      view.focus()
    })
    this.root = createRoot(element)
    this.root.render(<Body body={this.source} notes={view.state.facet(previewContext).notes()} onToggle={() => {}} onMissingLink={() => {}} onEdit={() => {}} />)
    return element
  }
  destroy() {
    const root = this.root
    if (root) queueMicrotask(() => root.unmount())
  }
  ignoreEvent() {
    return true
  }
}

const mediaLine = Decoration.line({ class: 'cm-media-line' })

function blockDeco(state: EditorState): DecorationSet {
  const doc = state.doc
  const visual = state.field(editModeField) === 'visual'
  const active = visual ? activeLines(state) : new Set<number>()
  const ranges: CMRange<Decoration>[] = []
  const previews = visual ? previewLines(doc.toString().split('\n')) : undefined
  for (let number = 1; number <= doc.lines; number++) {
    const line = doc.line(number)
    if (previews?.[number - 1]?.kind === 'table') {
      // The whole table, unless the cursor is in it.
      let last = number
      while (last < doc.lines && previews[last]?.kind === 'table') last++
      const inside = [...active].some((n) => n >= number && n <= last)
      if (!inside) {
        const end = doc.line(last)
        ranges.push(Decoration.replace({ widget: new TableWidget(doc.sliceString(line.from, end.to)), block: true }).range(line.from, end.to))
      }
      number = last
      continue
    }
    if (!line.text.includes('](media:')) continue
    const match = MEDIA_LINE.exec(line.text)
    if (!match) continue
    if (visual) {
      // Only the attachment, the cursor on its line or not: the line of Markdown never shows here.
      ranges.push(Decoration.replace({ widget: new MediaWidget(match[1]), block: true }).range(line.from, line.to))
    } else {
      ranges.push(mediaLine.range(line.from))
      ranges.push(Decoration.widget({ widget: new MediaWidget(match[1]), block: true, side: 1 }).range(line.to))
    }
  }
  return Decoration.set(ranges, true)
}

export const blocksField = StateField.define<DecorationSet>({
  create: (state) => blockDeco(state),
  update: (deco, tr) => {
    const changed =
      tr.docChanged ||
      tr.selection !== undefined ||
      tr.effects.some((effect) => effect.is(setEditMode) || effect.is(setFocused))
    return changed ? blockDeco(tr.state) : deco.map(tr.changes)
  },
  provide: (field) => [
    EditorView.decorations.from(field),
    // The cursor steps over an attachment whole, never into its line of Markdown.
    EditorView.atomicRanges.of((view) => {
      const ranges: CMRange<Decoration>[] = []
      const iter = view.state.field(field).iter()
      for (; iter.value; iter.next()) if (iter.value.spec.widget instanceof MediaWidget) ranges.push(iter.value.range(iter.from, iter.to))
      return Decoration.set(ranges)
    }),
  ],
})

/** The lines of the text that hold an attachment, as the visual mode draws them. */
function mediaLineAt(state: EditorState, pos: number) {
  const line = state.doc.lineAt(pos)
  return MEDIA_LINE.test(line.text) ? line : undefined
}

/**
 * In the visual mode an attachment's line shows only the attachment, so what is typed or deleted next to
 * it mustn't land inside its Markdown: typing at either end goes on a line of its own, and a delete that
 * reaches into the line (Backspace at the start of the line under it, say) takes the attachment out of the
 * text whole. The attachment itself stays in the note's attachments.
 */
const guardMediaLines = EditorState.transactionFilter.of((tr: Transaction) => {
  if (!tr.docChanged || tr.startState.field(editModeField) !== 'visual') return tr
  const input = tr.isUserEvent('input')
  const deleting = tr.isUserEvent('delete') && !tr.isUserEvent('delete.media')
  if (!input && !deleting) return tr
  const changes: { from: number; to: number; insert: string }[] = []
  tr.changes.iterChanges((from, to, _fromB, _toB, inserted) => changes.push({ from, to, insert: inserted.toString() }))
  if (changes.length !== 1) return tr
  const { from, to, insert } = changes[0]
  const state = tr.startState
  if (input && from === to && insert && !insert.startsWith('\n') && !insert.endsWith('\n')) {
    const line = mediaLineAt(state, from)
    if (!line) return tr
    if (from === line.to) return { changes: { from, insert: `\n${insert}` }, selection: { anchor: from + 1 + insert.length }, userEvent: 'input' }
    if (from === line.from) return { changes: { from, insert: `${insert}\n` }, selection: { anchor: from + insert.length }, userEvent: 'input' }
    return tr
  }
  if (deleting && !insert) {
    let start = from
    let end = to
    for (let pos = from; pos <= to; ) {
      const line = state.doc.lineAt(pos)
      // Only a line the delete reaches into, not one it takes whole already.
      if (MEDIA_LINE.test(line.text) && !(from <= line.from && to >= line.to) && to >= line.from && from <= line.to) {
        start = Math.min(start, line.from)
        end = Math.max(end, line.to)
        // Its line break goes too, unless the delete already took the one before it.
        if (start === line.from && end === line.to) {
          if (line.to < state.doc.length) end = line.to + 1
          else if (line.from > 0) start = line.from - 1
        }
      }
      pos = line.to + 1
    }
    if (start === from && end === to) return tr
    return { changes: { from: start, to: end }, selection: { anchor: start }, userEvent: 'delete.media', scrollIntoView: true }
  }
  return tr
})

// --- The marks of each line ---------------------------------------------------------------------

class BulletWidget extends WidgetType {
  eq() {
    return true
  }
  toDOM() {
    const element = document.createElement('span')
    element.className = 'cm-pv-cell'
    element.setAttribute('aria-hidden', 'true')
    element.innerHTML = '<span class="cm-pv-dot"></span>'
    return element
  }
}

class CheckWidget extends WidgetType {
  constructor(readonly checked: boolean) {
    super()
  }
  eq(other: CheckWidget) {
    return other.checked === this.checked
  }
  toDOM(view: EditorView) {
    const element = document.createElement('span')
    element.className = 'cm-pv-cell cm-pv-check'
    element.setAttribute('role', 'checkbox')
    element.setAttribute('aria-checked', String(this.checked))
    element.setAttribute('aria-label', this.checked ? 'Desmarcar' : 'Marcar')
    element.innerHTML = `<span class="cm-pv-box${this.checked ? ' is-checked' : ''}">${
      this.checked ? '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>' : ''
    }</span>`
    element.addEventListener('mousedown', (event) => {
      event.preventDefault()
      const line = view.state.doc.lineAt(view.posAtDOM(element))
      view.state.facet(previewContext).toggle(view, line.number - 1)
    })
    return element
  }
  ignoreEvent() {
    return true
  }
}

class RuleWidget extends WidgetType {
  eq() {
    return true
  }
  toDOM() {
    const element = document.createElement('span')
    element.className = 'cm-pv-rule'
    element.setAttribute('aria-hidden', 'true')
    return element
  }
}

class NumberWidget extends WidgetType {
  constructor(readonly label: string) {
    super()
  }
  eq(other: NumberWidget) {
    return other.label === this.label
  }
  toDOM() {
    const element = document.createElement('span')
    element.className = 'cm-pv-cell cm-pv-number'
    element.textContent = this.label
    return element
  }
}

const LIST_KINDS = new Set<LinePreview['kind']>(['bullet', 'check', 'numbered'])
const bullet = Decoration.replace({ widget: new BulletWidget() })
const check = Decoration.replace({ widget: new CheckWidget(false) })
const checked = Decoration.replace({ widget: new CheckWidget(true) })
const rule = Decoration.replace({ widget: new RuleWidget() })
const hide = Decoration.replace({})
const done = Decoration.mark({ class: 'cm-pv-done' })
const LINE_CLASS: Partial<Record<LinePreview['kind'], string>> = {
  quote: 'cm-pv-quote',
  code: 'cm-pv-code',
  fence: 'cm-pv-fence',
}

/** The line's drawings and hidden marks, and (apart) the hidden ones alone, which the cursor steps over whole. */
export function lineDeco(state: EditorState): { all: DecorationSet; atomic: DecorationSet } {
  if (state.field(editModeField) !== 'visual') return { all: Decoration.none, atomic: Decoration.none }
  const doc: Text = state.doc
  const active = activeLines(state)
  const previews = previewLines(doc.toString().split('\n'))
  const ranges: CMRange<Decoration>[] = []
  previews.forEach((preview, index) => {
    const line = doc.line(index + 1)
    const lineClass = LINE_CLASS[preview.kind]
    // Code keeps its box even with the cursor in it.
    if (lineClass) ranges.push(Decoration.line({ class: lineClass }).range(line.from))
    // The line with the cursor reads as the others; only a fence (```) shows its marks while on it.
    if ((preview.kind === 'fence' && active.has(index + 1)) || preview.kind === 'table' || preview.kind === 'media' || preview.kind === 'code') return
    if (preview.kind === 'rule') {
      if (line.length > 0) ranges.push(rule.range(line.from, line.to))
      return
    }
    if (LIST_KINDS.has(preview.kind)) {
      // As on the page: the mark in the row's first square, and the words wrapping under the words.
      ranges.push(Decoration.line({ attributes: { style: `padding-left: calc(var(--g) * ${preview.indent + 1}); text-indent: calc(var(--g) * -1)` } }).range(line.from))
    } else if (preview.indent > 0) ranges.push(Decoration.line({ attributes: { style: `padding-left: calc(var(--g) * ${preview.indent})` } }).range(line.from))
    const prefix = preview.prefix
    if (prefix && prefix.to > prefix.from) {
      const decoration =
        prefix.draw === 'bullet'
          ? bullet
          : prefix.draw === 'check'
            ? check
            : prefix.draw === 'checked'
              ? checked
              : prefix.draw === 'number'
                ? Decoration.replace({ widget: new NumberWidget(prefix.label ?? '') })
                : hide
      ranges.push(decoration.range(line.from + prefix.from, line.from + prefix.to))
    }
    if (preview.doneFrom !== undefined && preview.doneFrom < line.length) ranges.push(done.range(line.from + preview.doneFrom, line.to))
    for (const [from, to] of preview.hidden) if (to > from) ranges.push(hide.range(line.from + from, line.from + to))
  })
  const all = Decoration.set(ranges, true)
  const atomic = Decoration.set(
    ranges.filter((range) => range.from < range.to && range.value !== done),
    true,
  )
  return { all, atomic }
}

const linesPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    atomic: DecorationSet
    constructor(view: EditorView) {
      ;({ all: this.decorations, atomic: this.atomic } = lineDeco(view.state))
    }
    update(update: ViewUpdate) {
      const switched = update.transactions.some((tr) => tr.effects.some((effect) => effect.is(setEditMode) || effect.is(setFocused)))
      if (update.docChanged || update.selectionSet || switched) ({ all: this.decorations, atomic: this.atomic } = lineDeco(update.state))
    }
  },
  {
    decorations: (plugin) => plugin.decorations,
    // The arrows step over a hidden mark at once, as over one letter.
    provide: (plugin) => EditorView.atomicRanges.of((view) => view.plugin(plugin)?.atomic ?? Decoration.none),
  },
)

const previewTheme = EditorView.theme({
  // A row of the paper; what is drawn in it sits a little high, by the text on the row's rule (--rule-at).
  '.cm-pv-cell': { display: 'inline-flex', boxSizing: 'border-box', width: 'var(--g)', height: 'var(--g)', paddingBottom: '2px', alignItems: 'center', justifyContent: 'center', verticalAlign: 'top' },
  // A number sits on the line's baseline, as text does (the indent of a list's first line isn't its own).
  '.cm-pv-number': { display: 'inline-block', height: 'auto', paddingBottom: '0', verticalAlign: 'baseline', textAlign: 'center', textIndent: '0', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' },
  '.cm-pv-dot': { width: '6px', height: '6px', borderRadius: '9999px', backgroundColor: 'var(--ink-2)' },
  '.cm-pv-check': { cursor: 'pointer', paddingBottom: '6px' },
  '.cm-pv-box': {
    display: 'flex',
    width: '16px',
    height: '16px',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '4px',
    border: '2px solid var(--accent-ink)',
    color: 'var(--on-accent)',
  },
  '.cm-pv-box.is-checked': { backgroundColor: 'var(--accent)' },
  '.cm-pv-done': { color: 'var(--ink-2)', textDecoration: 'line-through' },
  '.cm-pv-rule': { display: 'inline-block', width: '100%', height: '1px', verticalAlign: 'middle', backgroundColor: 'var(--baseline)' },
  '.cm-pv-quote': { paddingLeft: '12px !important', boxShadow: 'inset 3px 0 var(--baseline)', color: 'var(--ink-2)', fontStyle: 'italic' },
  '.cm-pv-code': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.875rem', backgroundColor: 'var(--plane)', paddingLeft: '8px !important' },
  '.cm-pv-fence': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.875rem', backgroundColor: 'var(--plane)', paddingLeft: '8px !important', color: 'var(--muted)' },
  '.cm-preview-table': { cursor: 'text', overflowX: 'auto', fontFamily: 'var(--sans)' },
})

/** The visual mode, and the pictures and tables of both modes. Start in `mode`. */
export function livePreview(mode: EditMode, context: PreviewContext): Extension {
  return [editModeField.init(() => mode), focusedField, focusTracker, previewContext.of(context), blocksField, guardMediaLines, linesPlugin, previewTheme]
}
