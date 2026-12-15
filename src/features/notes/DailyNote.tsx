import { useEffect, useRef } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { dayKey } from '../../lib/dates'
import { isDayKey } from './daily'
import { openDaily } from './store'

/**
 * #/dia/AAAA-MM-DD (and #/dia/hoje): the note of that day, made on the first visit. NoneTask opens it
 * from a day's page (nonenote://app/dia/AAAA-MM-DD in the Android app); see docs/nonetask-nota-do-dia.md.
 */
export default function DailyNote() {
  const { day = '' } = useParams()
  const navigate = useNavigate()
  const key = day === 'hoje' ? dayKey() : day
  const opened = useRef('')
  useEffect(() => {
    if (!isDayKey(key) || opened.current === key) return
    opened.current = key
    void openDaily(key).then((note) => navigate(`/nota/${note.id}`, { replace: true }))
  }, [key, navigate])
  if (!isDayKey(key)) return <Navigate to="/" replace />
  return null
}
