import { describe, expect, it } from 'vitest'
import { lineFix } from './gridLines'

describe('lineFix', () => {
  it('leaves a line height that comes out as asked', () => {
    expect(lineFix(280, 280)).toBe(1)
    expect(lineFix(280.6, 280)).toBe(1)
  })
  it('asks for more when the phone shrinks the line', () => {
    // 25px for 28px asked: 250 for 280.
    expect(lineFix(250, 280)).toBeCloseTo(1.12, 2)
    expect(28 * lineFix(250, 280) * (250 / 280)).toBeCloseTo(28, 1)
  })
  it('asks for less when the phone grows the line', () => {
    expect(lineFix(322, 280)).toBeCloseTo(0.8696, 3)
  })
  it('ignores what cannot be a real measure', () => {
    expect(lineFix(0, 280)).toBe(1)
    expect(lineFix(Number.NaN, 280)).toBe(1)
    expect(lineFix(5000, 280)).toBe(1)
  })
})
