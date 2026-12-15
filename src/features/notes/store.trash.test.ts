import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { patch } from '../../db/repo'
import { db, SETTINGS_ID } from '../../db/schema'
import { mediaRef } from './markdown'
import { createFromTemplate, createNote, moveToTrash, openDaily, purgeTrash, restoreFromTrash, saveDrawing, TRASH_DAYS } from './store'

beforeEach(async () => {
  await Promise.all([db.notes.clear(), db.media.clear(), db.blobs.clear(), db.fileJobs.clear()])
})

describe('the trash', () => {
  it('keeps a thrown note for 30 days, unpinned, and brings it back', async () => {
    const note = await createNote({ title: 'Lista' })
    await patch(db.notes, note.id, { pinned: true })
    await moveToTrash(note.id)
    expect(await db.notes.get(note.id)).toMatchObject({ pinned: false, deleted: 0 })
    expect((await db.notes.get(note.id))?.trashedAt).toBeTypeOf('number')

    await restoreFromTrash(note.id)
    expect((await db.notes.get(note.id))?.trashedAt).toBeUndefined()
  })

  it('deletes for good only what is older than 30 days', async () => {
    const old = await createNote({ title: 'velha' })
    const recent = await createNote({ title: 'nova' })
    const now = Date.now()
    await patch(db.notes, old.id, { trashedAt: now - (TRASH_DAYS + 1) * 86_400_000 })
    await patch(db.notes, recent.id, { trashedAt: now - 86_400_000 })

    expect(await purgeTrash(now)).toBe(1)
    expect((await db.notes.get(old.id))?.deleted).toBe(1)
    expect((await db.notes.get(recent.id))?.deleted).toBe(0)
  })
})

describe('the note of a day', () => {
  it('is made once, with the day as its title, and found again', async () => {
    const first = await openDaily('2026-12-15')
    expect(first).toMatchObject({ id: 'dia-2026-12-15', title: 'Terça, 15 de dezembro de 2026', daily: '2026-12-15' })
    await patch(db.notes, first.id, { body: 'escrito' })
    expect((await openDaily('2026-12-15')).body).toBe('escrito')
    expect(await db.notes.count()).toBe(1)
  })

  it('comes back from the trash', async () => {
    const day = await openDaily('2026-12-16')
    await moveToTrash(day.id)
    await openDaily('2026-12-16')
    expect((await db.notes.get(day.id))?.trashedAt).toBeUndefined()
  })

  it('starts from the chosen template', async () => {
    const template = await createNote({ title: 'Diário', body: '## Manhã\n- [ ] {{dia}}', template: true })
    await db.settings.update(SETTINGS_ID, { dailyTemplateId: template.id })
    const day = await openDaily('2026-12-17')
    expect(day.title).toBe('Quinta, 17 de dezembro de 2026')
    expect(day.body).toMatch(/^## Manhã\n- \[ \] \S+/)
    expect(day.template).toBeUndefined()
    await db.settings.update(SETTINGS_ID, { dailyTemplateId: undefined })
  })
})

describe('templates', () => {
  it('copy the text and the drawings, pointing the text to the copies', async () => {
    const template = await createNote({ title: 'Reunião {{data}}', body: 'pauta', tags: ['trabalho'], template: true })
    const drawing = await saveDrawing(template.id, [], 'plain')
    await patch(db.notes, template.id, { body: `pauta\n${mediaRef(drawing!.id)}` })

    const note = await createFromTemplate(template.id)
    expect(note.title).toMatch(/^Reunião \d{2}\/\d{2}\/\d{4}$/)
    expect(note.tags).toEqual(['trabalho'])
    expect(note.template).toBeUndefined()
    const copies = await db.media.where('noteId').equals(note.id).toArray()
    expect(copies).toHaveLength(1)
    expect(copies[0].id).not.toBe(drawing!.id)
    expect(note.body).toBe(`pauta\n${mediaRef(copies[0].id)}`)
  })
})
