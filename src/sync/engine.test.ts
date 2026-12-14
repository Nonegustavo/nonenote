import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { alive, patch, remove, save, type Draft } from '../db/repo'
import { NoneNoteDB, SETTINGS_ID } from '../db/schema'
import type { Note } from '../db/types'
import {
  batches,
  countPending,
  pullChanges,
  pushChanges,
  syncOnce,
  type PulledRecord,
  type Remote,
  type RemoteRecord,
} from './engine'

/** In-memory stand-in for the `note_records` table and the `push_note_records` function. */
class MemoryRemote implements Remote {
  rows = new Map<string, PulledRecord>()
  private rev = 0

  async push(records: RemoteRecord[]) {
    for (const record of records) {
      const key = `${record.collection}/${record.id}`
      const current = this.rows.get(key)
      if (current && current.updated_at >= record.updated_at) continue
      this.rows.set(key, { ...structuredClone(record), rev: ++this.rev })
    }
  }

  async pull(afterRev: number, limit: number) {
    return [...this.rows.values()]
      .filter((record) => record.rev > afterRev)
      .sort((a, b) => a.rev - b.rev)
      .slice(0, limit)
      .map((record) => structuredClone(record))
  }
}

let devices = 0
const newDevice = () => new NoneNoteDB(`device-${++devices}`)

const task = (title: string): Draft<Note> => ({ title, body: '', tags: [], createdAt: 0 })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(1_000)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('sync', () => {
  it('copies a new row to the other device and clears the dirty flag', async () => {
    const remote = new MemoryRemote()
    const a = newDevice()
    const b = newDevice()
    const row = await save(a.notes, task('Ligar para o banco'))

    await syncOnce(a, remote)
    await syncOnce(b, remote)

    expect(await b.notes.get(row.id)).toMatchObject({ title: 'Ligar para o banco', dirty: 0, deleted: 0 })
    expect(await countPending(a)).toBe(0)
  })

  it('keeps the newest edit when both devices change the same row', async () => {
    const remote = new MemoryRemote()
    const a = newDevice()
    const b = newDevice()
    const row = await save(a.notes, task('A'))
    await syncOnce(a, remote)
    await syncOnce(b, remote)

    vi.setSystemTime(2_000)
    await patch(a.notes, row.id, { title: 'v81' })
    vi.setSystemTime(3_000)
    await patch(b.notes, row.id, { title: 'v79' })
    await syncOnce(a, remote)
    await syncOnce(b, remote)
    await syncOnce(a, remote)

    expect((await a.notes.get(row.id))?.title).toBe('v79')
    expect((await b.notes.get(row.id))?.title).toBe('v79')
  })

  it('does not let an older server version overwrite a newer local edit', async () => {
    const remote = new MemoryRemote()
    const a = newDevice()
    const b = newDevice()
    const row = await save(a.notes, task('A'))
    await syncOnce(a, remote)
    await syncOnce(b, remote)

    vi.setSystemTime(3_000)
    await patch(b.notes, row.id, { title: 'v79' })
    vi.setSystemTime(2_000)
    await patch(a.notes, row.id, { title: 'v81' })
    await syncOnce(a, remote)
    await pullChanges(b, remote)

    expect(await b.notes.get(row.id)).toMatchObject({ title: 'v79', dirty: 1 })
    await pushChanges(b, remote)
    expect(remote.rows.get(`notes/${row.id}`)?.data.title).toBe('v79')
  })

  it('propagates deletions', async () => {
    const remote = new MemoryRemote()
    const a = newDevice()
    const b = newDevice()
    const row = await save(a.notes, task('A'))
    await syncOnce(a, remote)
    await syncOnce(b, remote)

    vi.setSystemTime(2_000)
    await remove(a.notes, row.id)
    await syncOnce(a, remote)
    await syncOnce(b, remote)

    expect((await b.notes.get(row.id))?.deleted).toBe(1)
    expect(alive(await b.notes.toArray())).toHaveLength(0)
  })

  it('keeps a row dirty when it changes while its push is in flight', async () => {
    const remote = new MemoryRemote()
    const a = newDevice()
    const row = await save(a.notes, task('A'))
    const slowRemote: Remote = {
      async push(records) {
        vi.setSystemTime(5_000)
        await patch(a.notes, row.id, { title: 'v85' })
        await remote.push(records)
      },
      pull: (afterRev, limit) => remote.pull(afterRev, limit),
    }

    await syncOnce(a, slowRemote)
    expect(await a.notes.get(row.id)).toMatchObject({ title: 'v85', dirty: 1 })

    await syncOnce(a, remote)
    expect(await countPending(a)).toBe(0)
    expect(remote.rows.get(`notes/${row.id}`)?.data.title).toBe('v85')
  })

  it('splits a push so large rows travel in several requests', async () => {
    const remote = new MemoryRemote()
    const sizes: number[] = []
    const counting: Remote = {
      async push(records) {
        sizes.push(records.length)
        await remote.push(records)
      },
      pull: (afterRev, limit) => remote.pull(afterRev, limit),
    }
    const a = newDevice()
    // About 120 kB of JSON each: a long pasted text, say.
    const text = '1,'.repeat(60_000)
    for (let i = 0; i < 12; i++) await save(a.notes, { title: `Nota ${i}`, body: text, tags: [], createdAt: 0 })

    await pushChanges(a, counting)

    expect(sizes.length).toBeGreaterThan(1)
    expect(sizes.reduce((sum, n) => sum + n, 0)).toBe(12)
    expect(await countPending(a)).toBe(0)
  })

  it('keeps the newest of a book edited on two devices', async () => {
    const remote = new MemoryRemote()
    const a = newDevice()
    const b = newDevice()
    const book = { id: 'b1', color: 'amber' as const, order: 0 }

    await save(a.books, { ...book, name: 'cedo' })
    vi.setSystemTime(2_000)
    await save(b.books, { ...book, name: 'tarde' })
    await syncOnce(a, remote)
    await syncOnce(b, remote)
    await syncOnce(a, remote)

    expect(await a.books.toArray()).toEqual([expect.objectContaining({ name: 'tarde' })])
    expect(await b.books.toArray()).toEqual([expect.objectContaining({ name: 'tarde' })])
  })

  it('replaces the seeded defaults with edits from another device', async () => {
    const remote = new MemoryRemote()
    const a = newDevice()
    const b = newDevice()
    expect((await b.settings.get(SETTINGS_ID))?.theme).toBe('system')

    await patch(a.settings, SETTINGS_ID, { theme: 'dark' })
    await syncOnce(a, remote)
    await syncOnce(b, remote)

    expect((await b.settings.get(SETTINGS_ID))?.theme).toBe('dark')
  })
})

describe('batches', () => {
  const row = '12345678' // 10 characters as JSON

  it('closes a batch at the row count or the byte budget', () => {
    expect(batches([row, row, row], 2, 1_000)).toEqual([[row, row], [row]])
    expect(batches([row, row, row], 500, 25)).toEqual([[row, row], [row]])
  })

  it('sends a row larger than the budget on its own', () => {
    expect(batches([row, 'x'.repeat(100), row], 500, 25)).toEqual([[row], ['x'.repeat(100)], [row]])
  })
})
