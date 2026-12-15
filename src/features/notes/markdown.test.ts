import { describe, expect, it } from 'vitest'
import { addTableColumn, addTableRow, formatTable, mediaIn, mediaRef, parseBody, parseInline, plainText, tableAt, toggleCheck, withoutMedia } from './markdown'

describe('inline marks', () => {
  it('reads italic, strike, highlight, code and labelled links, nested too', () => {
    expect(parseInline('*a* ~~b~~ ==c== `d` [site](https://exemplo.com)')).toEqual([
      { kind: 'italic', parts: [{ kind: 'text', text: 'a' }] },
      { kind: 'text', text: ' ' },
      { kind: 'strike', parts: [{ kind: 'text', text: 'b' }] },
      { kind: 'text', text: ' ' },
      { kind: 'mark', parts: [{ kind: 'text', text: 'c' }] },
      { kind: 'text', text: ' ' },
      { kind: 'code', text: 'd' },
      { kind: 'text', text: ' ' },
      { kind: 'url', url: 'https://exemplo.com', label: 'site' },
    ])
    expect(plainText(parseInline('**muito _bom_** e ~~*não*~~'))).toBe('muito bom e não')
  })

  it('leaves marks inside code alone', () => {
    expect(parseInline('`**x**`')).toEqual([{ kind: 'code', text: '**x**' }])
  })
})

describe('blocks', () => {
  it('reads quotes, rules, code and tables', () => {
    const body = '> citação\n---\n```\nlet a = 1\n```\n| A | B |\n| :-- | --: |\n| 1 | 2 |'
    expect(parseBody(body).map((b) => b.kind)).toEqual(['quote', 'rule', 'code', 'table'])
    const cell = (text: string) => [{ kind: 'text', text }]
    expect(parseBody(body)[3]).toMatchObject({ head: [cell('A'), cell('B')], align: ['left', 'right'], rows: [[cell('1'), cell('2')]] })
    expect(parseBody(body)[2]).toMatchObject({ lines: ['let a = 1'] })
  })

  it('reads a picture placed in the text', () => {
    expect(parseBody(`antes\n${mediaRef('m1')}\ndepois`).map((b) => b.kind)).toEqual(['text', 'media', 'text'])
    expect(parseBody(mediaRef('m1'))[0]).toMatchObject({ id: 'm1', line: 0 })
  })

  it('is not a table without the line under the header', () => {
    expect(parseBody('| a | b |\ntexto').map((b) => b.kind)).toEqual(['text', 'text'])
  })
})

describe('media in the text', () => {
  it('lists and removes the pictures placed', () => {
    const body = `a\n${mediaRef('m1')}\nb\n${mediaRef('m2')}`
    expect(mediaIn(body)).toEqual(['m1', 'm2'])
    expect(withoutMedia(body, 'm1')).toBe(`a\nb\n${mediaRef('m2')}`)
  })
})

describe('checked items to the end', () => {
  const list = 'compras\n- [ ] pão\n- [ ] leite\n- [ ] café\n- [x] sal\nfim'

  it('moves a ticked item after the others still open', () => {
    expect(toggleCheck(list, 1, true)).toBe('compras\n- [ ] leite\n- [ ] café\n- [x] sal\n- [x] pão\nfim')
  })

  it('brings an unticked item back before the ticked ones', () => {
    expect(toggleCheck(list, 4, true)).toBe('compras\n- [ ] pão\n- [ ] leite\n- [ ] café\n- [ ] sal\nfim')
    const done = 'x\n- [ ] a\n- [x] b\n- [x] c'
    expect(toggleCheck(done, 3, true)).toBe('x\n- [ ] a\n- [ ] c\n- [x] b')
  })

  it('takes the items under it along', () => {
    expect(toggleCheck('- [ ] a\n  - [ ] a1\n- [ ] b', 0, true)).toBe('- [ ] b\n- [x] a\n  - [ ] a1')
  })

  it('without sort, only ticks', () => {
    expect(toggleCheck(list, 1)).toBe('compras\n- [x] pão\n- [ ] leite\n- [ ] café\n- [x] sal\nfim')
  })
})

describe('tables', () => {
  const lines = ['| Nome | Qtd |', '| --- | --: |', '| arroz | 2 |']

  it('finds the table around a line', () => {
    expect(tableAt(['texto', ...lines, 'depois'], 2)).toEqual({ from: 1, to: 4 })
    expect(tableAt(['texto', ...lines], 0)).toBeUndefined()
  })

  it('lines up the columns, keeping the alignment', () => {
    expect(formatTable(lines)).toEqual(['| Nome  | Qtd |', '| ----- | --: |', '| arroz | 2   |'])
  })

  it('adds a row and a column', () => {
    expect(addTableRow(lines, 2)).toEqual([...lines, '|  |  |'])
    expect(addTableRow(lines, 0)[2]).toBe('|  |  |')
    expect(addTableColumn(lines)).toEqual(['| Nome | Qtd | Coluna 3 |', '| --- | --: | --- |', '| arroz | 2 |  |'])
  })
})
