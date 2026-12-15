/**
 * A note's text (Markdown) as pieces to show: the blocks of the page and the inline marks of a line.
 * The same text is what the editor shows, with its marks in view (CodeMirror, Editor.tsx).
 */

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'bold'; parts: Inline[] }
  | { kind: 'italic'; parts: Inline[] }
  | { kind: 'strike'; parts: Inline[] }
  | { kind: 'mark'; parts: Inline[] }
  | { kind: 'link'; title: string }
  | { kind: 'url'; url: string; label?: string }

export type Align = 'left' | 'center' | 'right' | undefined

export type Block =
  | { kind: 'blank' }
  | { kind: 'heading'; level: 1 | 2 | 3; parts: Inline[] }
  | { kind: 'bullet'; indent: number; parts: Inline[] }
  | { kind: 'numbered'; indent: number; number: string; parts: Inline[] }
  | { kind: 'check'; indent: number; checked: boolean; line: number; parts: Inline[] }
  | { kind: 'quote'; parts: Inline[] }
  | { kind: 'rule' }
  | { kind: 'code'; lines: string[] }
  | { kind: 'table'; align: Align[]; head: Inline[][]; rows: Inline[][][] }
  | { kind: 'media'; id: string; line: number }
  | { kind: 'text'; parts: Inline[] }

// The order matters: code first (nothing inside it is a mark), then links, then the marks.
export const INLINE =
  /`([^`\n]+)`|\[\[([^[\]\n]+?)\]\]|\[([^[\]\n]+)\]\((https?:\/\/[^\s)]+)\)|\*\*(.+?)\*\*|__(.+?)__|~~(.+?)~~|==(.+?)==|(?<![\p{L}\p{N}*])\*(?!\s)(.+?)(?<!\s)\*(?![\p{L}\p{N}*])|(?<![\p{L}\p{N}_])_(?!\s)(.+?)(?<!\s)_(?![\p{L}\p{N}_])|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/gu

/** One line's pieces: plain text, `code`, **bold**, *italic*, ~~struck~~, ==marked==, [[links]], [words](address) and addresses. */
export function parseInline(line: string): Inline[] {
  const parts: Inline[] = []
  let last = 0
  for (const match of line.matchAll(INLINE)) {
    const at = match.index ?? 0
    if (at > last) parts.push({ kind: 'text', text: line.slice(last, at) })
    const [, code, link, label, address, bold, bold2, strike, mark, italic, italic2, url] = match
    if (code !== undefined) parts.push({ kind: 'code', text: code })
    else if (link !== undefined) parts.push({ kind: 'link', title: link.trim() })
    else if (address !== undefined) parts.push({ kind: 'url', url: address, label })
    else if (bold !== undefined || bold2 !== undefined) parts.push({ kind: 'bold', parts: parseInline(bold ?? bold2) })
    else if (strike !== undefined) parts.push({ kind: 'strike', parts: parseInline(strike) })
    else if (mark !== undefined) parts.push({ kind: 'mark', parts: parseInline(mark) })
    else if (italic !== undefined || italic2 !== undefined) parts.push({ kind: 'italic', parts: parseInline(italic ?? italic2) })
    else parts.push({ kind: 'url', url })
    last = at + match[0].length
  }
  if (last < line.length) parts.push({ kind: 'text', text: line.slice(last) })
  return parts
}

/** The words of inline pieces, without their marks. */
export function plainText(parts: Inline[]): string {
  return parts
    .map((part) => {
      switch (part.kind) {
        case 'text':
        case 'code':
          return part.text
        case 'link':
          return part.title
        case 'url':
          return part.label ?? part.url
        default:
          return plainText(part.parts)
      }
    })
    .join('')
}

const indentOf = (spaces: string) => Math.min(4, Math.floor(spaces.replace(/\t/g, '  ').length / 2))

/** A line that holds only a picture or drawing of the note: ![](media:<id>). */
export const MEDIA_LINE = /^\s*!\[[^\]\n]*\]\(media:([\w-]+)\)\s*$/

/** The reference to a note's picture or drawing, as it goes in the text (on a line of its own). */
export const mediaRef = (id: string): string => `![](media:${id})`

/** The ids of the pictures and drawings placed in a text, in order. */
export function mediaIn(body: string): string[] {
  return body.split('\n').flatMap((line) => {
    const match = MEDIA_LINE.exec(line)
    return match ? [match[1]] : []
  })
}

/** The text without the lines that place this picture or drawing. */
export function withoutMedia(body: string, id: string): string {
  return body
    .split('\n')
    .filter((line) => MEDIA_LINE.exec(line)?.[1] !== id)
    .join('\n')
}

const TABLE_ROW = /^\s*\|.*\|\s*$/
const TABLE_RULE = /^\s*\|(\s*:?-{1,}:?\s*\|)+\s*$/

/** The cells of a table's line: | a | b | → ['a', 'b']. A \| stays in the cell. */
export function tableCells(line: string): string[] {
  const inner = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  const cells: string[] = []
  let cell = ''
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === '\\' && inner[i + 1] === '|') {
      cell += '\\|'
      i++
    } else if (inner[i] === '|') {
      cells.push(cell.trim())
      cell = ''
    } else cell += inner[i]
  }
  cells.push(cell.trim())
  return cells
}

const alignOf = (cell: string): Align => {
  const left = cell.startsWith(':')
  const right = cell.endsWith(':')
  return left && right ? 'center' : right ? 'right' : left ? 'left' : undefined
}

/** Whether the line at `index` starts a table: a row of cells and, under it, the line of dashes. */
export const startsTable = (lines: string[], index: number): boolean =>
  TABLE_ROW.test(lines[index] ?? '') && TABLE_RULE.test(lines[index + 1] ?? '')

/** The range of lines [from, to) of the table that has line `index` in it, if any. */
export function tableAt(lines: string[], index: number): { from: number; to: number } | undefined {
  if (!TABLE_ROW.test(lines[index] ?? '')) return undefined
  let from = index
  while (from > 0 && TABLE_ROW.test(lines[from - 1])) from--
  // The header is the first row that has the dashes under it.
  while (from < index && !startsTable(lines, from)) from++
  if (!startsTable(lines, from)) return undefined
  let to = from + 2
  while (to < lines.length && TABLE_ROW.test(lines[to])) to++
  return index < to ? { from, to } : undefined
}

/** The text as blocks: headings (#), lists (- and 1.), checklists (- [ ]), quotes (>), lines (---), code (```), tables, pictures and paragraphs. */
export function parseBody(body: string): Block[] {
  const lines = body.split('\n')
  const blocks: Block[] = []
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    if (!line.trim()) {
      blocks.push({ kind: 'blank' })
      continue
    }
    if (/^\s*```/.test(line)) {
      const code: string[] = []
      let end = index + 1
      while (end < lines.length && !/^\s*```/.test(lines[end])) code.push(lines[end++])
      blocks.push({ kind: 'code', lines: code })
      index = end
      continue
    }
    if (startsTable(lines, index)) {
      const table = tableAt(lines, index)!
      const head = tableCells(lines[index])
      const align = tableCells(lines[index + 1]).map(alignOf)
      const rows = lines.slice(index + 2, table.to).map((row) => {
        const cells = tableCells(row)
        return head.map((_, column) => parseInline(cells[column] ?? ''))
      })
      blocks.push({ kind: 'table', align: head.map((_, column) => align[column]), head: head.map(parseInline), rows })
      index = table.to - 1
      continue
    }
    const media = MEDIA_LINE.exec(line)
    if (media) {
      blocks.push({ kind: 'media', id: media[1], line: index })
      continue
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ kind: 'rule' })
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      blocks.push({ kind: 'heading', level: Math.min(3, heading[1].length) as 1 | 2 | 3, parts: parseInline(heading[2]) })
      continue
    }
    const quote = /^\s*>\s?(.*)$/.exec(line)
    if (quote) {
      blocks.push({ kind: 'quote', parts: parseInline(quote[1]) })
      continue
    }
    const check = /^(\s*)[-*+]\s+\[([ xX])\]\s?(.*)$/.exec(line)
    if (check) {
      blocks.push({ kind: 'check', indent: indentOf(check[1]), checked: check[2] !== ' ', line: index, parts: parseInline(check[3]) })
      continue
    }
    const bullet = /^(\s*)[-*+]\s+(.*)$/.exec(line)
    if (bullet) {
      blocks.push({ kind: 'bullet', indent: indentOf(bullet[1]), parts: parseInline(bullet[2]) })
      continue
    }
    const numbered = /^(\s*)(\d+)[.)]\s+(.*)$/.exec(line)
    if (numbered) {
      blocks.push({ kind: 'numbered', indent: indentOf(numbered[1]), number: numbered[2], parts: parseInline(numbered[3]) })
      continue
    }
    blocks.push({ kind: 'text', parts: parseInline(line) })
  }
  return blocks
}

// --- Checklists -----------------------------------------------------------------------------------

const CHECK = /^(\s*)[-*+]\s+\[([ xX])\]/
const LIST = /^(\s*)(?:[-*+]|\d+[.)])\s/

const depth = (line: string): number => (LIST.exec(line)?.[1] ?? '').replace(/\t/g, '  ').length

/**
 * The text with the checkbox on that line ticked or unticked. With `sort`, a ticked item (with the
 * items under it) goes down to the end of its list, after the other ticked ones, and an unticked one
 * comes back up, after the last item still open, as in Google Keep.
 */
export function toggleCheck(body: string, line: number, sort = false): string {
  const lines = body.split('\n')
  const current = lines[line]
  const match = current === undefined ? null : CHECK.exec(current)
  if (!match) return body
  const checked = match[2] === ' '
  lines[line] = current.replace(/^(\s*[-*+]\s+\[)([ xX])(\])/, `$1${checked ? 'x' : ' '}$3`)
  if (!sort) return lines.join('\n')

  const level = depth(current)
  // The item and what hangs under it.
  let end = line + 1
  while (end < lines.length && LIST.test(lines[end]) && depth(lines[end]) > level) end++
  // The list it belongs to: the items around it at its level or deeper.
  let from = line
  while (from > 0 && LIST.test(lines[from - 1]) && depth(lines[from - 1]) >= level) from--
  let to = end
  while (to < lines.length && LIST.test(lines[to]) && depth(lines[to]) >= level) to++

  const moved = lines.slice(line, end)
  const rest = [...lines.slice(0, line), ...lines.slice(end)]
  const listEnd = to - moved.length
  let at = listEnd
  if (!checked) {
    // Back up: before the first ticked item of its level.
    for (let i = from; i < listEnd; i++) {
      const sibling = CHECK.exec(rest[i])
      if (sibling && depth(rest[i]) === level && sibling[2] !== ' ') {
        at = i
        break
      }
    }
  }
  rest.splice(at, 0, ...moved)
  return rest.join('\n')
}

// --- Tables ---------------------------------------------------------------------------------------

/** A new table, for the editor: two columns, a header and one empty row. */
export const NEW_TABLE = '| Coluna 1 | Coluna 2 |\n| --- | --- |\n|  |  |'

const cellWidth = (text: string) => [...text].length

/** The table's lines with the columns lined up (each cell padded to its column's width). */
export function formatTable(lines: string[]): string[] {
  const rows = lines.map(tableCells)
  const columns = Math.max(...rows.map((row) => row.length))
  const widths = Array.from({ length: columns }, (_, column) =>
    Math.max(3, ...rows.map((row, index) => (index === 1 ? 3 : cellWidth(row[column] ?? '')))),
  )
  const aligns = Array.from({ length: columns }, (_, column) => alignOf(rows[1]?.[column] ?? ''))
  return rows.map((row, index) => {
    const cells = widths.map((width, column) => {
      if (index === 1) {
        const align = aligns[column]
        const dashes = '-'.repeat(width - (align === 'center' ? 2 : align ? 1 : 0))
        return align === 'center' ? `:${dashes}:` : align === 'right' ? `${dashes}:` : align === 'left' ? `:${dashes}` : dashes
      }
      const cell = row[column] ?? ''
      return cell + ' '.repeat(width - cellWidth(cell))
    })
    return `| ${cells.join(' | ')} |`
  })
}

/** The table's lines with an empty row after the line `after` (an index inside the table's lines). */
export function addTableRow(lines: string[], after: number): string[] {
  const columns = tableCells(lines[0]).length
  const row = `|${'  |'.repeat(columns)}`
  const at = Math.max(2, after + 1)
  return [...lines.slice(0, at), row, ...lines.slice(at)]
}

/** The table's lines with an empty column at the end. */
export function addTableColumn(lines: string[]): string[] {
  const columns = tableCells(lines[0]).length
  return lines.map((line, index) => {
    const cells = tableCells(line)
    while (cells.length < columns) cells.push('')
    cells.push(index === 0 ? `Coluna ${columns + 1}` : index === 1 ? '---' : '')
    return `| ${cells.join(' | ')} |`
  })
}
