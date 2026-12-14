import { describe, expect, it } from 'vitest'
import { addPoint, strokePath, touches } from './drawing'

describe('strokePath', () => {
  it('draws a dot, a line and a smoothed curve', () => {
    expect(strokePath([])).toBe('')
    expect(strokePath([5, 5])).toBe('M5 5l0 0')
    expect(strokePath([0, 0, 10, 10])).toBe('M0 0L10 10')
    expect(strokePath([0, 0, 10, 0, 20, 10])).toBe('M0 0Q10 0 15 5L20 10')
  })
})

describe('addPoint', () => {
  it('rounds and skips points too close to the last', () => {
    expect(addPoint([], 1.4, 2.6)).toEqual([1, 3])
    expect(addPoint([1, 3], 2, 3)).toEqual([1, 3])
    expect(addPoint([1, 3], 10, 3)).toEqual([1, 3, 10, 3])
  })
})

describe('touches', () => {
  const stroke = { color: 'ink', width: 4, points: [0, 0, 100, 0] }

  it('hits near the line and misses away from it', () => {
    expect(touches(stroke, 50, 5, 4)).toBe(true)
    expect(touches(stroke, 50, 20, 4)).toBe(false)
    expect(touches({ ...stroke, points: [10, 10] }, 12, 12, 2)).toBe(true)
  })
})
