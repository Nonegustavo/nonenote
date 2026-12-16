import { LoaderCircle, Mic, Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Media } from '../../db/types'
import { usePicture } from './files'

/** 1:05 from milliseconds. */
export const clock = (ms: number): string => {
  const seconds = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** A recording of a note: play and pause, how far it went, and what was said (written while recording). */
export function AudioPlayer({ media }: { media: Media }) {
  const file = usePicture(media)
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(0)
  const url = 'url' in file ? file.url : undefined
  useEffect(() => () => audio.current?.pause(), [])
  const total = media.duration ?? 0
  const toggle = () => {
    const element = audio.current
    if (!element) return
    if (element.paused) void element.play()
    else element.pause()
  }
  return (
    <div data-media="" className="my-0 rounded-lg border border-line bg-surface px-2" style={{ minHeight: 'calc(var(--g) * 2)' }}>
      <div className="flex h-(--g) items-center gap-2 pt-1">
        <button
          type="button"
          onClick={toggle}
          disabled={!url}
          aria-label={playing ? 'Pausar' : 'Ouvir'}
          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent disabled:opacity-50"
        >
          {!url ? <LoaderCircle size={14} className="animate-spin" /> : playing ? <Pause size={14} /> : <Play size={14} className="ml-0.5" />}
        </button>
        <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-surface-2">
          <div className="absolute inset-y-0 left-0 bg-accent" style={{ width: total ? `${Math.min(100, (at / total) * 100)}%` : '0%' }} />
        </div>
        <span className="shrink-0 text-xs text-muted tabular-nums">
          {playing || at ? `${clock(at)} / ` : ''}
          {clock(total)}
        </span>
        <Mic size={14} className="shrink-0 text-muted" aria-hidden />
      </div>
      {media.transcript ? (
        <p className="pb-1 text-sm leading-(--g) text-ink-2">{media.transcript}</p>
      ) : (
        <p className="h-(--g) text-xs leading-(--g) text-muted">{'waiting' in file && file.waiting === 'elsewhere' ? 'Gravação no outro aparelho' : 'Sem transcrição'}</p>
      )}
      {url && (
        <audio
          ref={audio}
          src={url}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false)
            setAt(0)
          }}
          onTimeUpdate={(event) => setAt(event.currentTarget.currentTime * 1000)}
        />
      )}
    </div>
  )
}
