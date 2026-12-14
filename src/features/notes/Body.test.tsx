import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { Note } from '../../db/types'
import { Body } from './Body'

const note = (id: string, title: string): Note => ({ id, title, body: '', tags: [], createdAt: 0, updatedAt: 0, deleted: 0, dirty: 0 })

const render = (body: string, notes: Note[] = []) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <Body body={body} notes={notes} onToggle={() => {}} onMissingLink={() => {}} onEdit={() => {}} />
    </MemoryRouter>,
  )

describe('Body', () => {
  it('links to a note that exists, by its id', () => {
    const html = render('ver [[orcamento]]', [note('n2', 'Orçamento')])
    expect(html).toContain('href="/nota/n2"')
    expect(html).toContain('orcamento')
  })

  it('offers to make a note that doesn’t exist yet', () => {
    const html = render('ver [[Nova ideia]]')
    expect(html).not.toContain('href="/nota/')
    expect(html).toMatch(/<button[^>]*>[^<]*Nova ideia/)
  })

  it('draws headings, checkboxes and web addresses', () => {
    const html = render('# Plano\n- [x] feito\n- [ ] falta\nhttps://example.com')
    expect(html).toContain('Plano')
    expect(html.match(/role="checkbox"/g)).toHaveLength(2)
    expect(html).toContain('aria-checked="true"')
    expect(html).toContain('href="https://example.com"')
  })
})
