import { describe, expect, it } from 'vitest'
import { dayOfMonth, monthLabel, shiftMonth } from './months'

describe('months', () => {
  it('shifts across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(shiftMonth('2026-05', 14)).toBe('2027-07')
  })

  it('clamps to the month length', () => {
    expect(dayOfMonth('2027-02', 31)).toBe('2027-02-28')
    expect(dayOfMonth('2028-02', 31)).toBe('2028-02-29')
  })

  it('names the month', () => expect(monthLabel('2026-12')).toBe('dezembro de 2026'))
})
