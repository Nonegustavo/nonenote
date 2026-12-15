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

  it('shows the marks of the line with the cursor', () => {
    const state = make('# Título\n**forte**', 'visual', 12)
    expect(visible(state)).toBe('Título\n**forte**')
  })

  it('shows every mark in the text mode, and switches', () => {
    const doc = '# Título\n**forte**'
    const state = make(doc, 'text')
    expect(visible(state)).toBe(doc)
    expect(visible(state.update({ effects: setEditMode.of('visual') }).state)).toBe('Título\nforte')
  })

  it('draws a table and a picture in place of their lines, unless the cursor is there', () => {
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
    expect(count(make(doc, 'text'))).toBe(0)
  })
})
