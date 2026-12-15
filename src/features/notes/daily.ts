import { format } from 'date-fns'
import { formatDay, type DayKey } from '../../lib/dates'

/**
 * A day's note has a fixed id, so every device (and NoneTask, from a day's page) finds the same note
 * for that day without asking anyone: `dia-AAAA-MM-DD`. See docs/nonetask-nota-do-dia.md.
 */
export const dailyId = (day: DayKey): string => `dia-${day}`

export const isDayKey = (text: string): text is DayKey => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00`))

/** The title of a day's note: "Terça, 15 de dezembro de 2026". */
export function dailyTitle(day: DayKey): string {
  const text = formatDay(day, "EEEE, d 'de' MMMM 'de' yyyy").replace('-feira', '')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * A template's text with its blanks filled in for that moment: {{data}} (15/12/2026), {{hora}} (14:30),
 * {{dia}} (terça-feira) and {{titulo}} (the new note's title, when there is one).
 */
export function fillTemplate(text: string, now: Date, title = ''): string {
  return text.replace(/\{\{\s*(data|hora|dia|t[ií]tulo)\s*\}\}/gi, (_whole, name: string) => {
    switch (name.toLowerCase()) {
      case 'data':
        return format(now, 'dd/MM/yyyy')
      case 'hora':
        return format(now, 'HH:mm')
      case 'dia':
        return formatDay(format(now, 'yyyy-MM-dd'), 'EEEE')
      default:
        return title
    }
  })
}
