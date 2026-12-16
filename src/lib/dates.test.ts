import { describe, expect, it } from 'vitest'
import { listDay } from './dates'

describe('listDay', () => {
  const at = (iso: string) => new Date(iso).getTime()
  it('says today and yesterday in words', () => {
    expect(listDay(at('2026-03-10T09:00:00'), '2026-03-10')).toBe('hoje')
    expect(listDay(at('2026-03-09T23:30:00'), '2026-03-10')).toBe('ontem')
  })
  it('gives day and month, and the year when it is another', () => {
    expect(listDay(at('2026-03-02T12:00:00'), '2026-03-10')).toBe('02/03')
    expect(listDay(at('2025-12-28T12:00:00'), '2026-01-03')).toBe('28/12/25')
  })
})
