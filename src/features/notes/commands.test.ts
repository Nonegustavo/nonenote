import { EditorSelection, EditorState, type TransactionSpec } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { insertMedia, insertTable, linePrefix, tableAction, wrap } from './commands'

const at = (doc: string, anchor: number, head = anchor) => EditorState.create({ doc, selection: EditorSelection.single(anchor, head) })
const apply = (state: EditorState, spec: TransactionSpec | undefined) => {
  const next = state.update(spec ?? {}).state
  return { text: next.doc.toString(), cursor: next.selection.main.head }
}

describe('format commands', () => {
  it('puts marks around the selection, and takes them off again', () => {
    const bold = apply(at('um dois', 3, 7), wrap(at('um dois', 3, 7), '**'))
    expect(bold.text).toBe('um **dois**')
    const back = at('um **dois**', 5, 9)
    expect(apply(back, wrap(back, '**')).text).toBe('um dois')
  })

  it('makes lines into a list, a checklist or a numbered list', () => {
    const state = at('a\nb', 0, 3)
    expect(apply(state, linePrefix(state, '- ')).text).toBe('- a\n- b')
    expect(apply(state, linePrefix(state, '- [ ] ')).text).toBe('- [ ] a\n- [ ] b')
    expect(apply(state, linePrefix(state, '1. ')).text).toBe('1. a\n2. b')
    const list = at('- a', 1)
    expect(apply(list, linePrefix(list, '- ')).text).toBe('a')
  })

  it('places a picture on its own line, after the cursor’s, with a line to go on writing', () => {
    const state = at('antes\ndepois', 2)
    const placed = apply(state, insertMedia(state, 'm1'))
    expect(placed.text).toBe('antes\n![](media:m1)\n\ndepois')
    expect(placed.cursor).toBe('antes\n![](media:m1)\n'.length)
    const empty = at('antes\n', 6)
    expect(apply(empty, insertMedia(empty, 'm1')).text).toBe('antes\n![](media:m1)\n')
  })

  it('adds a table and grows it from inside', () => {
    const empty = at('', 0)
    const table = apply(empty, insertTable(empty))
    expect(table.text).toBe('| Coluna 1 | Coluna 2 |\n| --- | --- |\n|  |  |')
    const inside = at(table.text, table.text.length - 2)
    expect(apply(inside, tableAction(inside, 'row')).text.split('\n')).toHaveLength(4)
    expect(apply(inside, tableAction(inside, 'column')).text.split('\n')[0]).toContain('Coluna 3')
    expect(tableAction(at('texto', 0), 'row')).toBeUndefined()
  })
})
