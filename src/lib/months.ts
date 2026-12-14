import type { DayKey } from './dates'

/** 'AAAA-MM'. */
export type MonthKey = string

const pad = (n: number) => String(n).padStart(2, '0')

export const monthOf = (day: DayKey): MonthKey => day.slice(0, 7)

export function shiftMonth(month: MonthKey, by: number): MonthKey {
  const [y, m] = month.split('-').map(Number)
  const index = y * 12 + (m - 1) + by
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`
}

export const daysInMonth = (month: MonthKey): number => {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

/** The day `day` of a month, or its last day when the month is shorter (31 → 28 in February). */
export const dayOfMonth = (month: MonthKey, day: number): DayKey =>
  `${month}-${pad(Math.min(Math.max(1, day), daysInMonth(month)))}`

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "2026-12" -> "dezembro de 2026". */
export function monthLabel(month: MonthKey): string {
  const [y, m] = month.split('-').map(Number)
  return `${MONTHS[m - 1]} de ${y}`
}
