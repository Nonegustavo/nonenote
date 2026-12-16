import { useSyncExternalStore } from 'react'

/** The computer's layout (Tailwind's `lg`): the menu on the left and, for the notes, the list beside the note. */
const WIDE = '(min-width: 64rem)'

const query = () => (typeof window === 'undefined' || !window.matchMedia ? undefined : window.matchMedia(WIDE))

function subscribe(listener: () => void): () => void {
  const list = query()
  list?.addEventListener('change', listener)
  return () => list?.removeEventListener('change', listener)
}

/** Whether the window is wide enough for the computer's layout; follows a resize. */
export function useWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => query()?.matches ?? false,
    () => false,
  )
}
