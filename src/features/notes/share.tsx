import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { Share2 } from 'lucide-react'
import { useToast } from '../../components/Toast'
import { IconButton } from '../../components/ui'
import type { Media, Note } from '../../db/types'
import { isAndroidApp } from '../../lib/platform'
import { blobOf } from './files'
import { extensionOf } from './image'
import { shareText } from './logic'

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''))
    reader.onerror = () => reject(reader.error ?? new Error('Não deu para ler o arquivo.'))
    reader.readAsDataURL(blob)
  })

/** The note's pictures as files (on this device), for another app. */
async function pictureFiles(media: Media[]): Promise<{ name: string; blob: Blob }[]> {
  const files: { name: string; blob: Blob }[] = []
  for (const item of media.filter((m) => m.kind === 'image')) {
    const blob = await blobOf(item).catch(() => undefined)
    if (blob) files.push({ name: `nonenote-${item.id.slice(0, 8)}.${extensionOf(item.mime ?? blob.type)}`, blob })
  }
  return files
}

/**
 * Sends the note to another app (WhatsApp, e-mail, Keep…): its title and text, and its pictures. In the
 * Android app through Android's own Compartilhar; in a browser that can share, through the browser's;
 * otherwise the text is copied.
 */
export async function shareNote(note: Pick<Note, 'title' | 'body'>, media: Media[]): Promise<'shared' | 'copied' | 'cancelled'> {
  const text = shareText(note)
  const title = note.title.trim() || undefined
  try {
    if (isAndroidApp() && Capacitor.isPluginAvailable('Share')) {
      const files: string[] = []
      for (const file of await pictureFiles(media)) {
        const written = await Filesystem.writeFile({ path: `share/${file.name}`, data: await blobToBase64(file.blob), directory: Directory.Cache, recursive: true })
        files.push(written.uri)
      }
      await Share.share({ title, text, ...(files.length > 0 ? { files } : {}), dialogTitle: 'Compartilhar a nota' })
      return 'shared'
    }
    if (typeof navigator.share === 'function') {
      const files = (await pictureFiles(media)).map((file) => new File([file.blob], file.name, { type: file.blob.type }))
      const data: ShareData = { title, text, ...(files.length > 0 && navigator.canShare?.({ files }) ? { files } : {}) }
      await navigator.share(data)
      return 'shared'
    }
  } catch (error) {
    // Closed without choosing an app.
    if (error instanceof Error && /cancel|abort/i.test(`${error.name} ${error.message}`)) return 'cancelled'
    throw error
  }
  await navigator.clipboard.writeText(text)
  return 'copied'
}

export function ShareButton({ note, media }: { note: Pick<Note, 'title' | 'body'>; media: Media[] }) {
  const toast = useToast()
  return (
    <IconButton
      label="Compartilhar"
      onClick={() => {
        shareNote(note, media)
          .then((result) => {
            if (result === 'copied') toast({ message: 'Texto da nota copiado.' })
          })
          .catch(() => toast({ message: 'Não deu para compartilhar a nota.' }))
      }}
    >
      <Share2 size={20} />
    </IconButton>
  )
}
