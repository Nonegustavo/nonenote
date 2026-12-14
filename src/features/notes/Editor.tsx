import { FilePlus2, Link2 } from 'lucide-react'
import { useLayoutEffect, useMemo, useState, type RefObject } from 'react'
import type { Note } from '../../db/types'
import { completeLink, filterNotes, fold, openLinkAt, shownTitle, sortNotes } from './logic'

/**
 * The note's text while writing: a box that grows with it, on the page's grid. Typing [[ opens the
 * list of notes to link (or a new note with what was typed); the toolbar's link button does the same.
 */
export function Editor({
  value,
  onChange,
  notes,
  selfId,
  textarea,
  onBlur,
}: {
  value: string
  onChange: (value: string) => void
  notes: Note[]
  selfId: string
  textarea: RefObject<HTMLTextAreaElement | null>
  onBlur: () => void
}) {
  const [cursor, setCursor] = useState<number>()
  const open = cursor === undefined ? undefined : openLinkAt(value, cursor)

  // Grows to fit the text, a whole row of the grid at a time.
  useLayoutEffect(() => {
    const box = textarea.current
    if (!box) return
    box.style.height = 'auto'
    box.style.height = `${box.scrollHeight}px`
  }, [value, textarea])

  const suggestions = useMemo(() => {
    if (!open) return []
    return sortNotes(filterNotes(notes, { query: open.typed }).filter((note) => note.id !== selfId && note.title.trim())).slice(0, 6)
  }, [open, notes, selfId])
  const typed = open?.typed.trim() ?? ''
  const exists = typed && notes.some((note) => fold(note.title) === fold(typed))

  const pick = (title: string) => {
    if (cursor === undefined) return
    const next = completeLink(value, cursor, title)
    onChange(next.text)
    setCursor(next.cursor)
    requestAnimationFrame(() => {
      const box = textarea.current
      if (!box) return
      box.focus()
      box.setSelectionRange(next.cursor, next.cursor)
    })
  }

  const track = () => setCursor(textarea.current?.selectionStart ?? undefined)

  return (
    <div className="relative">
      <textarea
        ref={textarea}
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
          setCursor(event.target.selectionStart)
        }}
        onSelect={track}
        onKeyUp={track}
        onClick={track}
        onBlur={() => {
          // A tap on a suggestion blurs first; it keeps the list long enough to be picked.
          setTimeout(() => setCursor(undefined), 150)
          onBlur()
        }}
        placeholder="Escreva aqui. [[ liga outra nota, - [ ] faz uma caixa de marcar."
        aria-label="Texto da nota"
        rows={4}
        className="block min-h-[calc(var(--g)*4)] w-full resize-none overflow-hidden bg-transparent leading-(--g) outline-none placeholder:text-muted"
      />
      {open && (suggestions.length > 0 || typed) && (
        <ul role="listbox" aria-label="Ligar a uma nota" className="absolute inset-x-0 z-20 mt-1 overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
          {suggestions.map((note) => (
            <li key={note.id}>
              <button type="button" role="option" aria-selected={false} onMouseDown={(event) => event.preventDefault()} onClick={() => pick(note.title.trim())} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-surface-2">
                <Link2 size={15} className="shrink-0 text-muted" />
                <span className="truncate">{shownTitle(note)}</span>
              </button>
            </li>
          ))}
          {typed && !exists && (
            <li>
              <button type="button" role="option" aria-selected={false} onMouseDown={(event) => event.preventDefault()} onClick={() => pick(typed)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-ink-2 hover:bg-surface-2">
                <FilePlus2 size={15} className="shrink-0 text-muted" />
                <span className="truncate">Ligar a uma nota nova: “{typed}”</span>
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

/** Puts [[ at the cursor (or around the selected words), so the list of notes opens. */
export function startLink(box: HTMLTextAreaElement, value: string): { text: string; cursor: number } {
  const start = box.selectionStart ?? value.length
  const end = box.selectionEnd ?? start
  if (end > start) {
    const text = `${value.slice(0, start)}[[${value.slice(start, end)}]]${value.slice(end)}`
    return { text, cursor: end + 4 }
  }
  const before = value.slice(0, start)
  const space = before && !/\s$/.test(before) ? ' ' : ''
  const text = `${before}${space}[[${value.slice(start)}`
  return { text, cursor: start + space.length + 2 }
}

/** Starts a checklist item on a new line at the cursor. */
export function startCheck(box: HTMLTextAreaElement, value: string): { text: string; cursor: number } {
  const at = box.selectionStart ?? value.length
  const before = value.slice(0, at)
  const lineStart = before.lastIndexOf('\n') + 1
  const line = value.slice(lineStart, value.indexOf('\n', at) === -1 ? value.length : value.indexOf('\n', at))
  if (!line.trim()) {
    const text = `${value.slice(0, lineStart)}- [ ] ${value.slice(lineStart).replace(/^[^\n]*/, '')}`
    return { text, cursor: lineStart + 6 }
  }
  const text = `${before}\n- [ ] ${value.slice(at)}`
  return { text, cursor: at + 7 }
}
