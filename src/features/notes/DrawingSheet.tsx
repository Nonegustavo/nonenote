import { Eraser, Grip, Redo2, Square, Trash2, Undo2, X } from 'lucide-react'
import { useRef, useState, type PointerEvent } from 'react'
import { Button, IconButton, cx } from '../../components/ui'
import type { Media, Stroke } from '../../db/types'
import { PAGE, PEN_COLORS, PEN_WIDTHS, addPoint, strokeColor, strokePath, touches } from './drawing'
import { FullScreen } from './FullScreen'

type Tool = 'pen' | 'eraser'

/**
 * Drawing with a finger or a pen, on a page of its own: colors, thickness, an eraser that takes whole
 * lines, undo and redo. Saved as lines (small, and it can be changed later), not as a picture.
 */
export function DrawingSheet({ drawing, onSave, onClose }: { drawing?: Media; onSave: (strokes: Stroke[], background: Media['background']) => void; onClose: () => void }) {
  const [strokes, setStrokes] = useState<Stroke[]>(drawing?.strokes ?? [])
  const [undone, setUndone] = useState<Stroke[][]>([])
  const [history, setHistory] = useState<Stroke[][]>([])
  const [tool, setTool] = useState<Tool>('pen')
  const [color, setColor] = useState<string>(PEN_COLORS[0])
  const [width, setWidth] = useState<number>(PEN_WIDTHS[1])
  const [background, setBackground] = useState<Media['background']>(drawing?.background ?? 'dots')
  const [live, setLive] = useState<Stroke>()
  const svg = useRef<SVGSVGElement>(null)
  const pointer = useRef<number>(undefined)
  const erasedThisMove = useRef(false)

  const commit = (next: Stroke[]) => {
    setHistory((h) => [...h, strokes])
    setUndone([])
    setStrokes(next)
  }

  const at = (event: PointerEvent): [number, number] => {
    const box = svg.current!.getBoundingClientRect()
    return [((event.clientX - box.left) / box.width) * PAGE.width, ((event.clientY - box.top) / box.height) * PAGE.height]
  }

  const erase = (x: number, y: number) => {
    const kept = strokes.filter((stroke) => !touches(stroke, x, y, 14))
    if (kept.length === strokes.length) return
    if (!erasedThisMove.current) setHistory((h) => [...h, strokes])
    erasedThisMove.current = true
    setUndone([])
    setStrokes(kept)
  }

  const down = (event: PointerEvent<SVGSVGElement>) => {
    if (pointer.current !== undefined) return
    pointer.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    const [x, y] = at(event)
    if (tool === 'eraser') {
      erasedThisMove.current = false
      erase(x, y)
    } else {
      // A pen presses lighter or harder; a finger draws at the chosen thickness.
      setLive({ color, width, points: addPoint([], x, y) })
    }
  }

  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (event.pointerId !== pointer.current) return
    const samples = 'getCoalescedEvents' in event.nativeEvent ? event.nativeEvent.getCoalescedEvents() : []
    const points = samples.length > 0 ? samples : [event.nativeEvent]
    if (tool === 'eraser') {
      for (const sample of points) erase(...at(sample as unknown as PointerEvent))
      return
    }
    setLive((current) => {
      if (!current) return current
      let next = current.points
      for (const sample of points) next = addPoint(next, ...at(sample as unknown as PointerEvent))
      return next === current.points ? current : { ...current, points: next }
    })
  }

  const up = (event: PointerEvent<SVGSVGElement>) => {
    if (event.pointerId !== pointer.current) return
    pointer.current = undefined
    if (live && live.points.length > 0) commit([...strokes, live])
    setLive(undefined)
  }

  const undo = () => {
    const previous = history.at(-1)
    if (!previous) return
    setHistory((h) => h.slice(0, -1))
    setUndone((u) => [...u, strokes])
    setStrokes(previous)
  }
  const redo = () => {
    const next = undone.at(-1)
    if (!next) return
    setUndone((u) => u.slice(0, -1))
    setHistory((h) => [...h, strokes])
    setStrokes(next)
  }

  return (
    <FullScreen label="Desenho" onClose={onClose}>
      <header className="flex items-center justify-between gap-2 px-2 pt-[max(env(safe-area-inset-top),0.5rem)] pb-1">
        <IconButton label="Fechar sem salvar" onClick={onClose}>
          <X size={22} />
        </IconButton>
        <div className="flex items-center gap-1">
          <IconButton label="Desfazer" onClick={undo} disabled={history.length === 0}>
            <Undo2 size={20} />
          </IconButton>
          <IconButton label="Refazer" onClick={redo} disabled={undone.length === 0}>
            <Redo2 size={20} />
          </IconButton>
          <IconButton label="Limpar tudo" onClick={() => strokes.length > 0 && commit([])} disabled={strokes.length === 0}>
            <Trash2 size={20} />
          </IconButton>
          <IconButton label={background === 'dots' ? 'Papel liso' : 'Papel pontilhado'} onClick={() => setBackground(background === 'dots' ? 'plain' : 'dots')}>
            {background === 'dots' ? <Square size={20} /> : <Grip size={20} />}
          </IconButton>
        </div>
        <Button variant="primary" size="sm" onClick={() => onSave(strokes, background)}>
          Salvar
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 items-center justify-center px-3">
        <svg
          ref={svg}
          viewBox={`0 0 ${PAGE.width} ${PAGE.height}`}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          className="max-h-full max-w-full touch-none rounded-lg border border-line bg-[var(--paper)] select-none"
          style={{ aspectRatio: `${PAGE.width} / ${PAGE.height}` }}
          role="img"
          aria-label="Folha de desenho"
        >
          {background === 'dots' && (
            <>
              <defs>
                <pattern id="drawing-dots" width="40" height="40" patternUnits="userSpaceOnUse">
                  <circle cx="20" cy="20" r="2" fill="var(--dot)" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#drawing-dots)" />
            </>
          )}
          {[...strokes, ...(live ? [live] : [])].map((stroke, index) => (
            <path key={index} d={strokePath(stroke.points)} fill="none" stroke={strokeColor(stroke.color)} strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </svg>
      </div>

      <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-3 pt-2 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Cor">
          {PEN_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={tool === 'pen' && color === c}
              aria-label={c === 'ink' ? 'Tinta' : `Cor ${c}`}
              onClick={() => {
                setColor(c)
                setTool('pen')
              }}
              className={cx('size-8 rounded-full border-2 transition active:scale-90', tool === 'pen' && color === c ? 'border-accent-ink scale-110' : 'border-transparent')}
            >
              <span className="block size-full rounded-full border border-line" style={{ background: strokeColor(c) }} />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Espessura">
          {PEN_WIDTHS.map((w) => (
            <button
              key={w}
              type="button"
              role="radio"
              aria-checked={width === w}
              aria-label={`Espessura ${w}`}
              onClick={() => {
                setWidth(w)
                setTool('pen')
              }}
              className={cx('flex size-9 items-center justify-center rounded-xl transition', width === w && tool === 'pen' ? 'bg-surface-2' : '')}
            >
              <span className="rounded-full bg-ink" style={{ width: Math.max(4, w / 1.5), height: Math.max(4, w / 1.5) }} />
            </button>
          ))}
          <IconButton label="Borracha" onClick={() => setTool('eraser')} className={cx(tool === 'eraser' && 'bg-surface-2 text-accent-ink')} aria-pressed={tool === 'eraser'}>
            <Eraser size={20} />
          </IconButton>
        </div>
      </footer>
    </FullScreen>
  )
}
