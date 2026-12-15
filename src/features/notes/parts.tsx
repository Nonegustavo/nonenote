import { CloudOff, ImageOff, LoaderCircle } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cx } from '../../components/ui'
import type { BookColor, Media } from '../../db/types'
import { strokeColor, strokePath } from './drawing'
import { usePicture } from './files'

export const bookColor = (color: BookColor | undefined): string => `var(--book-${color ?? 'stone'})`

/** A book's color as a small spine. */
export function BookSpine({ color, className }: { color: BookColor | undefined; className?: string }) {
  return <span aria-hidden className={cx('inline-block h-4 w-1.5 shrink-0 rounded-full', className)} style={{ background: bookColor(color) }} />
}

/** A tag as a small chip. */
export function TagChip({ tag, onClick, children }: { tag: string; onClick?: () => void; children?: ReactNode }) {
  const body = (
    <>
      <span className="text-muted">#</span>
      {tag}
      {children}
    </>
  )
  const className = 'inline-flex items-center gap-0.5 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-ink-2'
  return onClick ? (
    <button type="button" onClick={onClick} className={cx(className, 'transition hover:brightness-95 active:scale-95')}>
      {body}
    </button>
  ) : (
    <span className={className}>{body}</span>
  )
}

/** A drawing, from its strokes, filling its box. */
export function DrawingSvg({ media, className }: { media: Media; className?: string }) {
  return (
    <svg viewBox={`0 0 ${media.width} ${media.height}`} className={cx('bg-[var(--paper)]', className)} role="img" aria-label="Desenho">
      {media.background === 'dots' && (
        <>
          <defs>
            <pattern id={`dots-${media.id}`} width="40" height="40" patternUnits="userSpaceOnUse">
              <circle cx="20" cy="20" r="2" fill="var(--dot)" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#dots-${media.id})`} />
        </>
      )}
      {(media.strokes ?? []).map((stroke, index) => (
        <path key={index} d={strokePath(stroke.points)} fill="none" stroke={strokeColor(stroke.color)} strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  )
}

/** A picture, or what stands in for it while it comes. */
export function Picture({ media, className, fit = 'cover' }: { media: Media; className?: string; fit?: 'cover' | 'contain' }) {
  const state = usePicture(media)
  if ('url' in state) return <img src={state.url} alt="" draggable={false} className={cx(fit === 'cover' ? 'object-cover' : 'object-contain', className)} />
  const [Icon, text] =
    state.waiting === 'download'
      ? [LoaderCircle, 'Baixando']
      : state.waiting === 'failed'
        ? [ImageOff, 'Não baixou']
        : [CloudOff, 'No outro aparelho']
  return (
    <span className={cx('flex flex-col items-center justify-center gap-1 bg-surface-2 text-center text-[11px] text-muted', className)}>
      <Icon size={18} className={state.waiting === 'download' ? 'animate-spin' : undefined} />
      {text}
    </span>
  )
}

/** A picture or a drawing in a box of a fixed size. */
export function MediaThumb({ media, className }: { media: Media; className?: string }) {
  return media.kind === 'drawing' ? <DrawingSvg media={media} className={cx('object-cover', className)} /> : <Picture media={media} className={className} />
}

/** A tool of a note's bottom bar: an icon over its name. */
export function Tool({ label, children, className, ...props }: { label: string; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} className={`flex min-w-12 flex-col items-center gap-0.5 rounded-xl px-2 py-1 transition hover:bg-surface-2 active:scale-90 ${className ?? 'text-ink-2'}`} {...props}>
      {children}
      <span className="text-[11px] font-medium">{label}</span>
    </button>
  )
}
