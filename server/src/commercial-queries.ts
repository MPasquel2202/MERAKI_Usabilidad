import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import { z } from 'zod'
import { addDays, commercialDate, commercialDayStart, dateSpan, daySchema } from './commercial-time.ts'
import { paymentMethod, type PaymentMethod } from './commercial-sales.ts'
import { HttpError } from './http.ts'

export type HistoryRow = {
  id: number
  invoiceId: number | null
  number: string | null
  date: string
  customer: string
  seller: string
  method: PaymentMethod
  totalCents: number
  status: 'completed' | 'cancelled'
}

const historyFields = `
  SELECT s.id, i.id AS invoiceId, i.number, s.created_at AS date,
    c.first_name || ' ' || c.last_name AS customer, u.name AS seller,
    s.payment_method AS method, s.total_cents AS totalCents, s.status
`
const historyTables = `
  FROM sales s JOIN customers c ON c.id = s.customer_id
  JOIN users u ON u.id = s.user_id LEFT JOIN invoices i ON i.sale_id = s.id
`

const dateFilter = daySchema.optional().or(z.literal('').transform(() => undefined))
export const historyFilters = z.object({
  q: z.string().trim().max(160).optional(),
  customer: z.string().trim().max(160).optional(),
  from: dateFilter,
  to: dateFilter,
  status: z.enum(['completed', 'cancelled']).optional().or(z.literal('').transform(() => undefined)),
  method: paymentMethod.optional().or(z.literal('').transform(() => undefined)),
  page: z.string().regex(/^\d{1,7}$/).transform(Number).pipe(z.number().min(1)).optional(),
})

const fullName = "(c.first_name || ' ' || c.last_name)"
const searchCustomer = `(instr(normalize(${fullName}), normalize(?)) > 0 OR instr(c.identification, ?) > 0)`

export function history(db: DatabaseSync, filters: z.infer<typeof historyFilters>) {
  const { q, customer, from, to, method, status, page = 1 } = filters
  if (from && to && from > to) {
    throw new HttpError(400, 'INVALID_RANGE', 'La fecha final debe ser igual o posterior a la inicial.')
  }
  const clauses: string[] = []
  const values: SQLInputValue[] = []
  if (q) {
    clauses.push(`(instr(i.number, ?) > 0 OR ${searchCustomer})`)
    values.push(q, q, q)
  }
  if (customer) {
    clauses.push(searchCustomer)
    values.push(customer, customer)
  }
  if (from) {
    clauses.push('s.created_at >= ?')
    values.push(commercialDayStart(from).toISOString())
  }
  if (to) {
    clauses.push('s.created_at < ?')
    values.push(commercialDayStart(addDays(to, 1)).toISOString())
  }
  if (method) {
    clauses.push('s.payment_method = ?')
    values.push(method)
  }
  if (status) {
    clauses.push('s.status = ?')
    values.push(status)
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
  const pageSize = 10
  const total = Number(db.prepare(`SELECT COUNT(*) AS total ${historyTables} ${where}`).get(...values)!.total)
  const items = db.prepare(`
    ${historyFields} ${historyTables} ${where}
    ORDER BY s.created_at DESC, s.id DESC LIMIT ? OFFSET ?
  `).all(...values, pageSize, (page - 1) * pageSize) as HistoryRow[]
  return { items, total, page, pageSize }
}

export function saleDetail(db: DatabaseSync, saleId: number) {
  const row = db.prepare(`${historyFields} ${historyTables} WHERE s.id = ?`).get(saleId) as HistoryRow | undefined
  if (!row) throw new HttpError(404, 'SALE_NOT_FOUND', 'No se encontró esta venta.')
  return row
}

type StockTotals = { availableProducts: number; lowStock: number; outOfStock: number }
function stockTotals(db: DatabaseSync) {
  return db.prepare(`
    SELECT COUNT(*) FILTER(WHERE stock > min_stock) AS availableProducts,
      COUNT(*) FILTER(WHERE stock > 0 AND stock <= min_stock) AS lowStock,
      COUNT(*) FILTER(WHERE stock = 0) AS outOfStock
    FROM products WHERE active = 1
  `).get() as StockTotals
}

function dateEdges(from: string, to: string) {
  return [commercialDayStart(from).toISOString(), commercialDayStart(addDays(to, 1)).toISOString()]
}

const completedPeriod = "s.status = 'completed' AND s.created_at >= ? AND s.created_at < ?"

export function dashboard(db: DatabaseSync, userId: number, isManager: boolean) {
  const date = commercialDate()
  const ownership = isManager ? '' : 'AND s.user_id = ?'
  const values: SQLInputValue[] = dateEdges(date, date)
  if (!isManager) values.push(userId)
  const metrics = db.prepare(`
    SELECT COALESCE(SUM(s.total_cents), 0) AS salesCents, COUNT(*) AS transactions
    FROM sales s WHERE ${completedPeriod} ${ownership}
  `).get(...values) as { salesCents: number; transactions: number }
  const alertsUnread = Number(db.prepare(`
    SELECT COUNT(*) AS total FROM alerts a
    LEFT JOIN alert_reads r ON r.alert_id = a.id AND r.user_id = ?
    WHERE a.resolved_at IS NULL AND r.alert_id IS NULL
  `).get(userId)!.total)
  const activity = db.prepare(`
    ${historyFields} ${historyTables}
    WHERE ${completedPeriod} ${ownership}
    ORDER BY s.created_at DESC, s.id DESC LIMIT 6
  `).all(...values) as HistoryRow[]
  return { date, ...metrics, ...stockTotals(db), alertsUnread, activity }
}

export const reportFilters = z.object({
  period: z.enum(['today', 'week', 'month', 'custom']).optional(),
  from: dateFilter,
  to: dateFilter,
  format: z.enum(['csv', 'pdf']).optional(),
})

export function report(db: DatabaseSync, filters: z.infer<typeof reportFilters>) {
  const today = commercialDate()
  let from = today
  let to = today
  const period = filters.period ?? (filters.from || filters.to ? 'custom' : 'today')
  if (period === 'custom') {
    if (!filters.from || !filters.to) throw new HttpError(400, 'MISSING_DATES', 'Elige la fecha inicial y final.')
    from = filters.from
    to = filters.to
    if (from > to || dateSpan(from, to) > 365) {
      throw new HttpError(400, 'INVALID_RANGE', 'Selecciona un rango ordenado de hasta 366 días.')
    }
  } else if (period === 'week') {
    const weekday = new Date(`${today}T00:00:00Z`).getUTCDay()
    from = addDays(today, -((weekday + 6) % 7))
  } else if (period === 'month') {
    from = `${today.slice(0, 7)}-01`
  }

  const edges = dateEdges(from, to)
  const metrics = db.prepare(`
    SELECT COALESCE(SUM(s.total_cents), 0) AS salesCents, COUNT(*) AS transactions
    FROM sales s WHERE ${completedPeriod}
  `).get(...edges) as { salesCents: number; transactions: number }
  const items = 'FROM sale_items d JOIN sales s ON s.id = d.sale_id'
  const categories = db.prepare(`
    SELECT d.category_name_snapshot AS label, SUM(d.quantity) AS units,
      SUM(d.line_subtotal_cents) AS totalCents
    ${items} WHERE ${completedPeriod}
    GROUP BY d.category_name_snapshot ORDER BY units DESC, label
  `).all(...edges) as { label: string; units: number; totalCents: number }[]
  const units = categories.reduce((sum, row) => sum + row.units, 0)
  const topProducts = db.prepare(`
    WITH product_totals AS (
      SELECT SUM(d.quantity) AS units, MAX(d.id) AS latest_item_id
      ${items} WHERE ${completedPeriod}
      GROUP BY d.product_id
    )
    SELECT d.product_name_snapshot AS label, p.units
    FROM product_totals p JOIN sale_items d ON d.id = p.latest_item_id
    ORDER BY p.units DESC, label LIMIT 6
  `).all(...edges) as { label: string; units: number }[]
  const dateFormat = from === to ? '%H:00' : '%Y-%m-%d'
  const series = db.prepare(`
    SELECT strftime(?, s.created_at, '-5 hours') AS label, SUM(s.total_cents) AS totalCents
    FROM sales s WHERE ${completedPeriod}
    GROUP BY label ORDER BY label
  `).all(dateFormat, ...edges) as { label: string; totalCents: number }[]

  return { from, to, ...metrics, units, ...stockTotals(db), series, categories, topProducts }
}

export type Report = ReturnType<typeof report>
