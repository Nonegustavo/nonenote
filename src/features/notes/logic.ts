import type { Note } from '../../db/types'
import { MEDIA_LINE, tableCells } from './markdown'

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
    .split('\n')
    .filter((line) => !MEDIA_LINE.test(line) && !/^\s*```/.test(line) && !/^\s*\|(\s*:?-+:?\s*\|)+\s*$/.test(line))
    .map((line) => (/^\s*\|.*\|\s*$/.test(line) ? tableCells(line).join(' · ') : line))
    .join('\n')
    .replace(LINK, '$1')
    .replace(/^\s*(#{1,6}\s+|>\s?|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+)/gm, '')
    .replace(/^\s*([-*_])(\s*\1){2,}\s*$/gm, '')
    .replace(/\[([^\]\n]+)\]\((https?:[^)\s]+)\)/g, '$1')
    .replace(/(\*\*|__|~~|==)(.+?)\1/g, '$2')
    .replace(/(^|[^\p{L}\p{N}*])\*(?!\s)(.+?)\*/gu, '$1$2')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain
}

export { parseBody, parseInline, toggleCheck, type Block, type Inline } from './markdown'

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

/** A note as text to send to another app: the title, then the text, with links as plain words and without the lines of pictures. */
export function shareText(note: Pick<Note, 'title' | 'body'>): string {
  const body = note.body
    .split('\n')
    .filter((line) => !MEDIA_LINE.test(line))
    .join('\n')
    .replace(LINK, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  const title = note.title.trim()
  return [title, body].filter(Boolean).join('\n\n')
}
