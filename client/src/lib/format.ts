export const timeZone = 'America/Guayaquil'
const currency = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
const combined = new Intl.DateTimeFormat('es-EC', { dateStyle: 'short', timeStyle: 'short', timeZone })
const calendar = new Intl.DateTimeFormat('es-EC', { dateStyle: 'long', timeZone })
const clock = new Intl.DateTimeFormat('es-EC', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone })

export const money = (cents: number) => currency.format(cents / 100)
export const dateTime = (value: string | Date) => combined.format(new Date(value))
export const dateLabel = (value: string | Date) => calendar.format(new Date(typeof value === 'string' && value.length === 10 ? `${value}T12:00:00-05:00` : value))
export const timeLabel = (value: string | Date) => clock.format(new Date(value))
export const methodLabel: Record<string, string> = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia' }

export function commercialDay() {
  const pieces = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).formatToParts(new Date())
  const part = (type: string) => pieces.find((item) => item.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}
