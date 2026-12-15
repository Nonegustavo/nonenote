import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { isAndroidApp } from '../../lib/platform'

/** A finished recording: the sound and what was said (empty when it couldn't be written down). */
export interface Recording {
  blob: Blob
  mime: string
  duration: number
  transcript: string
}

/** A recording under way. */
export interface RecordingSession {
  stop(): Promise<Recording>
  cancel(): Promise<void>
}

/** The native side lives in android/app/src/main/java/.../RecorderPlugin.kt (from the APK with it). */
interface RecorderPlugin {
  start(options: { transcribe?: boolean; language?: string }): Promise<void>
  stop(): Promise<{ path: string; mime: string; duration: number; transcript: string }>
  cancel(): Promise<void>
  discard(options: { path: string }): Promise<void>
  addListener(event: 'transcript', listener: (data: { text: string }) => void): Promise<PluginListenerHandle>
}

const Recorder = registerPlugin<RecorderPlugin>('Recorder')

/** The type without its parameters (`audio/webm;codecs=opus` → `audio/webm`), as Storage checks it. */
export const plainMime = (mime: string): string => mime.split(';')[0].trim().toLowerCase()

const language = (): string => (typeof navigator !== 'undefined' && navigator.language) || 'pt-BR'

/** Whether this device can record: the Android app needs the APK with the recorder; a browser needs a microphone. */
export function canRecord(): boolean {
  if (isAndroidApp()) return Capacitor.isPluginAvailable('Recorder')
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'
}

/** Starts recording; `onText` gets what was said so far, as it's written down. */
export function startRecording(onText: (text: string) => void): Promise<RecordingSession> {
  return isAndroidApp() ? startNative(onText) : startWeb(onText)
}

async function startNative(onText: (text: string) => void): Promise<RecordingSession> {
  const listener = await Recorder.addListener('transcript', ({ text }) => onText(text))
  try {
    await Recorder.start({ transcribe: true, language: language() })
  } catch (error) {
    await listener.remove()
    throw error
  }
  return {
    async stop() {
      try {
        const done = await Recorder.stop()
        const blob = await (await fetch(Capacitor.convertFileSrc(done.path))).blob()
        void Recorder.discard({ path: done.path }).catch(() => undefined)
        return { blob, mime: plainMime(done.mime), duration: done.duration, transcript: done.transcript.trim() }
      } finally {
        await listener.remove()
      }
    },
    async cancel() {
      await listener.remove()
      await Recorder.cancel()
    },
  }
}

interface SpeechResult {
  isFinal: boolean
  0: { transcript: string }
}
interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { resultIndex: number; results: ArrayLike<SpeechResult> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

function speechRecognition(): SpeechRecognitionLike | undefined {
  const scope = globalThis as unknown as Record<string, (new () => SpeechRecognitionLike) | undefined>
  const Speech = scope.SpeechRecognition ?? scope.webkitSpeechRecognition
  try {
    return Speech ? new Speech() : undefined
  } catch {
    return undefined
  }
}

const preferredType = (): string | undefined =>
  ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'].find((type) => MediaRecorder.isTypeSupported?.(type))

/** In a browser: MediaRecorder for the sound and, where the browser has it, its speech recognition for the text. */
async function startWeb(onText: (text: string) => void): Promise<RecordingSession> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const type = preferredType()
  const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
  const chunks: Blob[] = []
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data)
  }
  const startedAt = Date.now()
  recorder.start(1000)

  const finals: string[] = []
  let listening = true
  const speech = speechRecognition()
  const speechEnded = new Promise<void>((resolve) => {
    if (!speech) return resolve()
    speech.lang = language()
    speech.continuous = true
    speech.interimResults = true
    speech.onresult = (event) => {
      let partial = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        const text = result[0].transcript.trim()
        if (!text) continue
        if (result.isFinal) finals.push(text)
        else partial += (partial ? ' ' : '') + text
      }
      onText([...finals, partial].filter(Boolean).join(' '))
    }
    speech.onerror = () => undefined
    // The browser stops listening after a silence; it starts again until the recording ends.
    speech.onend = () => {
      if (!listening) return resolve()
      try {
        speech.start()
      } catch {
        resolve()
      }
    }
    try {
      speech.start()
    } catch {
      resolve()
    }
  })

  const release = () => stream.getTracks().forEach((track) => track.stop())
  return {
    async stop() {
      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve()
      })
      recorder.stop()
      listening = false
      speech?.stop()
      await stopped
      release()
      await Promise.race([speechEnded, new Promise((resolve) => setTimeout(resolve, 2000))])
      const mime = plainMime(recorder.mimeType || type || 'audio/webm')
      return { blob: new Blob(chunks, { type: mime }), mime, duration: Date.now() - startedAt, transcript: finals.join(' ').trim() }
    },
    async cancel() {
      listening = false
      speech?.abort()
      if (recorder.state !== 'inactive') recorder.stop()
      release()
    },
  }
}
