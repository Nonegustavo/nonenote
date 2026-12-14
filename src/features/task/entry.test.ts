import { describe, expect, it } from 'vitest'
import { buildEntry, pageOf } from './entry'

describe('pageOf', () => {
  it('puts a day on its page', () => {
    expect(pageOf({ kind: 'today' }, '2026-12-14')).toEqual({ log: 'daily', date: '2026-12-14' })
    expect(pageOf({ kind: 'tomorrow' }, '2026-12-31')).toEqual({ log: 'daily', date: '2027-01-01' })
    expect(pageOf({ kind: 'day', day: '2027-02-03' }, '2026-12-14')).toEqual({ log: 'daily', date: '2027-02-03' })
  })

  it('puts this month in its list and a month ahead in the future log', () => {
    expect(pageOf({ kind: 'month', month: '2026-12' }, '2026-12-14')).toEqual({ log: 'monthly', month: '2026-12' })
    expect(pageOf({ kind: 'month', month: '2027-03' }, '2026-12-14')).toEqual({ log: 'future', month: '2027-03' })
    expect(pageOf({ kind: 'month', month: '2026-01' }, '2026-12-14')).toEqual({ log: 'monthly', month: '2026-12' })
  })
})

describe('buildEntry', () => {
  const note = { id: 'n1', title: 'Viagem' }

  it('writes an open bullet at the end of the page, linked to the note', () => {
    expect(buildEntry({ type: 'task', text: '  Comprar   passagem ', place: { kind: 'today' } }, { log: 'daily', date: '2026-12-14' }, [0, 4, 2], note)).toEqual({
      type: 'task',
      text: 'Comprar passagem',
      log: 'daily',
      date: '2026-12-14',
      status: 'open',
      order: 5,
      migrationCount: 0,
      note: { id: 'n1', title: 'Viagem' },
    })
  })

  it('keeps the time and the priority, and starts an empty page at 0', () => {
    const entry = buildEntry({ type: 'event', text: 'Voo', place: { kind: 'today' }, time: '07:30', priority: true }, { log: 'monthly', month: '2026-12' }, [], note)
    expect(entry).toMatchObject({ type: 'event', month: '2026-12', log: 'monthly', order: 0, time: '07:30', priority: true })
    expect(buildEntry({ type: 'task', text: 'x', place: { kind: 'today' }, time: '7h' }, { log: 'daily', date: '2026-12-14' }, [], note)).not.toHaveProperty('time')
  })
})
