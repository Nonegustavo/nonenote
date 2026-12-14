import { notifyLocalChange } from '../../db/events'
import { PAGE } from './drawing'
import { mutate, patch, save } from '../../db/repo'
import { db, type NoneNoteDB } from '../../db/schema'
import type { Book, BookColor, Media, Note, Stroke } from '../../db/types'
import { newId } from '../../lib/ids'
import type { Picture } from './image'
import { fold, renameLinks } from './logic'

/** A new, empty note (in a book, with tags, or a title, when it starts from a filter or a link). */
export async function createNote(start: Partial<Pick<Note, 'title' | 'bookId' | 'tags' | 'body'>> = {}): Promise<Note> {
  const now = Date.now()
  return save(db.notes, { title: start.title ?? '', body: start.body ?? '', tags: start.tags ?? [], bookId: start.bookId, createdAt: now })
}

/**
 * After a note's title changed from `oldTitle` (typed, saved as it went), points the [[links]] of the
 * other notes to the new title, so none of them breaks. Returns how many other notes changed.
 */
export async function relinkRenamed(id: string, oldTitle: string, database: NoneNoteDB = db): Promise<number> {
  const note = await database.notes.get(id)
  if (!note) return 0
  const title = note.title
  // Only when the old title meant this note and no other: two notes of one title share their links.
  if (!fold(oldTitle) || !fold(title) || fold(oldTitle) === fold(title)) return 0
  const now = Date.now()
  let changed = 0
  await database.transaction('rw', database.notes, async () => {
    const namesakes = await database.notes.filter((n) => !n.deleted && n.id !== id && fold(n.title) === fold(oldTitle)).count()
    if (namesakes > 0) return
    const others = await database.notes.filter((n) => !n.deleted && n.id !== id && n.body.includes('[[')).toArray()
    for (const other of others) {
      const body = renameLinks(other.body, oldTitle, title)
      if (body !== other.body) {
        await database.notes.update(other.id, { body, updatedAt: now, dirty: 1 })
        changed++
      }
    }
  })
  if (changed) notifyLocalChange()
  return changed
}

/** Deletes a note with its pictures and drawings; the files leave Storage a minute later (see files.ts). */
export async function deleteNote(id: string): Promise<{ media: string[] }> {
  const now = Date.now()
  const media = await db.media.where('noteId').equals(id).filter((m) => !m.deleted).toArray()
  await db.transaction('rw', db.notes, db.media, db.fileJobs, async () => {
    await db.notes.update(id, { deleted: 1, updatedAt: now, dirty: 1 })
    for (const item of media) await dropMedia(item, now)
  })
  notifyLocalChange()
  return { media: media.map((m) => m.id) }
}

/** The undo of deleteNote: the note and the pictures deleted with it. */
export async function restoreNote(id: string, media: string[]): Promise<void> {
  const now = Date.now()
  await db.transaction('rw', db.notes, db.media, db.fileJobs, async () => {
    await db.notes.update(id, { deleted: 0, updatedAt: now, dirty: 1 })
    for (const mediaId of media) {
      await db.media.update(mediaId, { deleted: 0, updatedAt: now, dirty: 1 })
      await db.fileJobs.delete(mediaId)
    }
  })
  notifyLocalChange()
}

async function dropMedia(item: Media, now: number) {
  await db.media.update(item.id, { deleted: 1, updatedAt: now, dirty: 1 })
  if (item.kind !== 'image') return
  // Never sent: nothing to delete there, and nothing more to send.
  if (!item.path) await db.fileJobs.delete(item.id)
  else await db.fileJobs.put({ id: item.id, op: 'delete', path: item.path, at: now })
}

/** Deletes one picture or drawing of a note. */
export async function deleteMedia(id: string): Promise<void> {
  const item = await db.media.get(id)
  if (!item) return
  await db.transaction('rw', db.media, db.fileJobs, () => dropMedia(item, Date.now()))
  notifyLocalChange()
}

/** The undo of deleteMedia. */
export async function restoreMedia(id: string): Promise<void> {
  await db.transaction('rw', db.media, db.fileJobs, async () => {
    await db.media.update(id, { deleted: 0, updatedAt: Date.now(), dirty: 1 })
    await db.fileJobs.delete(id)
  })
  notifyLocalChange()
}

async function nextMediaOrder(noteId: string): Promise<number> {
  const items = await db.media.where('noteId').equals(noteId).toArray()
  return items.reduce((max, item) => Math.max(max, item.order), -1) + 1
}

/** Attaches a picture to a note: kept here at once, and sent to Storage on the next sync. */
export async function addPicture(noteId: string, picture: Picture): Promise<Media> {
  const id = newId()
  const now = Date.now()
  const order = await nextMediaOrder(noteId)
  await db.transaction('rw', db.blobs, db.fileJobs, async () => {
    await db.blobs.put({ id, blob: picture.blob })
    await db.fileJobs.put({ id, op: 'upload', path: '', at: now })
  })
  const media = await save(db.media, {
    id,
    noteId,
    kind: 'image',
    order,
    createdAt: now,
    width: picture.width,
    height: picture.height,
    mime: picture.mime,
    size: picture.blob.size,
  })
  await patch(db.notes, noteId, {})
  return media
}

/** Saves a drawing: a new one on the note, or the strokes of one that was there. */
export async function saveDrawing(noteId: string, strokes: Stroke[], background: Media['background'], id?: string): Promise<void> {
  if (id) {
    await mutate(db.media, id, (row) => ({ ...row, strokes, background }))
    return
  }
  await save(db.media, {
    noteId,
    kind: 'drawing',
    order: await nextMediaOrder(noteId),
    createdAt: Date.now(),
    width: PAGE.width,
    height: PAGE.height,
    strokes,
    background,
  })
  await patch(db.notes, noteId, {})
}

/** Whether a note has nothing in it: no title, text or attachments (such a note is dropped on leaving). */
export async function isEmptyNote(id: string): Promise<boolean> {
  const note = await db.notes.get(id)
  if (!note || note.deleted) return false
  if (note.title.trim() || note.body.trim() || note.tags.length > 0 || note.sentToTask?.length) return false
  return (await db.media.where('noteId').equals(id).filter((m) => !m.deleted).count()) === 0
}

// --- Books ----------------------------------------------------------------------------------------

export async function createBook(name: string, color: BookColor): Promise<Book> {
  const books = await db.books.toArray()
  const order = books.reduce((max, book) => Math.max(max, book.order), -1) + 1
  return save(db.books, { name: name.trim(), color, order })
}

/** Deletes a book; its notes stay, in no book. */
export async function deleteBook(id: string): Promise<string[]> {
  const now = Date.now()
  const notes = await db.notes.where('bookId').equals(id).toArray()
  await db.transaction('rw', db.books, db.notes, async () => {
    await db.books.update(id, { deleted: 1, updatedAt: now, dirty: 1 })
    for (const note of notes) await db.notes.update(note.id, { bookId: undefined, updatedAt: now, dirty: 1 })
  })
  notifyLocalChange()
  return notes.map((note) => note.id)
}

/** The undo of deleteBook. */
export async function restoreBook(id: string, notes: string[]): Promise<void> {
  const now = Date.now()
  await db.transaction('rw', db.books, db.notes, async () => {
    await db.books.update(id, { deleted: 0, updatedAt: now, dirty: 1 })
    for (const noteId of notes) await db.notes.update(noteId, { bookId: id, updatedAt: now, dirty: 1 })
  })
  notifyLocalChange()
}
