import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { NoneNoteDB } from '../../db/schema'
import { relinkRenamed } from './store'

let n = 0
const newDb = () => new NoneNoteDB(`store-${++n}`)
const note = (id: string, title: string, body = '') => ({ id, title, body, tags: [], createdAt: 0, updatedAt: 1, deleted: 0 as const, dirty: 0 as const })

describe('relinkRenamed', () => {
  it('points the other notes’ links to the new title', async () => {
    const db = newDb()
    await db.notes.bulkPut([note('a', 'Pão integral'), note('b', 'B', 'ver [[pão]] e [[Bolo]]'), note('c', 'C', 'nada')])

    expect(await relinkRenamed('a', 'Pão', db)).toBe(1)

    expect((await db.notes.get('b'))?.body).toBe('ver [[Pão integral]] e [[Bolo]]')
    expect((await db.notes.get('b'))?.dirty).toBe(1)
    expect((await db.notes.get('c'))?.dirty).toBe(0)
  })

  it('leaves links alone when another note still has the old title', async () => {
    const db = newDb()
    await db.notes.bulkPut([note('a', 'Novo'), note('x', 'Pão'), note('b', 'B', '[[Pão]]')])

    expect(await relinkRenamed('a', 'Pão', db)).toBe(0)
    expect((await db.notes.get('b'))?.body).toBe('[[Pão]]')
  })
})
