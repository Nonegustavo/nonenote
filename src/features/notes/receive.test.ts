import { describe, expect, it } from 'vitest'
import { plainMime } from './recorder'
import { sharedNote } from './receive'

describe('a share from another app', () => {
  it('uses the subject as the title, unless it only repeats the text', () => {
    expect(sharedNote({ text: 'https://exemplo.com/receita', subject: 'Bolo de cenoura' })).toEqual({ title: 'Bolo de cenoura', body: 'https://exemplo.com/receita' })
    expect(sharedNote({ text: ' lembrar disso ', subject: '' })).toEqual({ title: '', body: 'lembrar disso' })
    expect(sharedNote({ text: 'igual', subject: 'igual' })).toEqual({ title: '', body: 'igual' })
  })
})

describe('a recording’s type', () => {
  it('drops the codec, as Storage checks it', () => {
    expect(plainMime('audio/webm;codecs=opus')).toBe('audio/webm')
    expect(plainMime('Audio/MP4')).toBe('audio/mp4')
  })
})
