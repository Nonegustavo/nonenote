import { useLiveQuery } from 'dexie-react-hooks'
import { DEFAULT_SETTINGS, SETTINGS_ID, db } from './schema'
import type { Book, Media, Note, Settings } from './types'

const fallbackSettings: Settings = { id: SETTINGS_ID, ...DEFAULT_SETTINGS, updatedAt: 0, deleted: 0, dirty: 0 }

/** The settings; the defaults while they load. */
export function useSettings(): Settings {
  return useLiveQuery(() => db.settings.get(SETTINGS_ID), []) ?? fallbackSettings
}

/** Every live note; undefined while loading. */
export function useNotes(): Note[] | undefined {
  return useLiveQuery(() => db.notes.filter((note) => !note.deleted).toArray(), [])
}

/** One note (deleted ones too, so a screen can tell); undefined while loading, null when not here. */
export function useNote(id: string): Note | null | undefined {
  return useLiveQuery(async () => (await db.notes.get(id)) ?? null, [id])
}

/** The live books, in their order. */
export function useBooks(): Book[] | undefined {
  return useLiveQuery(async () => (await db.books.filter((book) => !book.deleted).toArray()).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)), [])
}

/** A note's pictures and drawings, in order. */
export function useNoteMedia(noteId: string): Media[] | undefined {
  return useLiveQuery(
    async () => (await db.media.where('noteId').equals(noteId).filter((m) => !m.deleted).toArray()).sort((a, b) => a.order - b.order),
    [noteId],
  )
}

/** The first picture or drawing of every note, for the list's thumbnails. */
export function useCovers(): Map<string, Media> | undefined {
  return useLiveQuery(async () => {
    const covers = new Map<string, Media>()
    for (const item of await db.media.filter((m) => !m.deleted).toArray()) {
      const current = covers.get(item.noteId)
      if (!current || item.order < current.order) covers.set(item.noteId, item)
    }
    return covers
  }, [])
}
