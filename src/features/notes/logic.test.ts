import { describe, expect, it } from 'vitest'
import {
  backlinks,
  completeLink,
  excerpt,
  filterNotes,
  fold,
  linksIn,
  normalizeTag,
  noteByTitle,
  openLinkAt,
  parseBody,
  parseInline,
  renameLinks,
  shareText,
  sortNotes,
  tagCounts,
  toggleCheck,
  withTags,
} from './logic'

const note = (id: string, title: string, body = '', extra: object = {}) => ({
  id,
  title,
  body,
  tags: [] as string[],
  deleted: 0 as 0 | 1,
  updatedAt: 0,
  ...extra,
})

describe('tags', () => {
  it('normalizes what is typed', () => {
    expect(normalizeTag('#Receitas')).toBe('receitas')
    expect(normalizeTag('  lista de compras ')).toBe('lista-de-compras')
    expect(normalizeTag('#!?')).toBe('')
    expect(normalizeTag('Ação')).toBe('ação')
  })

  it('adds without repeats', () => {
    expect(withTags(['casa'], ['#Casa', 'viagem', ''])).toEqual(['casa', 'viagem'])
  })

  it('counts the tags of live notes', () => {
    const notes = [note('a', 'A', '', { tags: ['x', 'y'] }), note('b', 'B', '', { tags: ['x'] }), note('c', 'C', '', { tags: ['y', 'z'], deleted: 1 })]
    expect(tagCounts(notes)).toEqual([
      { tag: 'x', count: 2 },
      { tag: 'y', count: 1 },
    ])
  })
})

describe('links between notes', () => {
  it('finds the titles linked in a text, once each', () => {
    expect(linksIn('Ver [[Receita de pão]] e [[receita de PÃO]] e [[Viagem]]')).toEqual(['Receita de pão', 'Viagem'])
    expect(linksIn('[[]] e [[ ]]')).toEqual([])
  })

  it('finds a note by its title, ignoring case and accents', () => {
    const notes = [note('a', 'Receita de pão'), note('b', 'Viagem', '', { deleted: 1 })]
    expect(noteByTitle(notes, 'receita de pao')?.id).toBe('a')
    expect(noteByTitle(notes, 'Viagem')).toBeUndefined()
  })

  it('keeps links pointing to a renamed note', () => {
    expect(renameLinks('Ver [[Pão]], [[pao]] e [[Bolo]]', 'Pão', 'Pão de fermentação natural')).toBe(
      'Ver [[Pão de fermentação natural]], [[Pão de fermentação natural]] e [[Bolo]]',
    )
    expect(renameLinks('[[A]]', 'A', '  ')).toBe('[[A]]')
  })

  it('lists the notes that link here', () => {
    const target = note('t', 'Ideias')
    const notes = [target, note('a', 'A', 'ver [[ideias]]'), note('b', 'B', 'nada'), note('c', 'C', '[[Ideias]]', { deleted: 1 })]
    expect(backlinks(notes, target).map((n) => n.id)).toEqual(['a'])
  })

  it('knows when the cursor is inside an open [[', () => {
    expect(openLinkAt('ver [[rec', 9)).toEqual({ from: 4, typed: 'rec' })
    expect(openLinkAt('ver [[rec]] e', 13)).toBeUndefined()
    expect(openLinkAt('sem link', 8)).toBeUndefined()
  })

  it('completes the link being typed', () => {
    expect(completeLink('ver [[rec e mais', 9, 'Receita')).toEqual({ text: 'ver [[Receita]] e mais', cursor: 15 })
    expect(completeLink('ver [[rec]]', 9, 'Receita')).toEqual({ text: 'ver [[Receita]]', cursor: 15 })
    expect(completeLink('ver ', 4, 'Receita')).toEqual({ text: 'ver [[Receita]]', cursor: 15 })
  })
})

describe('the list of notes', () => {
  it('puts pinned notes first, then the newest', () => {
    const notes = [note('a', 'A', '', { updatedAt: 3 }), note('b', 'B', '', { updatedAt: 5 }), note('c', 'C', '', { updatedAt: 1, pinned: true })]
    expect(sortNotes(notes).map((n) => n.id)).toEqual(['c', 'b', 'a'])
  })

  it('searches every word in the title, text and tags, without accents', () => {
    const notes = [
      note('a', 'Receita de pão', 'farinha e água', { tags: ['cozinha'] }),
      note('b', 'Viagem', 'levar casaco', { tags: ['ferias'] }),
      note('c', 'Pão', '', { deleted: 1 }),
    ]
    expect(filterNotes(notes, { query: 'pao agua' }).map((n) => n.id)).toEqual(['a'])
    expect(filterNotes(notes, { query: '#ferias' }).map((n) => n.id)).toEqual(['b'])
    expect(filterNotes(notes, {}).map((n) => n.id)).toEqual(['a', 'b'])
  })

  it('filters by book, by no book and by tag', () => {
    const notes = [note('a', 'A', '', { bookId: 'b1', tags: ['x'] }), note('b', 'B', '', { tags: ['x'] }), note('c', 'C', '', { bookId: 'b2' })]
    expect(filterNotes(notes, { bookId: 'b1' }).map((n) => n.id)).toEqual(['a'])
    expect(filterNotes(notes, { bookId: 'none' }).map((n) => n.id)).toEqual(['b'])
    expect(filterNotes(notes, { tag: 'x' }).map((n) => n.id)).toEqual(['a', 'b'])
  })

  it('shows the start of the text without markup', () => {
    expect(excerpt('# Título\n- [ ] comprar **pão**\nver [[Receita]]')).toBe('Título comprar pão ver Receita')
    expect(excerpt('a'.repeat(200), 10)).toBe('aaaaaaaaa…')
  })

  it('folds text for comparing', () => {
    expect(fold('  Ação   Rápida ')).toBe('acao rapida')
  })
})

describe('the text', () => {
  it('reads links, bold and web addresses in a line', () => {
    expect(parseInline('ver [[Pão]] e **já** em https://exemplo.com/a.')).toEqual([
      { kind: 'text', text: 'ver ' },
      { kind: 'link', title: 'Pão' },
      { kind: 'text', text: ' e ' },
      { kind: 'bold', parts: [{ kind: 'text', text: 'já' }] },
      { kind: 'text', text: ' em ' },
      { kind: 'url', url: 'https://exemplo.com/a' },
      { kind: 'text', text: '.' },
    ])
  })

  it('reads headings, lists and checklists', () => {
    const blocks = parseBody('# Título\n\n- um\n  - dois\n1. três\n- [x] feito\n- [ ] por fazer\ntexto')
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'blank', 'bullet', 'bullet', 'numbered', 'check', 'check', 'text'])
    expect(blocks[3]).toMatchObject({ indent: 1 })
    expect(blocks[5]).toMatchObject({ checked: true, line: 5 })
    expect(blocks[6]).toMatchObject({ checked: false, line: 6 })
  })

  it('ticks and unticks a checkbox', () => {
    const body = 'lista\n- [ ] pão\n- [x] leite'
    expect(toggleCheck(body, 1)).toBe('lista\n- [x] pão\n- [x] leite')
    expect(toggleCheck(body, 2)).toBe('lista\n- [ ] pão\n- [ ] leite')
    expect(toggleCheck(body, 0)).toBe(body)
  })
})

describe('the text for other apps', () => {
  it('sends the title and the text, without pictures or link brackets', () => {
    expect(shareText({ title: 'Compras', body: 'ver [[Pão]]\n![](media:m1)\n- [ ] leite' })).toBe('Compras\n\nver Pão\n- [ ] leite')
    expect(shareText({ title: '', body: 'só texto' })).toBe('só texto')
  })

  it('leaves tables, code fences and pictures out of the card’s excerpt', () => {
    expect(excerpt('| A | B |\n| --- | --- |\n| 1 | 2 |\n![](media:m1)\n```\nx\n```')).toBe('A · B 1 · 2 x')
  })
})
