import { Pencil, TextCursorInput, Trash2, X } from 'lucide-react'
import { Button, IconButton } from '../../components/ui'
import type { Media } from '../../db/types'
import { FullScreen } from './FullScreen'
import { DrawingSvg, Picture } from './parts'

/** A picture or drawing on the whole screen, to look at, edit (a drawing), put in the text or delete. */
export function Viewer({
  media,
  onClose,
  onDelete,
  onEdit,
  onPlace,
  onUnplace,
  inText,
}: {
  media: Media
  onClose: () => void
  onDelete: () => void
  onEdit?: () => void
  /** Puts it in the note's text (when it isn't there yet). */
  onPlace?: () => void
  /** Takes it out of the text; it stays among the note's attachments. */
  onUnplace?: () => void
  /** Whether it is in the note's text now. */
  inText?: boolean
}) {
  return (
    <FullScreen label={media.kind === 'drawing' ? 'Desenho' : 'Imagem'} onClose={onClose}>
      <header className="flex items-center justify-between gap-2 px-2 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2">
        <IconButton label="Fechar" onClick={onClose}>
          <X size={22} />
        </IconButton>
        <div className="flex gap-1">
          {inText
            ? onUnplace && (
                <Button variant="ghost" onClick={onUnplace}>
                  Tirar do texto
                </Button>
              )
            : onPlace && (
                <Button variant="ghost" onClick={onPlace}>
                  <TextCursorInput size={18} /> Pôr no texto
                </Button>
              )}
          {onEdit && (
            <IconButton label="Editar desenho" onClick={onEdit}>
              <Pencil size={20} />
            </IconButton>
          )}
          <IconButton label="Apagar" onClick={onDelete}>
            <Trash2 size={20} />
          </IconButton>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 items-center justify-center p-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        {media.kind === 'drawing' ? (
          <DrawingSvg media={media} className="max-h-full max-w-full rounded-lg border border-line" />
        ) : (
          <Picture media={media} fit="contain" className="max-h-full max-w-full rounded-lg" />
        )}
      </div>
    </FullScreen>
  )
}
