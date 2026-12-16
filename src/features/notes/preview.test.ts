import { describe, expect, it } from 'vitest'
import { inlineMarks, previewLine, previewLines } from './preview'

const shown = (text: string) => {
  let out = ''
  let at = 0
  for (const [from, to] of inlineMarks(text)) {
    out += text.slice(at, from)
    at = to
  }
  return out + text.slice(at)
}

describe('inlineMarks', () => {
  it('hides the marks and keeps the words', () => {
    expect(shown('um **negrito** e *itálico*')).toBe('um negrito e itálico')
    expect(shown('~~riscado~~ ==marcado== `código`')).toBe('riscado marcado código')
    expect(shown('veja [[Mercado]] e [o site](https://exemplo.com)')).toBe('veja Mercado e o site')
  })

  it('finds marks inside marks', () => {
    expect(shown('**forte e _inclinado_**')).toBe('forte e inclinado')
  })

  it('leaves bare addresses and marks inside code alone', () => {
    expect(shown('https://exemplo.com/a_b_c')).toBe('https://exemplo.com/a_b_c')
    expect(shown('`**x**`')).toBe('**x**')
  })
})

describe('previewLine', () => {
  it('takes the # off a heading', () => {
    const line = previewLine('## Compras **hoje**')
    expect(line.kind).toBe('heading')
    expect(line.prefix).toEqual({ from: 0, to: 3, draw: 'none' })
    expect(line.hidden).toEqual([
      [11, 13],
      [17, 19],
    ])
  })

  it('draws lists and checkboxes, with the step in', () => {
    expect(previewLine('- pão').prefix).toEqual({ from: 0, to: 2, draw: 'bullet' })
    const item = previewLine('  - [x] leite')
    expect(item.kind).toBe('check')
    expect(item.indent).toBe(1)
    expect(item.prefix).toEqual({ from: 0, to: 8, draw: 'checked' })
    expect(item.doneFrom).toBe(8)
    expect(previewLine('- [ ]').prefix?.draw).toBe('check')
  })

  it('draws the number of a numbered item in its own square', () => {
    expect(previewLine('1. primeiro').prefix).toEqual({ from: 0, to: 3, draw: 'number', label: '1.' })
    expect(previewLine('    2) segundo').prefix).toEqual({ from: 0, to: 7, draw: 'number', label: '2.' })
    expect(previewLine('    2) segundo').indent).toBe(2)
  })

  it('knows quotes, lines and pictures', () => {
    expect(previewLine('> dito').prefix).toEqual({ from: 0, to: 2, draw: 'none' })
    expect(previewLine('---').kind).toBe('rule')
    expect(previewLine('![](media:abc-1)').kind).toBe('media')
  })
})

describe('previewLines', () => {
  it('leaves code and tables as they are', () => {
    const kinds = previewLines(['```', '**não**', '```', '| a | b |', '| - | - |', '| 1 | 2 |', 'fim']).map((line) => line.kind)
    expect(kinds).toEqual(['fence', 'code', 'fence', 'table', 'table', 'table', 'text'])
  })
})
