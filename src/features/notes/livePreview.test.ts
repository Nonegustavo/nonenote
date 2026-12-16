import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { blocksField, lineDeco, livePreview, setEditMode, setFocused, type EditMode } from './livePreview'

const context = { notes: () => [], openMedia: () => {}, toggle: () => {} }

const make = (doc: string, mode: EditMode = 'visual', cursor?: number) => {
  let state = EditorState.create({ doc, extensions: livePreview(mode, context) })
  if (cursor !== undefined) state = state.update({ selection: EditorSelection.cursor(cursor), effects: setFocused.of(true) }).state
  return state
}

/** The text left in view: what the hiding decorations leave out. */
const visible = (state: EditorState) => {
  const { all } = lineDeco(state)
  const doc = state.doc.toString()
  let out = ''
  let at = 0
  const iter = all.iter()
  while (iter.value) {
    if (iter.to > iter.from && iter.value.spec.widget === undefined && !iter.value.spec.class) {
      out += doc.slice(at, iter.from)
      at = Math.max(at, iter.to)
    } else if (iter.to > iter.from && iter.value.spec.widget) {
      out += doc.slice(at, iter.from) + '◻'
      at = Math.max(at, iter.to)
    }
    iter.next()
  }
  return out + doc.slice(at)
}

describe('visual mode', () => {
  it('hides the marks of every line when not writing', () => {
    expect(visible(make('# Título\n**forte** e [[Outra]]\n- [ ] leite'))).toBe('Título\nforte e Outra\n◻leite')
  })

  it('keeps the line with the cursor as it reads', () => {
    const state = make('# Título\n**forte**\n2. item', 'visual', 12)
    expect(visible(state)).toBe('Título\nforte\n◻item')
  })

  it('shows the marks of a code fence while the cursor is on it', () => {
    expect(visible(make('```\ncódigo\n```', 'visual', 1))).toBe('```\ncódigo\n')
  })

  it('shows every mark in the text mode, and switches', () => {
    const doc = '# Título\n**forte**'
    const state = make(doc, 'text')
    expect(visible(state)).toBe(doc)
    expect(visible(state.update({ effects: setEditMode.of('visual') }).state)).toBe('Título\nforte')
  })

  it('draws a table in place of its lines unless the cursor is there, and a picture always', () => {
    const doc = 'antes\n| a | b |\n| - | - |\n| 1 | 2 |\n![](media:abc)\ndepois'
    const count = (state: EditorState) => {
      let replaced = 0
      const iter = state.field(blocksField).iter()
      while (iter.value) {
        if (iter.to > iter.from) replaced++
        iter.next()
      }
      return replaced
    }
    expect(count(make(doc))).toBe(2)
    expect(count(make(doc, 'visual', 10))).toBe(1)
    expect(count(make(doc, 'visual', 40))).toBe(2)
    expect(count(make(doc, 'text'))).toBe(0)
  })
})

describe('attachments in the visual mode', () => {
  const doc = 'antes\n![](media:abc)\ndepois'
  const type = (state: EditorState, at: number, text: string) =>
    state.update({ changes: { from: at, insert: text }, selection: { anchor: at + text.length }, userEvent: 'input.type' }).state
  const del = (state: EditorState, from: number, to: number) => state.update({ changes: { from, to }, userEvent: 'delete.backward' }).state

  it('puts what is typed at either end of its line on a line of its own', () => {
    expect(type(make(doc), 20, 'x').doc.toString()).toBe('antes\n![](media:abc)\nx\ndepois')
    expect(type(make(doc), 6, 'x').doc.toString()).toBe('antes\nx\n![](media:abc)\ndepois')
  })

  it('takes it out of the text whole when a delete reaches into its line', () => {
    // Backspace at the start of the line under it.
    const after = del(make(doc), 20, 21)
    expect(after.doc.toString()).toBe('antes\ndepois')
    expect(after.selection.main.head).toBe(6)
    // Delete at the end of the line over it.
    expect(del(make(doc), 5, 6).doc.toString()).toBe('antes\ndepois')
  })

  it('leaves the text mode alone', () => {
    expect(del(make(doc, 'text'), 20, 21).doc.toString()).toBe('antes\n![](media:abc)depois')
  })
})
