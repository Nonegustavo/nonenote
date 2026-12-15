import { RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Confirm } from '../../components/Modal'
import { useToast } from '../../components/Toast'
import { Button, Empty, IconButton, Page, SkeletonCard } from '../../components/ui'
import { useTrash } from '../../db/hooks'
import type { Note } from '../../db/types'
import { excerpt, shownTitle } from './logic'
import { deleteNote, restoreFromTrash, TRASH_DAYS } from './store'

const daysLeft = (note: Note, now: number): number => Math.max(0, TRASH_DAYS - Math.floor((now - (note.trashedAt ?? now)) / 86_400_000))

/** #/lixeira: the notes thrown away in the last 30 days, to bring back or delete for good. */
export default function TrashPage() {
  const notes = useTrash()
  const toast = useToast()
  const [now] = useState(() => Date.now())
  const [emptying, setEmptying] = useState(false)

  return (
    <Page title="Lixeira" subtitle={`Notas apagadas somem de vez depois de ${TRASH_DAYS} dias`} icon={Trash2} tone="notes">
      {!notes ? (
        <SkeletonCard lines={3} />
      ) : notes.length === 0 ? (
        <Empty>A lixeira está vazia.</Empty>
      ) : (
        <>
          <ul className="space-y-2">
            {notes.map((note) => (
              <li key={note.id} className="flex items-start gap-2 rounded-2xl border border-line bg-surface p-3">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-semibold">{shownTitle(note)}</h2>
                  {excerpt(note.body) && <p className="mt-0.5 line-clamp-2 text-sm text-ink-2">{excerpt(note.body)}</p>}
                  <p className="mt-1 text-xs text-muted">
                    {daysLeft(note, now) === 0 ? 'Some hoje' : `Some em ${daysLeft(note, now)} ${daysLeft(note, now) === 1 ? 'dia' : 'dias'}`}
                  </p>
                </div>
                <IconButton
                  label="Restaurar"
                  onClick={() => {
                    void restoreFromTrash(note.id).then(() => toast({ message: 'Nota de volta às notas.' }))
                  }}
                >
                  <RotateCcw size={18} />
                </IconButton>
                <IconButton
                  label="Apagar de vez"
                  onClick={() => {
                    void deleteNote(note.id).then(() => toast({ message: 'Nota apagada de vez.' }))
                  }}
                >
                  <Trash2 size={18} />
                </IconButton>
              </li>
            ))}
          </ul>
          <Button variant="ghost" className="w-full" onClick={() => setEmptying(true)}>
            <Trash2 size={18} /> Esvaziar a lixeira
          </Button>
        </>
      )}
      {emptying && notes && (
        <Confirm
          title="Esvaziar a lixeira?"
          message={`${notes.length === 1 ? 'A nota some' : `As ${notes.length} notas somem`} de vez, com fotos, desenhos e gravações.`}
          confirmLabel="Esvaziar"
          danger
          onConfirm={() => {
            setEmptying(false)
            void Promise.all(notes.map((note) => deleteNote(note.id)))
          }}
          onClose={() => setEmptying(false)}
        />
      )}
    </Page>
  )
}
