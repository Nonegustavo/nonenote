import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import { db } from '../../db/schema'
import type { Media } from '../../db/types'
import { AudioPlayer } from './AudioPlayer'
import { DrawingSvg, Picture } from './parts'

/** About how wide the page's text is on a phone, to size a picture's box to whole rows of the grid. */
const TEXT_WIDTH = 320

/** How many rows of the grid a picture takes in the text. */
export function mediaRows(media: Pick<Media, 'width' | 'height'>): number {
  const ratio = media.height / Math.max(1, media.width)
  return Math.min(10, Math.max(3, Math.round((TEXT_WIDTH * ratio) / 28)))
}

/**
 * A picture, drawing or recording placed in a note's text (![](media:<id>)): in the page as it reads,
 * and under its line in the editor. A tap on a picture or drawing opens it on the whole screen.
 */
export function MediaBlock({ id, onOpen }: { id: string; onOpen?: (media: Media) => void }) {
  const media = useLiveQuery(async () => (await db.media.get(id)) ?? null, [id])
  if (media === undefined) return <div className="g-line" />
  if (media === null || media.deleted) return <Missing>Anexo apagado</Missing>
  if (media.kind === 'audio') return <AudioPlayer media={media} />
  return (
    <div className="flex" style={{ height: `calc(var(--g) * ${mediaRows(media)})` }}>
      <button
        type="button"
        data-media=""
        onClick={() => onOpen?.(media)}
        aria-label={media.kind === 'drawing' ? 'Abrir desenho' : 'Abrir imagem'}
        className="h-full max-w-full overflow-hidden rounded-lg border border-line"
        style={{ aspectRatio: `${media.width} / ${media.height}` }}
      >
        {media.kind === 'drawing' ? <DrawingSvg media={media} className="size-full" /> : <Picture media={media} fit="contain" className="size-full" />}
      </button>
    </div>
  )
}

function Missing({ children }: { children: ReactNode }) {
  return <div className="g-line text-xs text-muted">{children}</div>
}
