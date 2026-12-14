import { describe, expect, it } from 'vitest'
import { extensionOf, fitSize } from './image'

describe('fitSize', () => {
  it('shrinks the longest side to the limit and keeps the shape', () => {
    expect(fitSize(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitSize(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 })
  })

  it('never enlarges', () => {
    expect(fitSize(800, 600, 1600)).toEqual({ width: 800, height: 600 })
  })
})

describe('extensionOf', () => {
  it('names the file by its type', () => {
    expect(extensionOf('image/webp')).toBe('webp')
    expect(extensionOf('image/jpeg')).toBe('jpg')
    expect(extensionOf('image/png')).toBe('png')
  })
})
