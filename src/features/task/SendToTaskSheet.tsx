import { useState } from 'react'
import { Modal } from '../../components/Modal'
import { Button, Field, Segmented, Switch, TextInput } from '../../components/ui'
import type { Note } from '../../db/types'
import { shiftDay } from '../../lib/dates'
import { monthOf, shiftMonth } from '../../lib/months'
import { useToday } from '../../lib/useToday'
import { supabase } from '../../sync/supabase'
import { useSyncState } from '../../sync/controller'
import { errorText, isConnectionError } from '../../sync/errors'
import { BULLET_NAMES, type BulletType, type Place } from './entry'
import { sendToTask } from './send'

type PlaceKind = Place['kind']

const PLACES: { value: PlaceKind; label: string }[] = [
  { value: 'today', label: 'Hoje' },
  { value: 'tomorrow', label: 'Amanhã' },
  { value: 'day', label: 'Dia' },
  { value: 'month', label: 'Mês' },
]

/**
 * Sends the note to NoneTask as a bullet (a task by default) on the page chosen. The bullet carries a
 * link back to the note.
 */
export function SendToTaskSheet({ note, onClose, onSent }: { note: Note; onClose: () => void; onSent: (where: string) => void }) {
  const today = useToday()
  const sync = useSyncState()
  const [text, setText] = useState(note.title.trim())
  const [type, setType] = useState<BulletType>('task')
  const [kind, setKind] = useState<PlaceKind>('today')
  const [day, setDay] = useState(shiftDay(today, 2))
  const [month, setMonth] = useState(shiftMonth(monthOf(today), 1))
  const [time, setTime] = useState('')
  const [priority, setPriority] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()

  const signedIn = Boolean(supabase && sync.email)
  const place: Place = kind === 'day' ? { kind, day } : kind === 'month' ? { kind, month } : { kind }
  const canSend = signedIn && text.trim().length > 0 && !busy && (kind !== 'day' || Boolean(day)) && (kind !== 'month' || Boolean(month))

  const send = async () => {
    if (!supabase || !canSend) return
    setBusy(true)
    setProblem(undefined)
    try {
      await sendToTask(supabase, note, { type, text, place, time: type === 'event' && time ? time : undefined, priority })
      onSent(kind === 'today' ? 'hoje' : kind === 'tomorrow' ? 'amanhã' : kind === 'day' ? 'o dia escolhido' : 'o mês escolhido')
      onClose()
    } catch (error) {
      setProblem(isConnectionError(error) ? 'Sem conexão. Tente de novo quando a internet voltar.' : `Não deu para enviar: ${errorText(error)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open title="Enviar ao NoneTask" onClose={onClose}>
      {!signedIn ? (
        <p className="text-sm text-ink-2">
          Para enviar ao NoneTask, entre na sua conta em Ajustes. É a mesma conta do NoneTask.
        </p>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          <Field label="Texto no NoneTask">
            <TextInput value={text} onChange={(event) => setText(event.target.value)} maxLength={300} placeholder="O que fazer" />
          </Field>
          <Field label="Tipo" group>
            <Segmented label="Tipo" value={type} onChange={setType} options={(['task', 'event', 'note'] as const).map((value) => ({ value, label: BULLET_NAMES[value] }))} />
          </Field>
          <Field label="Onde" group>
            <Segmented label="Onde" value={kind} onChange={setKind} options={PLACES} />
          </Field>
          {kind === 'day' && (
            <Field label="Dia">
              <TextInput type="date" value={day} min={today} onChange={(event) => setDay(event.target.value)} />
            </Field>
          )}
          {kind === 'month' && (
            <Field label="Mês">
              <TextInput type="month" value={month} min={monthOf(today)} onChange={(event) => setMonth(event.target.value)} />
            </Field>
          )}
          {type === 'event' && kind !== 'month' && (
            <Field label="Hora (opcional)">
              <TextInput type="time" value={time} onChange={(event) => setTime(event.target.value)} />
            </Field>
          )}
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Prioridade</span>
            <Switch label="Prioridade" checked={priority} onChange={setPriority} />
          </label>
          <p className="text-sm text-ink-2">No NoneTask, o item leva um link para esta nota.</p>
          {problem && (
            <p role="alert" className="text-sm text-critical">
              {problem}
            </p>
          )}
          <Button type="submit" variant="primary" className="w-full" disabled={!canSend}>
            {busy ? 'Enviando…' : 'Enviar'}
          </Button>
        </form>
      )}
    </Modal>
  )
}
