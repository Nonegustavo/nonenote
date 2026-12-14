import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * A layer over the whole screen (a picture, a drawing). It closes on Escape, which is also how the
 * Android back button closes it (window.nonenoteBack, in Layout).
 */
export function FullScreen({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const close = useEffectEvent(() => onClose())
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    root.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      // A sheet open on top closes first.
      if (event.key !== 'Escape' || document.querySelectorAll('[role="dialog"]').length > 1) return
      close()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [])
  return createPortal(
    <div ref={root} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} data-tone="notes" className="fixed inset-0 z-50 flex animate-fade flex-col bg-plane outline-none">
      {children}
    </div>,
    document.body,
  )
}
