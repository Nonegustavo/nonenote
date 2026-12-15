import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { patch } from '../../db/repo'
import { db, type NoneNoteDB } from '../../db/schema'
import type { Media } from '../../db/types'
import { extensionOf } from './image'

/** The private bucket of Supabase Storage that keeps the pictures, one folder per user. */
export const BUCKET = 'note-media'

/** A delete waits this long, so the undo can still bring the picture back. */
export const DELETE_AFTER_MS = 60_000

/** What files.ts needs of Supabase Storage (a stand-in in the tests). */
export interface FileStore {
  upload(path: string, blob: Blob, mime: string): Promise<void>
  remove(path: string): Promise<void>
  download(path: string): Promise<Blob>
}

/** Where a picture's file goes: in the user's own folder, named by its id. */
export const pathOf = (userId: string, media: Pick<Media, 'id' | 'mime'>): string => `${userId}/${media.id}.${extensionOf(media.mime ?? 'image/jpeg')}`

/**
 * Sends the pictures taken here to Storage and deletes there the ones deleted here (a minute later).
 * A picture sent gets its `path`, which other devices use to download it. Runs after each sync.
 */
export async function syncFiles(database: NoneNoteDB, store: FileStore, userId: string, now = Date.now()): Promise<number> {
  let done = 0
  let failed: unknown
  for (const job of await database.fileJobs.toArray()) {
    const media = await database.media.get(job.id)
    if (job.op === 'upload') {
      const blob = (await database.blobs.get(job.id))?.blob
      if (!media || media.deleted || !blob) {
        if (!media || media.deleted) await database.fileJobs.delete(job.id)
        continue
      }
      const path = pathOf(userId, media)
      try {
        await store.upload(path, blob, media.mime ?? blob.type)
      } catch (error) {
        // This file waits for the next sync; the others still go.
        failed ??= error
        continue
      }
      // The job is done only if nothing replaced it meanwhile (a delete).
      await database.transaction('rw', database.fileJobs, async () => {
        if ((await database.fileJobs.get(job.id))?.op === 'upload') await database.fileJobs.delete(job.id)
      })
      await patch(database.media, job.id, { path })
      done++
    } else {
      if (now - job.at < DELETE_AFTER_MS) continue
      // Brought back by an undo (here or on another device): the file stays.
      if (media && !media.deleted) {
        await database.fileJobs.delete(job.id)
        continue
      }
      await store.remove(job.path)
      await database.fileJobs.delete(job.id)
      await database.blobs.delete(job.id)
      done++
    }
  }
  if (failed !== undefined) throw failed
  return done
}

/** Pictures being downloaded, so two screens showing one picture fetch it once. */
const downloads = new Map<string, Promise<void>>()
let fileStore: FileStore | undefined

/** Set by the sync controller once signed in, so pictures from other devices can be fetched. */
export function setFileStore(store: FileStore | undefined): void {
  fileStore = store
}

async function fetchPicture(media: Media): Promise<void> {
  if (!media.path || !fileStore) return
  const running = downloads.get(media.id)
  if (running) return running
  const store = fileStore
  const path = media.path
  const job = store
    .download(path)
    .then((blob) => db.blobs.put({ id: media.id, blob }))
    .then(() => undefined)
    .finally(() => downloads.delete(media.id))
  downloads.set(media.id, job)
  return job
}

/** A picture's or recording's file: on this device, or downloaded (and kept here). */
export async function blobOf(media: Media): Promise<Blob | undefined> {
  const local = (await db.blobs.get(media.id))?.blob
  if (local) return local
  if (!media.path) return undefined
  await fetchPicture(media)
  return (await db.blobs.get(media.id))?.blob
}

export type PictureState = { url: string } | { waiting: 'download' | 'elsewhere' | 'failed' }

/**
 * A picture's address for an <img>: from this device, or downloaded once (and kept) when it came from
 * another device. "elsewhere" while the other device hasn't sent it yet.
 */
export function usePicture(media: Media): PictureState {
  const row = useLiveQuery(() => db.blobs.get(media.id), [media.id])
  const [url, setUrl] = useState<string>()
  const [failed, setFailed] = useState(false)
  const blob = row?.blob
  useEffect(() => {
    if (!blob) return
    const address = URL.createObjectURL(blob)
    setUrl(address)
    return () => URL.revokeObjectURL(address)
  }, [blob])
  useEffect(() => {
    if (row !== undefined || !media.path) return
    let live = true
    fetchPicture(media).catch(() => {
      if (live) setFailed(true)
    })
    return () => {
      live = false
    }
    // Downloads once per picture and file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row, media.id, media.path])
  if (blob && url) return { url }
  if (failed) return { waiting: 'failed' }
  return { waiting: media.path ? 'download' : 'elsewhere' }
}
