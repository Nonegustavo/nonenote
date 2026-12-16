/**
 * What the editor's visual mode hides or draws on each line, so the text being written looks like the
 * note as it reads (Body.tsx): the # of a heading, the ** of bold, the - of a list (drawn as a dot) and
 * the [ ] of a checklist (drawn as a box) go out of view, on the line with the cursor too.
 * Positions are counted from the start of the line.
 */
import { INLINE, MEDIA_LINE, startsTable, tableAt } from './markdown'

export type Range = [from: number, to: number]

/** What stands at the start of a line in place of its marks. */
export type Prefix = { from: number; to: number; draw: 'none' | 'bullet' | 'check' | 'checked' | 'number'; label?: string }

export type LineKind = 'text' | 'heading' | 'quote' | 'bullet' | 'check' | 'numbered' | 'rule' | 'fence' | 'code' | 'table' | 'media'

export interface LinePreview {
  kind: LineKind
  /** List depth (two spaces a step, up to four), drawn as one square of the page per step. */
  indent: number
  /** The leading spaces and the mark, replaced by a drawing (or by nothing). */
  prefix?: Prefix
  /** The inline marks to hide: ** __ * _ ~~ == ` [[ ]] and the (address) of a [link](address). */
  hidden: Range[]
  /** For a ticked item: where its words start, to strike them. */
  doneFrom?: number
}

const indentOf = (spaces: string) => Math.min(4, Math.floor(spaces.replace(/\t/g, '  ').length / 2))

/** The marks of one line's inline formatting, nested ones too (**bold *and italic***). */
export function inlineMarks(text: string, offset = 0): Range[] {
  const hidden: Range[] = []
  for (const match of text.matchAll(INLINE)) {
    const at = offset + (match.index ?? 0)
    const end = at + match[0].length
    const [, code, link, label, address, bold, bold2, strike, mark, italic, italic2] = match
    const around = (size: number, inner?: string) => {
      hidden.push([at, at + size], [end - size, end])
      if (inner !== undefined) hidden.push(...inlineMarks(inner, at + size))
    }
    if (code !== undefined) around(1)
    else if (link !== undefined) around(2)
    else if (address !== undefined) hidden.push([at, at + 1], [at + 1 + label.length, end])
    else if (bold !== undefined || bold2 !== undefined) around(2, bold ?? bold2)
    else if (strike !== undefined) around(2, strike)
    else if (mark !== undefined) around(2, mark)
    else if (italic !== undefined || italic2 !== undefined) around(1, italic ?? italic2)
    // A bare address has no marks.
  }
  return hidden.sort((a, b) => a[0] - b[0])
}

/** How each line of the text shows in the visual mode (when the cursor isn't on it). */
export function previewLines(lines: string[]): LinePreview[] {
  const result: LinePreview[] = []
  let fenced = false
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    if (/^\s*```/.test(line)) {
      fenced = !fenced
      result.push({ kind: 'fence', indent: 0, prefix: { from: 0, to: line.length, draw: 'none' }, hidden: [] })
      continue
    }
    if (fenced) {
      result.push({ kind: 'code', indent: 0, hidden: [] })
      continue
    }
    if (startsTable(lines, index)) {
      const table = tableAt(lines, index)!
      for (let row = table.from; row < table.to; row++) result.push({ kind: 'table', indent: 0, hidden: [] })
      index = table.to - 1
      continue
    }
    result.push(previewLine(line))
  }
  return result
}

/** One line outside code and tables. */
export function previewLine(line: string): LinePreview {
  if (MEDIA_LINE.test(line)) return { kind: 'media', indent: 0, hidden: [] }
  if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) return { kind: 'rule', indent: 0, hidden: [] }
  const heading = /^#{1,6}\s+/.exec(line)
  if (heading) return withInline(line, { kind: 'heading', indent: 0, prefix: { from: 0, to: heading[0].length, draw: 'none' }, hidden: [] })
  const quote = /^\s*>\s?/.exec(line)
  if (quote) return withInline(line, { kind: 'quote', indent: 0, prefix: { from: 0, to: quote[0].length, draw: 'none' }, hidden: [] })
  const check = /^(\s*)[-*+]\s+\[([ xX])\]\s?/.exec(line)
  if (check) {
    const checked = check[2] !== ' '
    return withInline(line, {
      kind: 'check',
      indent: indentOf(check[1]),
      prefix: { from: 0, to: check[0].length, draw: checked ? 'checked' : 'check' },
      hidden: [],
      doneFrom: checked ? check[0].length : undefined,
    })
  }
  const bullet = /^(\s*)[-*+]\s+/.exec(line)
  if (bullet) return withInline(line, { kind: 'bullet', indent: indentOf(bullet[1]), prefix: { from: 0, to: bullet[0].length, draw: 'bullet' }, hidden: [] })
  const numbered = /^(\s*)(\d+)[.)]\s+/.exec(line)
  if (numbered) {
    // The number is drawn in the row's first square, as the page shows it ("2."), and the text after it.
    return withInline(line, { kind: 'numbered', indent: indentOf(numbered[1]), prefix: { from: 0, to: numbered[0].length, draw: 'number', label: `${numbered[2]}.` }, hidden: [] })
  }
  return withInline(line, { kind: 'text', indent: 0, hidden: [] })
}

function withInline(line: string, preview: LinePreview): LinePreview {
  const start = preview.prefix?.to ?? 0
  return { ...preview, hidden: inlineMarks(line.slice(start), start) }
}
