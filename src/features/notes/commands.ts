import { EditorSelection, type EditorState, type TransactionSpec } from '@codemirror/state'
import { NEW_TABLE, addTableColumn, addTableRow, formatTable, mediaRef, tableAt } from './markdown'

/**
 * The bar of marks under the editor: each button changes the text where the cursor is. Each one takes
 * the editor's state and gives back the change, so they can be tested without a screen.
 */

/** Puts **marks** around the selected words, or takes them off; with nothing selected, a pair with the cursor in it. */
export function wrap(state: EditorState, mark: string): TransactionSpec {
  return state.changeByRange((range) => {
    const before = state.sliceDoc(range.from - mark.length, range.from)
    const after = state.sliceDoc(range.to, range.to + mark.length)
    if (before === mark && after === mark) {
      return {
        changes: [
          { from: range.from - mark.length, to: range.from },
          { from: range.to, to: range.to + mark.length },
        ],
        range: EditorSelection.range(range.from - mark.length, range.to - mark.length),
      }
    }
    return {
      changes: [
        { from: range.from, insert: mark },
        { from: range.to, insert: mark },
      ],
      range: EditorSelection.range(range.from + mark.length, range.to + mark.length),
    }
  })
}

const PREFIXES = /^(\s*)(#{1,6}\s+|>\s?|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+)?/

/**
 * Starts each selected line with a mark (# , - , - [ ] , 1. , > ), in place of the one it had; a line
 * that already had this mark loses it.
 */
export function linePrefix(state: EditorState, prefix: string): TransactionSpec {
  const changes: { from: number; to: number; insert: string }[] = []
  const seen = new Set<number>()
  let number = 1
  for (const range of state.selection.ranges) {
    for (let pos = range.from; pos <= range.to; ) {
      const line = state.doc.lineAt(pos)
      pos = line.to + 1
      if (seen.has(line.number)) continue
      seen.add(line.number)
      const match = PREFIXES.exec(line.text)!
      const indent = match[1]
      const current = match[2] ?? ''
      const wanted = prefix === '1. ' ? `${number++}. ` : prefix
      const same = current.trim() && current.replace(/\d+/, '1').replace(/\[[xX]\]/, '[ ]').trim() === prefix.trim()
      changes.push({ from: line.from + indent.length, to: line.from + indent.length + current.length, insert: same ? '' : wanted })
    }
  }
  return { changes, scrollIntoView: true }
}

/**
 * Puts lines of text on lines of their own at the cursor: on the cursor's line when it's empty, or
 * after it. The cursor goes `cursorAt` characters into what was put, or to its end.
 */
export function insertBlock(state: EditorState, text: string, cursorAt = text.length): TransactionSpec {
  const line = state.doc.lineAt(state.selection.main.head)
  if (!line.text.trim()) {
    return { changes: { from: line.from, to: line.to, insert: text }, selection: EditorSelection.cursor(line.from + cursorAt), scrollIntoView: true }
  }
  return { changes: { from: line.to, insert: `\n${text}` }, selection: EditorSelection.cursor(line.to + 1 + cursorAt), scrollIntoView: true }
}

/** Places a picture, drawing or recording in the text, on its own line, with an empty line after it to go on writing. */
export function insertMedia(state: EditorState, id: string): TransactionSpec {
  const ref = mediaRef(id)
  const line = state.doc.lineAt(state.selection.main.head)
  const next = line.number < state.doc.lines ? state.doc.line(line.number + 1) : undefined
  const tail = next && !next.text.trim() ? '' : '\n'
  return insertBlock(state, `${ref}${tail}`, ref.length + 1)
}

/** Puts [[ at the cursor (or around the selected words), so the list of notes opens. */
export function startLink(state: EditorState): TransactionSpec {
  const range = state.selection.main
  if (!range.empty) {
    return {
      changes: [
        { from: range.from, insert: '[[' },
        { from: range.to, insert: ']]' },
      ],
      selection: EditorSelection.cursor(range.to + 4),
    }
  }
  const before = state.sliceDoc(Math.max(0, range.from - 1), range.from)
  const space = before && !/\s/.test(before) ? ' ' : ''
  return { changes: { from: range.from, insert: `${space}[[` }, selection: EditorSelection.cursor(range.from + space.length + 2) }
}

/** A new table on lines of its own, with the cursor in its first cell. */
export const insertTable = (state: EditorState): TransactionSpec => insertBlock(state, NEW_TABLE, 2)

/** The table the cursor is in: its lines (numbers, 1-based) and the cursor's line in it. */
function tableOfCursor(state: EditorState) {
  const head = state.selection.main.head
  const lines = state.doc.toString().split('\n')
  const at = state.doc.lineAt(head).number - 1
  const table = tableAt(lines, at)
  if (!table) return undefined
  const from = state.doc.line(table.from + 1).from
  const to = state.doc.line(table.to).to
  return { lines: lines.slice(table.from, table.to), row: at - table.from, from, to }
}

/** In a table: a row under the cursor's, a column at the end, or the columns lined up. */
export function tableAction(state: EditorState, action: 'row' | 'column' | 'format'): TransactionSpec | undefined {
  const table = tableOfCursor(state)
  if (!table) return undefined
  const lines = action === 'row' ? formatTable(addTableRow(table.lines, table.row)) : action === 'column' ? formatTable(addTableColumn(table.lines)) : formatTable(table.lines)
  const text = lines.join('\n')
  // The cursor goes to the first cell of the new row, or stays on its row.
  const row = action === 'row' ? Math.max(2, table.row + 1) : table.row
  const offset = lines.slice(0, row).reduce((sum, line) => sum + line.length + 1, 0) + 2
  return { changes: { from: table.from, to: table.to, insert: text }, selection: EditorSelection.cursor(table.from + Math.min(offset, text.length)), scrollIntoView: true }
}
