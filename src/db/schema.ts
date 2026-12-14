import Dexie, { type Table } from 'dexie'
import type { Book, Media, Note, Settings, Synced } from './types'

/** Tables mirrored to the server. Each name doubles as the remote `collection`. */
export const SYNCED_TABLES = ['settings', 'books', 'notes', 'media'] as const

export type SyncedTableName = (typeof SYNCED_TABLES)[number]

export const isSyncedTable = (name: string): name is SyncedTableName =>
  (SYNCED_TABLES as readonly string[]).includes(name)

/** Local-only key/value rows (sync cursor and the like). */
export interface MetaRow {
  key: string
  value: unknown
}

/** An image's bytes on this device: taken or picked here, or downloaded once to show it. */
export interface BlobRow {
  id: string
  blob: Blob
}

/** Work with Storage still to do for one picture: send its file, or delete it there. */
export interface FileJob {
  id: string
  op: 'upload' | 'delete'
  path: string
  /** When it was asked for (ms): a delete waits a minute, for the undo. */
  at: number
}

export const SETTINGS_ID = 'settings'

/** Meta key holding the last server rev this device has pulled. */
export const PULL_CURSOR = 'pullCursor'

export const DEFAULT_SETTINGS: Omit<Settings, keyof Synced> = {
  theme: 'system',
}

// Seeded rows use fixed ids and updatedAt 0: every device creates the same rows,
// and any edit synced from another device replaces them.
const seedMeta = { updatedAt: 0, deleted: 0, dirty: 0 } as const

export class NoneNoteDB extends Dexie {
  settings!: Table<Settings, string>
  books!: Table<Book, string>
  notes!: Table<Note, string>
  media!: Table<Media, string>
  meta!: Table<MetaRow, string>
  blobs!: Table<BlobRow, string>
  fileJobs!: Table<FileJob, string>

  constructor(name = 'nonenote') {
    super(name)
    // When adding a synced table, bump the version and delete the pull cursor in
    // the upgrade, so records that newer clients already pushed get pulled again.
    this.version(1).stores({
      settings: 'id, dirty',
      books: 'id, dirty',
      notes: 'id, bookId, *tags, updatedAt, dirty',
      media: 'id, noteId, dirty',
      meta: 'key',
      blobs: 'id',
      fileJobs: 'id',
    })
    // Runs instead of the upgrades when the database is created from scratch.
    this.on('populate', (tx) => {
      tx.table('settings').add({ id: SETTINGS_ID, ...DEFAULT_SETTINGS, ...seedMeta })
    })
  }
}

export const db = new NoneNoteDB()
