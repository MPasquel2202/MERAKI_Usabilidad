import { z } from 'zod'

const dayMilliseconds = 86_400_000

export const commercialTimeZone = 'America/Guayaquil'

const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: commercialTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function commercialDate(date = new Date()) {
  return dateFormatter.format(date)
}

export function commercialDayStart(date: string) {
  // Mainland Ecuador has used UTC−05:00 throughout the supported date range.
  return new Date(`${date}T00:00:00-05:00`)
}

export function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * dayMilliseconds).toISOString().slice(0, 10)
}

export function dateSpan(from: string, to: string) {
  return Math.round((commercialDayStart(to).getTime() - commercialDayStart(from).getTime()) / dayMilliseconds)
}

export const daySchema = z.string().regex(/^20\d{2}-\d{2}-\d{2}$/, 'Ingresa una fecha válida.')
  .refine(day => {
    const date = commercialDayStart(day)
    return Number.isFinite(date.getTime()) && commercialDate(date) === day
  }, 'Ingresa una fecha válida.')
