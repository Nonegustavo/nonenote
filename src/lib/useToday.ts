import { useSyncExternalStore } from 'react'
import { dayKey, type DayKey } from './dates'

let today = dayKey()
const listeners = new Set<() => void>()

/** Moves "today" on when the day turns (checked each minute and whenever the app comes back). */
function check() {
  const now = dayKey()
  if (now === today) return
  today = now
  for (const listener of listeners) listener()
}

let started = false
function subscribe(listener: () => void) {
  if (!started && typeof window !== 'undefined') {
    started = true
    setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
  }
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Today's day key, which changes at midnight while the app is open. */
export const useToday = (): DayKey => useSyncExternalStore(subscribe, () => today)
