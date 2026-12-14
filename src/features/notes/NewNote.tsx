import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { createNote } from './store'

/** #/nova (the app icon's shortcut): a new note, open to write. */
export default function NewNote() {
  const navigate = useNavigate()
  const started = useRef(false)
  useEffect(() => {
    // Once, even when React runs the effect twice in development.
    if (started.current) return
    started.current = true
    void createNote().then((note) => navigate(`/nota/${note.id}`, { replace: true }))
  }, [navigate])
  return null
}
