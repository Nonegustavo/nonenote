import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { showToast } from '../../components/Toast'
import { isAndroidApp } from '../../lib/platform'
import { shrinkPicture } from './image'
import { mediaRef } from './markdown'
import { addPicture, createNote } from './store'
import { patch } from '../../db/repo'
import { db } from '../../db/schema'

/** What another app sent through Android's Compartilhar (android/.../ShareInPlugin.kt). */
export interface SharedIn {
  text: string
  subject: string
  files: { path: string; mime: string; name: string }[]
}

interface ShareInPlugin {
  discard(options: { path: string }): Promise<void>
  addListener(event: 'shared', listener: (shared: SharedIn) => void): Promise<PluginListenerHandle>
}

const ShareIn = registerPlugin<ShareInPlugin>('ShareIn')

/**
 * A shared text or link becomes the note's text, its subject (a page's title, an e-mail's subject) the
 * title, unless it only repeats the text.
 */
export function sharedNote(shared: Pick<SharedIn, 'text' | 'subject'>): { title: string; body: string } {
  const text = shared.text.trim()
  const subject = shared.subject.trim()
  if (!subject || subject === text) return { title: '', body: text }
  return { title: subject, body: text }
}

/** Makes a note of what was shared, with its photos in the text; the note's id. */
export async function receiveShared(shared: SharedIn): Promise<string> {
  const note = await createNote(sharedNote(shared))
  const placed: string[] = []
  for (const file of shared.files) {
    try {
      const blob = await (await fetch(Capacitor.convertFileSrc(file.path))).blob()
      const picture = await addPicture(note.id, await shrinkPicture(blob))
      placed.push(mediaRef(picture.id))
    } catch {
      // A photo that can't be read is left out.
    } finally {
      void ShareIn.discard({ path: file.path }).catch(() => undefined)
    }
  }
  if (placed.length > 0) {
    const body = [note.body.trim(), ...placed].filter(Boolean).join('\n')
    await patch(db.notes, note.id, { body })
  }
  return note.id
}

/** In the Android app (from the APK that receives shares): opens each shared text, link or photo as a new note. */
export function useSharedIn(): void {
  const navigate = useNavigate()
  useEffect(() => {
    if (!isAndroidApp() || !Capacitor.isPluginAvailable('ShareIn')) return
    let handle: PluginListenerHandle | undefined
    let gone = false
    void ShareIn.addListener('shared', (shared) => {
      receiveShared(shared)
        .then((id) => {
          navigate(`/nota/${id}`)
          showToast({ message: 'Nota criada com o que você compartilhou.' })
        })
        .catch(() => showToast({ message: 'Não deu para criar a nota com o que foi compartilhado.' }))
    }).then((h) => {
      if (gone) void h.remove()
      else handle = h
    })
    return () => {
      gone = true
      void handle?.remove()
    }
  }, [navigate])
}
