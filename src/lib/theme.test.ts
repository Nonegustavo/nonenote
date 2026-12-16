import { describe, expect, it } from 'vitest'
import { resolveTheme } from './theme'

describe('resolveTheme', () => {
  it('keeps a fixed choice whatever the device prefers', () => {
    expect(resolveTheme('light', false)).toBe('light')
    expect(resolveTheme('dark', true)).toBe('dark')
  })

  it('follows the device for system', () => {
    expect(resolveTheme('system', true)).toBe('light')
    expect(resolveTheme('system', false)).toBe('dark')
  })

  it('treats a missing choice as system', () => {
    expect(resolveTheme(undefined, true)).toBe('light')
    expect(resolveTheme(undefined, false)).toBe('dark')
  })
})
