import { CalendarDays, LayoutTemplate, Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { FamilyIcon } from '../../components/brand'
import { Button, IconButton, Page } from '../../components/ui'
import { useBooks } from '../../db/hooks'
import { useWide } from '../../lib/useWide'
import { NoteList, TemplateChooser, filterFromParams, filterName, filterToParams, useNewNote, useTemplates, type ListFilter } from './NoteList'

/**
 * #/ : on the phone, the notes' screen (the list, filtered by the address: ?livro=, ?tag=, ?modelos=1).
 * On the computer the list is always beside the note (NotesShell), and this is the empty page next to it.
 */
export default function NotesPage() {
  return useWide() ? <NoNoteOpen /> : <PhoneNotes />
}

function PhoneNotes() {
  const navigate = useNavigate()
  const books = useBooks()
  const [params, setParams] = useSearchParams()
  const filter = filterFromParams(params)
  const templates = useTemplates()
  const add = useNewNote(filter)
  const [choosing, setChoosing] = useState(false)
  const setFilter = (next: ListFilter) => setParams(filterToParams(next), { replace: true })

  const actions = (
    <>
      {templates.length > 0 && (
        <IconButton label="Nova nota de um modelo" onClick={() => setChoosing(true)}>
          <LayoutTemplate size={20} />
        </IconButton>
      )}
      <IconButton label="Nota de hoje" onClick={() => navigate('/dia/hoje')}>
        <CalendarDays size={20} />
      </IconButton>
    </>
  )

  return (
    <Page title="Notas" subtitle={filterName(filter, books)} mark={<FamilyIcon app="note" size={36} />} tone="notes" actions={actions} fab>
      <NoteList filter={filter} onFilter={setFilter} />

      {choosing && <TemplateChooser onClose={() => setChoosing(false)} onShowAll={() => setFilter({ onlyTemplates: true })} />}

      <button
        type="button"
        onClick={() => void add()}
        aria-label="Nova nota"
        className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-30 flex size-14 items-center justify-center rounded-2xl bg-accent text-on-accent shadow-lg shadow-black/40 transition light:shadow-black/15 active:scale-95"
      >
        <Plus size={26} />
      </button>
    </Page>
  )
}

/** The computer, with no note open: a blank sheet that says what to do. */
function NoNoteOpen() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const add = useNewNote(filterFromParams(params))
  return (
    <div className="paper flex flex-1 flex-col">
      <div className="h-[calc(var(--g)*4)] shrink-0" />
      <p className="g-line text-ink-2">Escolha uma nota na lista, ou comece uma nova.</p>
      <div className="h-(--g) shrink-0" />
      <div className="flex gap-2 font-sans">
        <Button variant="primary" size="sm" onClick={() => void add()}>
          <Plus size={16} /> Nova nota
        </Button>
        <Button size="sm" onClick={() => navigate('/dia/hoje')}>
          <CalendarDays size={16} /> Nota de hoje
        </Button>
      </div>
    </div>
  )
}
