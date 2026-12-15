export interface Synced {
  id: string
  /** Client timestamp (ms) of the last change; the newest change wins on sync. */
  updatedAt: number
  deleted: 0 | 1
  /** 1 while the change hasn't reached the server. */
  dirty: 0 | 1
}

export type Theme = 'system' | 'light' | 'dark'

export interface Settings extends Synced {
  theme: Theme
  /** Ticking an item moves it to the end of its list (true unless turned off). */
  checkedToBottom?: boolean
  /** The template a day's note starts from, if any. */
  dailyTemplateId?: string
  /** How a note is written: as it reads (`visual`, the default) or as plain Markdown (`text`). */
  editorMode?: 'visual' | 'text'
}

/** The colors a book can take (--book-* in index.css). */
export const BOOK_COLORS = ['amber', 'rose', 'violet', 'blue', 'teal', 'green', 'stone'] as const
export type BookColor = (typeof BOOK_COLORS)[number]

/** A book: a shelf of notes (a note is in one book, or in none). */
export interface Book extends Synced {
  name: string
  color: BookColor
  order: number
}

/** A bullet of NoneTask that was made from this note, so the note shows where it went. */
export interface SentToTask {
  /** The id of the bullet in NoneTask (collection `entries`). */
  entryId: string
  text: string
  /** Where it went: a day (AAAA-MM-DD) or a month (AAAA-MM). */
  where: string
  at: number
}

/** One note. Its text links other notes as [[Título]]. */
export interface Note extends Synced {
  title: string
  body: string
  bookId?: string
  /** Lowercase, without the #. */
  tags: string[]
  pinned?: boolean
  createdAt: number
  sentToTask?: SentToTask[]
  /** A template: kept apart from the other notes, and copied to start new ones. */
  template?: boolean
  /** A day's note: the day (AAAA-MM-DD). Its id is always `dia-AAAA-MM-DD` (see daily.ts). */
  daily?: string
  /** In the trash since then (ms): hidden from the lists, and deleted for good 30 days later. */
  trashedAt?: number
}

/** One line drawn with a finger or pen: the points as [x0, y0, x1, y1, ...] on the drawing's own size. */
export interface Stroke {
  color: string
  width: number
  points: number[]
}

/**
 * Something attached to a note. A picture (from the gallery or the camera) or a recording lives as a file
 * in Supabase Storage (`path`) and on the device (local table `blobs`); a drawing is only its strokes, here.
 */
export interface Media extends Synced {
  noteId: string
  kind: 'image' | 'drawing' | 'audio'
  order: number
  createdAt: number
  width: number
  height: number
  /** An image's file: `<user id>/<media id>.<ext>` in the bucket note-media. */
  path?: string
  mime?: string
  size?: number
  strokes?: Stroke[]
  /** A drawing's paper. */
  background?: 'plain' | 'dots'
  /** A recording's length (ms). */
  duration?: number
  /** What was said in a recording, as written down while recording. */
  transcript?: string
}
