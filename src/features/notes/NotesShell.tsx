import { LayoutTemplate, Plus } from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import { Outlet, useLocation, useMatch, useNavigate } from 'react-router'
import { Button } from '../../components/ui'
import { useBooks, useNote } from '../../db/hooks'
import { useWide } from '../../lib/useWide'
import { SyncLine } from '../settings/SyncLine'
import { shownTitle } from './logic'
import { NoteList, TemplateChooser, filterFromParams, filterName, filterToParams, useNewNote, useTemplates, type ListFilter } from './NoteList'

/**
 * The notes on the computer: the app's name over the list of notes and, beside it, the open note (or the
 * empty page). On the phone the list and the note are screens of their own, and this adds nothing.
 */
export default function NotesShell() {
  return useWide() ? <WideNotes /> : <Outlet />
}

function WideNotes() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const activeId = useMatch('/nota/:id')?.params.id
  const note = useNote(activeId ?? '')
  const books = useBooks()
  const templates = useTemplates()
  // The list keeps its filter while notes open beside it; at #/ the address says it (the menu's Modelos, a tag tapped in a note).
  const [filter, setFilter] = useState<ListFilter>(() => filterFromParams(new URLSearchParams(search)))
  useEffect(() => {
    if (pathname === '/') setFilter(filterFromParams(new URLSearchParams(search)))
  }, [pathname, search])
  const changeFilter = (next: ListFilter) => {
    setFilter(next)
    if (pathname === '/') navigate({ search: filterToParams(next).toString() }, { replace: true })
  }
  const add = useNewNote(filter)
  const [choosing, setChoosing] = useState(false)

  const book = note ? books?.find((b) => b.id === note.bookId) : undefined
  const where = activeId && note && !note.deleted ? [book?.name, shownTitle(note)].filter(Boolean).join(' › ') : filterName(filter, books)

  return (
    // As tall as the window: the open note's page (or the empty one) fills the rest of it, down to a small gap.
    <div className="mx-auto flex min-h-dvh w-full max-w-[90rem] flex-col gap-5 px-10 pt-8 pb-4">
      <header className="flex h-11 shrink-0 items-center justify-between gap-4">
        <div className="flex min-w-0 items-baseline gap-3.5">
          <span className="font-serif text-[26px] font-semibold">NoneNote</span>
          {where && <span className="min-w-0 truncate text-sm text-ink-2">{where}</span>}
        </div>
        <div className="flex shrink-0 gap-2.5">
          {templates.length > 0 && (
            <Button size="sm" variant="ghost" className="border border-line" onClick={() => setChoosing(true)}>
              <LayoutTemplate size={16} /> De um modelo
            </Button>
          )}
          <Button size="sm" variant="primary" onClick={() => void add()}>
            <Plus size={16} /> Nova nota
          </Button>
        </div>
      </header>

      <div className="flex flex-1 items-start gap-7">
        <aside aria-label="Notas" className="scroll-fade-y sticky top-0 flex max-h-dvh w-[290px] shrink-0 flex-col gap-4 overflow-y-auto pt-2 pb-8">
          <NoteList filter={filter} onFilter={changeFilter} activeId={activeId} />
          <div className="px-3 text-xs">
            <SyncLine />
          </div>
        </aside>
        <div className="flex min-w-0 max-w-[58rem] flex-1 flex-col self-stretch">
          {/* The note's page comes in its own chunk: the list stays while it loads. */}
          <Suspense fallback={null}>
            <Outlet />
          </Suspense>
        </div>
      </div>

      {choosing && <TemplateChooser onClose={() => setChoosing(false)} onShowAll={() => navigate('/?modelos=1')} />}
    </div>
  )
}
