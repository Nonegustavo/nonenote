import { describe, expect, it } from 'vitest'
import { dailyId, dailyTitle, fillTemplate, isDayKey } from './daily'

describe('the note of a day', () => {
  it('has a fixed id and a written title', () => {
    expect(dailyId('2026-12-15')).toBe('dia-2026-12-15')
    expect(dailyTitle('2026-12-15')).toBe('Terça, 15 de dezembro de 2026')
    expect(dailyTitle('2026-12-19')).toBe('Sábado, 19 de dezembro de 2026')
  })

  it('takes only real dates', () => {
    expect(isDayKey('2026-12-15')).toBe(true)
    expect(isDayKey('hoje')).toBe(false)
    expect(isDayKey('2026-13-40')).toBe(false)
  })
})

describe('templates', () => {
  it('fills date, time, weekday and title', () => {
    const now = new Date(2026, 11, 15, 9, 5)
    expect(fillTemplate('{{data}} {{hora}} {{dia}} {{titulo}} {{ Título }}', now, 'Reunião')).toBe('15/12/2026 09:05 terça-feira Reunião Reunião')
    expect(fillTemplate('{{outra}}', now)).toBe('{{outra}}')
  })
})
