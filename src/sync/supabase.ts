import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { BUCKET, type FileStore } from '../features/notes/files'
import type { PulledRecord, Remote } from './engine'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** Null until the project's URL and publishable key are configured (see README). */
export const supabase: SupabaseClient | null =
  url && key
    ? // Login is e-mail + password only; reading tokens from the URL would clash with the hash routes.
      // NoneFit, NoneCash and NoneTask are served from the same site (nonegustavo.github.io): a key of its own keeps signing out
      // of one app from signing the others out too.
      createClient(url, key, { auth: { detectSessionInUrl: false, storageKey: 'nonenote-auth' } })
    : null

export function supabaseRemote(client: SupabaseClient): Remote {
  return {
    async push(records) {
      const { error } = await client.rpc('push_note_records', { items: records })
      if (error) throw new Error(error.message)
    },
    async pull(afterRev, limit) {
      const { data, error } = await client
        .from('note_records')
        .select('collection, id, data, updated_at, deleted, rev')
        .gt('rev', afterRev)
        .order('rev')
        .limit(limit)
      if (error) throw new Error(error.message)
      return data as PulledRecord[]
    },
  }
}

/** The pictures' files, in the private bucket (each user writes and reads only in their own folder). */
export function supabaseFiles(client: SupabaseClient): FileStore {
  const bucket = () => client.storage.from(BUCKET)
  return {
    async upload(path, blob, mime) {
      const { error } = await bucket().upload(path, blob, { contentType: mime, upsert: true, cacheControl: '31536000' })
      if (error) throw new Error(error.message)
    },
    async remove(path) {
      const { error } = await bucket().remove([path])
      if (error) throw new Error(error.message)
    },
    async download(path) {
      const { data, error } = await bucket().download(path)
      if (error || !data) throw new Error(error?.message ?? 'Não foi possível baixar a imagem.')
      return data
    },
  }
}
