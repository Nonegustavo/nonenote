import type { Note } from '../../db/types'

/** How a note's title shows when it has none. */
export const UNTITLED = 'Sem título'

export const shownTitle = (note: Pick<Note, 'title'>): string => note.title.trim() || UNTITLED

/** Lowercase, without accents and extra spaces: how titles, tags and searches are compared. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** A tag as stored: lowercase, no #, spaces as hyphens. Empty when nothing is left. */
export function normalizeTag(text: string): string {
  return text
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}_-]/gu, '')
    .slice(0, 40)
}

/** Tags added to a list: normalized, without repeats, in the order given. */
export function withTags(tags: string[], added: string[]): string[] {
  const result = [...tags]
  for (const raw of added) {
    const tag = normalizeTag(raw)
    if (tag && !result.includes(tag)) result.push(tag)
  }
  return result
}

const LINK = /\[\[([^[\]\n]+?)\]\]/g

/** The titles a text links to with [[Título]], as written, without repeats. */
export function linksIn(body: string): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const match of body.matchAll(LINK)) {
    const title = match[1].trim()
    const key = fold(title)
    if (key && !seen.has(key)) {
      seen.add(key)
      result.push(title)
    }
  }
  return result
}

/** The live note with this title (the newest when there are several), if any. */
export function noteByTitle<T extends Pick<Note, 'title' | 'deleted' | 'updatedAt'>>(notes: T[], title: string): T | undefined {
  const key = fold(title)
  if (!key) return undefined
  return notes.filter((note) => !note.deleted && fold(note.title) === key).sort((a, b) => b.updatedAt - a.updatedAt)[0]
}

/** The text with every [[old title]] pointing to the new one, so links survive a rename. */
export function renameLinks(body: string, oldTitle: string, newTitle: string): string {
  const oldKey = fold(oldTitle)
  if (!oldKey || !newTitle.trim()) return body
  return body.replace(LINK, (whole, title: string) => (fold(title) === oldKey ? `[[${newTitle.trim()}]]` : whole))
}

/** The other live notes that link to this one. */
export function backlinks<T extends Pick<Note, 'id' | 'title' | 'body' | 'deleted'>>(notes: T[], note: Pick<Note, 'id' | 'title'>): T[] {
  const key = fold(note.title)
  if (!key) return []
  return notes.filter((other) => !other.deleted && other.id !== note.id && linksIn(other.body).some((title) => fold(title) === key))
}

/** Pinned first, then the most recently changed. */
export const sortNotes = <T extends Pick<Note, 'pinned' | 'updatedAt'>>(notes: T[]): T[] =>
  [...notes].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt)

export interface NoteFilter {
  query?: string
  /** A book's id, or 'none' for the notes in no book. */
  bookId?: string
  tag?: string
}

/** The live notes that match a search (every word, in the title, text or tags) and the filters. */
export function filterNotes<T extends Pick<Note, 'title' | 'body' | 'tags' | 'bookId' | 'deleted'>>(notes: T[], filter: NoteFilter): T[] {
  const words = fold(filter.query ?? '')
    .split(' ')
    .filter(Boolean)
  return notes.filter((note) => {
    if (note.deleted) return false
    if (filter.bookId === 'none' ? note.bookId : filter.bookId && note.bookId !== filter.bookId) return false
    if (filter.tag && !note.tags.includes(filter.tag)) return false
    if (words.length === 0) return true
    const haystack = fold(`${note.title} ${note.body} ${note.tags.map((t) => `#${t}`).join(' ')}`)
    return words.every((word) => haystack.includes(word))
  })
}

/** Every tag in use, with how many live notes carry it, the most used first. */
export function tagCounts(notes: Pick<Note, 'tags' | 'deleted'>[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const note of notes) if (!note.deleted) for (const tag of note.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

/** The start of a note's text, without markup, on one line. */
export function excerpt(body: string, max = 140): string {
  const plain = body
    .replace(LINK, '$1')
    .replace(/^\s*(#{1,3}\s+|[-*]\s+\[[ xX]\]\s+|[-*]\s+|\d+[.)]\s+)/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain
}

// --- The text, for showing ------------------------------------------------------------------------

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; text: string }
  | { kind: 'link'; title: string }
  | { kind: 'url'; url: string }

export type Block =
  | { kind: 'blank' }
  | { kind: 'heading'; level: 1 | 2 | 3; parts: Inline[] }
  | { kind: 'bullet'; indent: number; parts: Inline[] }
  | { kind: 'numbered'; indent: number; number: string; parts: Inline[] }
  | { kind: 'check'; indent: number; checked: boolean; line: number; parts: Inline[] }
  | { kind: 'text'; parts: Inline[] }

const INLINE = /\[\[([^[\]\n]+?)\]\]|\*\*(.+?)\*\*|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g

/** One line's pieces: plain text, **bold**, [[links]] to notes and web addresses. */
export function parseInline(line: string): Inline[] {
  const parts: Inline[] = []
  let last = 0
  for (const match of line.matchAll(INLINE)) {
    const at = match.index ?? 0
    if (at > last) parts.push({ kind: 'text', text: line.slice(last, at) })
    if (match[1] !== undefined) parts.push({ kind: 'link', title: match[1].trim() })
    else if (match[2] !== undefined) parts.push({ kind: 'bold', text: match[2] })
    else parts.push({ kind: 'url', url: match[3] })
    last = at + match[0].length
  }
  if (last < line.length) parts.push({ kind: 'text', text: line.slice(last) })
  return parts
}

const indentOf = (spaces: string) => Math.min(4, Math.floor(spaces.replace(/\t/g, '  ').length / 2))

/** The text as blocks: headings (#), lists (- and 1.), checklists (- [ ]) and paragraphs. */
export function parseBody(body: string): Block[] {
  return body.split('\n').map((line, index): Block => {
    if (!line.trim()) return { kind: 'blank' }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line)
    if (heading) return { kind: 'heading', level: heading[1].length as 1 | 2 | 3, parts: parseInline(heading[2]) }
    const check = /^(\s*)[-*]\s+\[([ xX])\]\s?(.*)$/.exec(line)
    if (check) return { kind: 'check', indent: indentOf(check[1]), checked: check[2] !== ' ', line: index, parts: parseInline(check[3]) }
    const bullet = /^(\s*)[-*]\s+(.*)$/.exec(line)
    if (bullet) return { kind: 'bullet', indent: indentOf(bullet[1]), parts: parseInline(bullet[2]) }
    const numbered = /^(\s*)(\d+)[.)]\s+(.*)$/.exec(line)
    if (numbered) return { kind: 'numbered', indent: indentOf(numbered[1]), number: numbered[2], parts: parseInline(numbered[3]) }
    return { kind: 'text', parts: parseInline(line) }
  })
}

/** The text with the checkbox on that line ticked or unticked. */
export function toggleCheck(body: string, line: number): string {
  const lines = body.split('\n')
  const current = lines[line]
  if (current === undefined) return body
  lines[line] = current.replace(/^(\s*[-*]\s+\[)([ xX])(\])/, (_whole, open: string, mark: string, close: string) => `${open}${mark === ' ' ? 'x' : ' '}${close}`)
  return lines.join('\n')
}

/**
 * The [[ the user is typing a link in, just before the cursor: what was typed after it, and where it
 * starts. Undefined when the cursor isn't inside an open [[.
 */
export function openLinkAt(text: string, cursor: number): { from: number; typed: string } | undefined {
  const before = text.slice(0, cursor)
  const open = before.lastIndexOf('[[')
  if (open < 0) return undefined
  const typed = before.slice(open + 2)
  if (/[\]\n[]/.test(typed) || typed.length > 80) return undefined
  return { from: open, typed }
}

/** The text with the open [[… before the cursor completed as [[title]], and where the cursor goes. */
export function completeLink(text: string, cursor: number, title: string): { text: string; cursor: number } {
  const open = openLinkAt(text, cursor)
  const from = open ? open.from : cursor
  // A ]] already right after the cursor (typed by the user or left by the keyboard) is reused.
  const rest = text.slice(cursor).startsWith(']]') ? text.slice(cursor + 2) : text.slice(cursor)
  const inserted = `[[${title}]]`
  return { text: text.slice(0, from) + inserted + rest, cursor: from + inserted.length }
}
