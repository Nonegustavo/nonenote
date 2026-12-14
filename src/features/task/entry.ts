import { shiftDay } from '../../lib/dates'
import { monthOf } from '../../lib/months'

/** The kinds of bullet in NoneTask: a task (•), an event (○) and a note (–). */
export type BulletType = 'task' | 'event' | 'note'

export const BULLET_NAMES: Record<BulletType, string> = { task: 'Tarefa', event: 'Evento', note: 'Nota' }

/** Where in NoneTask: today's page, another day's page, or a month (this one's list, or the future log). */
export type Place = { kind: 'today' } | { kind: 'tomorrow' } | { kind: 'day'; day: string } | { kind: 'month'; month: string }

export interface SendChoice {
  type: BulletType
  text: string
  place: Place
  /** "HH:mm". */
  time?: string
  priority?: boolean
}

/** The page a bullet goes to, in NoneTask's own terms. */
export type TaskPage = { log: 'daily'; date: string } | { log: 'monthly' | 'future'; month: string }

export function pageOf(place: Place, today: string): TaskPage {
  switch (place.kind) {
    case 'today':
      return { log: 'daily', date: today }
    case 'tomorrow':
      return { log: 'daily', date: shiftDay(today, 1) }
    case 'day':
      return { log: 'daily', date: place.day }
    case 'month':
      return { log: place.month <= monthOf(today) ? 'monthly' : 'future', month: place.month <= monthOf(today) ? monthOf(today) : place.month }
  }
}

/** Day or month of a page, as kept in the note: AAAA-MM-DD or AAAA-MM. */
export const whereOf = (page: TaskPage): string => (page.log === 'daily' ? page.date : page.month)

/** What NoneTask keeps of the note a bullet came from, so its page links back to it. */
export interface NoteLink {
  id: string
  title: string
}

/**
 * A bullet of NoneTask (collection `entries` of `task_records`), in the format the app and its connector
 * write: open, at the end of its page (`order` after the last top-level bullet), and with `note`, the
 * note it came from.
 */
export function buildEntry(choice: SendChoice, page: TaskPage, siblingOrders: number[], note: NoteLink): Record<string, unknown> {
  const text = choice.text.replace(/\s+/g, ' ').trim().slice(0, 300)
  const order = siblingOrders.reduce((max, value) => Math.max(max, Number(value) || 0), -1) + 1
  return {
    type: choice.type,
    text,
    ...page,
    status: 'open',
    order,
    migrationCount: 0,
    ...(choice.priority && { priority: true }),
    ...(choice.time && /^\d{2}:\d{2}$/.test(choice.time) && { time: choice.time }),
    note: { id: note.id, title: note.title },
  }
}

