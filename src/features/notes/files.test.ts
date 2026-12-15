import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NoneNoteDB } from '../../db/schema'
import { DELETE_AFTER_MS, pathOf, syncFiles, type FileStore } from './files'

class MemoryStore implements FileStore {
  files = new Map<string, Blob>()
  async upload(path: string, blob: Blob) {
    this.files.set(path, blob)
  }
  async remove(path: string) {
    this.files.delete(path)
  }
  async download(path: string) {
    const blob = this.files.get(path)
    if (!blob) throw new Error('not found')
    return blob
  }
}

let n = 0
const newDb = () => new NoneNoteDB(`files-${++n}`)
const picture = (id: string) => ({ id, noteId: 'n1', kind: 'image' as const, order: 0, createdAt: 0, width: 10, height: 10, mime: 'image/webp', updatedAt: 1, deleted: 0 as const, dirty: 1 as const })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(1_000)
})
afterEach(() => vi.useRealTimers())

describe('syncFiles', () => {
  it('sends a new picture to the user folder and records where', async () => {
    const db = newDb()
    const store = new MemoryStore()
    await db.media.put(picture('m1'))
    await db.blobs.put({ id: 'm1', blob: new Blob(['x']) })
    await db.fileJobs.put({ id: 'm1', op: 'upload', path: '', at: 0 })

    expect(await syncFiles(db, store, 'user-a')).toBe(1)

    expect([...store.files.keys()]).toEqual(['user-a/m1.webp'])
    expect((await db.media.get('m1'))?.path).toBe('user-a/m1.webp')
    expect(await db.fileJobs.count()).toBe(0)
  })

  it('sends the other files when one is refused, and tries that one again later', async () => {
    const db = newDb()
    const store = new MemoryStore()
    const refused = new Error('mime type not allowed')
    const upload = store.upload.bind(store)
    store.upload = async (path: string, blob: Blob) => {
      if (path.endsWith('m1.webp')) throw refused
      await upload(path, blob)
    }
    await db.media.bulkPut([picture('m1'), picture('m2')])
    await db.blobs.bulkPut([{ id: 'm1', blob: new Blob(['x']) }, { id: 'm2', blob: new Blob(['y']) }])
    await db.fileJobs.bulkPut([
      { id: 'm1', op: 'upload', path: '', at: 0 },
      { id: 'm2', op: 'upload', path: '', at: 0 },
    ])

    await expect(syncFiles(db, store, 'user-a')).rejects.toBe(refused)

    expect([...store.files.keys()]).toEqual(['user-a/m2.webp'])
    expect((await db.fileJobs.toArray()).map((job) => job.id)).toEqual(['m1'])
  })

  it('waits a minute before deleting, and keeps a picture brought back', async () => {
    const db = newDb()
    const store = new MemoryStore()
    store.files.set('user-a/m1.webp', new Blob(['x']))
    store.files.set('user-a/m2.webp', new Blob(['y']))
    await db.media.bulkPut([{ ...picture('m1'), deleted: 1 }, { ...picture('m2'), deleted: 0 }])
    await db.fileJobs.bulkPut([
      { id: 'm1', op: 'delete', path: 'user-a/m1.webp', at: 1_000 },
      { id: 'm2', op: 'delete', path: 'user-a/m2.webp', at: 1_000 },
    ])

    await syncFiles(db, store, 'user-a', 1_000 + DELETE_AFTER_MS - 1)
    expect(store.files.size).toBe(2)

    await syncFiles(db, store, 'user-a', 1_000 + DELETE_AFTER_MS)
    expect([...store.files.keys()]).toEqual(['user-a/m2.webp'])
    expect(await db.fileJobs.count()).toBe(0)
  })

  it('drops the sending of a picture deleted before it went', async () => {
    const db = newDb()
    const store = new MemoryStore()
    await db.media.put({ ...picture('m1'), deleted: 1 })
    await db.blobs.put({ id: 'm1', blob: new Blob(['x']) })
    await db.fileJobs.put({ id: 'm1', op: 'upload', path: '', at: 0 })

    await syncFiles(db, store, 'user-a')

    expect(store.files.size).toBe(0)
    expect(await db.fileJobs.count()).toBe(0)
  })

  it('names files by type', () => {
    expect(pathOf('u', { id: 'm', mime: 'image/jpeg' })).toBe('u/m.jpg')
  })
})
