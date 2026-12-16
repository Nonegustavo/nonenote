import { Mic, Square, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useToast } from '../../components/Toast'
import { Button } from '../../components/ui'
import { clock } from './AudioPlayer'
import { Tool } from './parts'
import { canRecord, startRecording, type RecordingSession } from './recorder'
import { addFile } from './store'

type State = { kind: 'idle' } | { kind: 'starting' } | { kind: 'recording'; session: RecordingSession; startedAt: number } | { kind: 'saving' }

const failure = (error: unknown): string =>
  error instanceof Error && /denied|permiss|NotAllowed/i.test(`${error.name} ${error.message} ${(error as { code?: string }).code ?? ''}`)
    ? 'Sem permissão para o microfone.'
    : 'Não deu para gravar.'

/**
 * The Áudio tool: records, shows what's being said, and on Parar keeps the recording with its text on
 * the note (`onRecorded` puts it in the text). Hidden where this device can't record.
 */
export function RecordTool({ noteId, onRecorded }: { noteId: string; onRecorded: (mediaId: string) => void }) {
  const toast = useToast()
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [text, setText] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const session = useRef<RecordingSession | undefined>(undefined)

  useEffect(() => {
    if (state.kind !== 'recording') return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [state.kind])

  // Leaving the note mid-recording drops it, and frees the microphone.
  useEffect(() => () => void session.current?.cancel().catch(() => undefined), [])

  if (!canRecord()) return null

  const start = async () => {
    setState({ kind: 'starting' })
    setText('')
    try {
      const started = await startRecording(setText)
      session.current = started
      const at = Date.now()
      setNow(at)
      setState({ kind: 'recording', session: started, startedAt: at })
    } catch (error) {
      setState({ kind: 'idle' })
      toast({ message: failure(error) })
    }
  }

  const stop = async () => {
    if (state.kind !== 'recording') return
    setState({ kind: 'saving' })
    session.current = undefined
    try {
      const recording = await state.session.stop()
      const media = await addFile(noteId, { blob: recording.blob, width: 0, height: 0, mime: recording.mime }, 'audio', {
        duration: recording.duration,
        transcript: recording.transcript,
      })
      onRecorded(media.id)
    } catch {
      toast({ message: 'Não deu para guardar a gravação.' })
    } finally {
      setState({ kind: 'idle' })
    }
  }

  const cancel = async () => {
    if (state.kind !== 'recording') return
    session.current = undefined
    setState({ kind: 'idle' })
    await state.session.cancel().catch(() => undefined)
  }

  return (
    <>
      <Tool label="Áudio" disabled={state.kind !== 'idle'} onClick={() => void start()}>
        <Mic size={22} />
      </Tool>
      {state.kind !== 'idle' && (
        <div role="dialog" aria-label="Gravando áudio" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-lg">
          <div className="mx-auto max-w-3xl space-y-3 px-4 py-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <span className={`size-2.5 rounded-full ${state.kind === 'recording' ? 'animate-pulse bg-critical' : 'bg-muted'}`} />
              {state.kind === 'recording' ? `Gravando ${clock(now - state.startedAt)}` : state.kind === 'starting' ? 'Abrindo o microfone…' : 'Guardando…'}
            </div>
            <p className="max-h-32 min-h-10 overflow-y-auto text-sm text-ink-2" aria-live="polite">
              {text || <span className="text-muted">O que você disser aparece aqui.</span>}
            </p>
            <div className="flex gap-2">
              <Button className="flex-1" disabled={state.kind !== 'recording'} onClick={() => void cancel()}>
                <X size={18} /> Cancelar
              </Button>
              <Button variant="primary" className="flex-1" disabled={state.kind !== 'recording'} onClick={() => void stop()}>
                <Square size={16} /> Parar
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
