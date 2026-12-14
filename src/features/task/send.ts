import type { SupabaseClient } from '@supabase/supabase-js'
import { patch } from '../../db/repo'
import { db } from '../../db/schema'
import type { Note } from '../../db/types'
import { dayKey } from '../../lib/dates'
import { newId } from '../../lib/ids'
import { buildEntry, pageOf, whereOf, type SendChoice } from './entry'

/** NoneTask, on the web: where a bullet's link to its note is read (see docs/nonetask-link-da-nota.md). */
export const NONETASK_URL = 'https://nonegustavo.github.io/nonetask/'

/**
 * Writes the note into NoneTask as a bullet, straight into its table (same account, same Supabase
 * project), as NoneTask itself would: it shows up there on the next sync. Needs a signed-in session.
 */
export async function sendToTask(client: SupabaseClient, note: Note, choice: SendChoice, now = new Date()): Promise<void> {
  const page = pageOf(choice.place, dayKey(now))
  let query = client.from('task_records').select('data').eq('collection', 'entries').eq('deleted', false).eq('data->>log', page.log)
  query = page.log === 'daily' ? query.eq('data->>date', page.date) : query.eq('data->>month', page.month)
  const { data: rows, error: readError } = await query
  if (readError) throw new Error(readError.message)
  const siblings = (rows ?? []).map((row) => row.data as { order?: number; parentId?: string }).filter((data) => !data.parentId)
  const entry = buildEntry(
    choice,
    page,
    siblings.map((data) => Number(data.order) || 0),
    { id: note.id, title: note.title.trim() },
  )
  const entryId = newId()
  const { error } = await client.rpc('push_task_records', {
    items: [{ collection: 'entries', id: entryId, data: entry, updated_at: now.getTime(), deleted: false }],
  })
  if (error) throw new Error(error.message)
  const current = await db.notes.get(note.id)
  await patch(db.notes, note.id, {
    sentToTask: [...(current?.sentToTask ?? []), { entryId, text: String(entry.text), where: whereOf(page), at: now.getTime() }],
  })
}

/** What became of the bullets made from a note: 'open', 'done', 'migrated', 'scheduled', 'cancelled' or 'deleted'. */
export async function taskStatuses(client: SupabaseClient, ids: string[]): Promise<Record<string, string>> {
  if (ids.length === 0) return {}
  const { data, error } = await client.from('task_records').select('id, data, deleted').eq('collection', 'entries').in('id', ids)
  if (error) throw new Error(error.message)
  const result: Record<string, string> = {}
  for (const row of data ?? []) result[row.id as string] = row.deleted ? 'deleted' : String((row.data as { status?: string }).status ?? 'open')
  return result
}
