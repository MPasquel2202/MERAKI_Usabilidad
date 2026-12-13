import { z } from 'zod'
import {
  calculateTotals, customerName, maxLines, maxReceivedCents, maxUnitsPerLine, taxRateBps,
  type Customer, type Invoice, type InvoiceLine, type Method, type Product, type Totals,
} from '../../features/sales/model.js'
import type { HistoryRow, User } from '../../types.js'
import { timeZone } from '../format.js'
import { refreshCatalogAlert, type CatalogState } from './catalog.js'
import { offlineInvoicePdf, offlineReportFile } from './pdf.js'
import { OfflineError, type OfflineRequest } from './protocol.js'

type LocalLine = InvoiceLine & { productId: number; category: string }
type LocalInvoice = Invoice & { issuer: { name: string; city: string }; taxRateBps: number }

type LocalSale = {
  invoice: LocalInvoice
  lines: LocalLine[]
  userId: number
  seller: string
  key: string
  fingerprint: string
}

export type CommercialState = {
  customers: Customer[]
  sales: LocalSale[]
}

type State = CommercialState & CatalogState

const identifier = z.string().trim().regex(/^\d{10}$/, 'Ingresa los 10 dígitos de la cédula.')
const keySchema = z.string().regex(/^[A-Za-z0-9_-]{8,100}$/, 'La clave de confirmación no es válida.')
const methodSchema = z.enum(['cash', 'card', 'transfer'])
const idSchema = z.number().int().positive()
const normalizeSpaces = (value: string) => value.replace(/\s+/gu, ' ')
const normalizeName = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-EC')
const customerSchema = z.object({
  identification: identifier,
  firstName: z.string().trim().min(1).max(80).transform(normalizeSpaces),
  lastName: z.string().trim().min(1).max(80).transform(normalizeSpaces),
  phone: z.string().trim().regex(/^(?:(?=(?:\D*\d){7,15}\D*$)\+?[0-9 ()-]{7,24})?$/, 'Ingresa un teléfono válido.').default(''),
  email: z.string().trim().max(160).pipe(z.union([z.email(), z.literal('')])).default('').transform(value => value.toLowerCase()),
  address: z.string().trim().max(200).default('').transform(normalizeSpaces),
})
const saleSchema = z.object({
  idempotencyKey: keySchema,
  customerId: idSchema,
  lines: z.array(z.object({
    productId: idSchema,
    quantity: z.number().int().min(1).max(maxUnitsPerLine),
    expectedPriceCents: z.number().int().min(1).max(9_999_999),
  })).min(1).max(maxLines).refine(lines => new Set(lines.map(line => line.productId)).size === lines.length,
    'Cada producto debe aparecer una sola vez en el carrito.'),
  expectedTaxRateBps: z.number().int().min(0).max(10_000),
  method: methodSchema,
  receivedCents: z.number().int().nonnegative().max(maxReceivedCents).nullish(),
  paymentConfirmed: z.literal(true),
})

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new OfflineError(400, 'DATOS_INVALIDOS', issue?.message ?? 'Revisa los datos ingresados.')
  }
  return result.data
}

const issuer = { name: 'MERAKI Comercial', city: 'Quito, Ecuador' }

function createLocalSale(
  input: { id: number; user: User; customer: Customer; method: Method; date: string; receivedCents: number | null; key: string; fingerprint: string },
  items: { product: Product; quantity: number }[],
  totals: Totals,
): LocalSale {
  const lines = items.map(({ product, quantity }) => ({
    productId: product.id, category: product.category, code: product.code, name: product.name,
    unitPriceCents: product.priceCents, quantity, lineSubtotalCents: quantity * product.priceCents,
  }))
  const { id, user, customer, method, date, receivedCents, key, fingerprint } = input
  return {
    userId: user.id, seller: user.name, key, fingerprint, lines,
    invoice: {
      id, saleId: id, number: `001-001-${String(id).padStart(9, '0')}`,
      date, issuer, customer: { ...customer }, method, ...totals,
      receivedCents, changeCents: receivedCents === null ? null : receivedCents - totals.totalCents,
      taxRateBps, status: 'SIMULADO',
      lines: lines.map(({ code, name, quantity, unitPriceCents, lineSubtotalCents }) =>
        ({ code, name, quantity, unitPriceCents, lineSubtotalCents })),
    },
  }
}

export function seedCommercialState(products: Product[], users: User[]): CommercialState {
  const customers: Customer[] = [
    ['0000000101', 'Elena', 'Andrade'],
    ['0000000102', 'Mateo', 'Lara'],
    ['0000000103', 'Inés', 'Vega'],
    ['0000000104', 'Nicolás', 'Ríos'],
  ].map(([identification, firstName, lastName], index) => ({
    id: index + 1, identification, firstName, lastName, phone: '', email: '', address: '',
  }))
  const now = new Date()
  const todayStart = Date.parse(`${commercialDate(now)}T00:00:00-05:00`)
  const sales: LocalSale[] = users.flatMap((user, index) => {
    const product = products[index]
    if (!product) return []
    const id = index + 1
    const items = [{ product, quantity: 1 + index }]
    const date = new Date(Math.max(todayStart, now.getTime() - (users.length - index) * 900_000)).toISOString()
    return [createLocalSale({
      id, user, customer: customers[index % customers.length], method: 'card', date,
      receivedCents: null, key: `demo-sale-${id}`, fingerprint: `demo-${id}`,
    }, items, calculateTotals(items))]
  })
  return { customers, sales }
}

function confirmation(sale: LocalSale) {
  const { saleId, id: invoiceId, number, subtotalCents, taxCents, totalCents, changeCents } = sale.invoice
  return { saleId, invoiceId, number, subtotalCents, taxCents, totalCents, changeCents }
}

function confirmSale(state: State, user: User, body: unknown) {
  const data = parse(saleSchema, body)
  const { customerId, expectedTaxRateBps, idempotencyKey: key, method } = data
  const receivedCents = data.receivedCents ?? null
  const requestedLines = [...data.lines].sort((a, b) => a.productId - b.productId)
  const fingerprint = JSON.stringify({ customerId, expectedTaxRateBps, method, receivedCents, lines: requestedLines })
  const existing = state.sales.find(sale => sale.userId === user.id && sale.key === key)
  if (existing) {
    if (existing.fingerprint !== fingerprint) throw new OfflineError(409, 'IDEMPOTENCY_CONFLICT', 'Esta confirmación ya se procesó con datos distintos.')
    return confirmation(existing)
  }

  if (expectedTaxRateBps !== taxRateBps) throw new OfflineError(409, 'TAX_CHANGED', 'Revisa la tasa de IVA antes de confirmar.')
  const customer = state.customers.find(item => item.id === customerId)
  if (!customer) throw new OfflineError(400, 'CUSTOMER_NOT_FOUND', 'Selecciona un cliente registrado.')
  const items = requestedLines.map(({ productId, quantity, expectedPriceCents }) => {
    const product = state.products.find(item => item.id === productId)
    if (!product || product.stock < quantity) {
      throw new OfflineError(409, 'INSUFFICIENT_STOCK',
        product ? `Solo hay ${product.stock} unidades de ${product.name}. Revisa el carrito.` : 'Un producto ya no está disponible.')
    }
    if (product.priceCents !== expectedPriceCents) {
      throw new OfflineError(409, 'PRICE_CHANGED', `El precio de ${product.name} cambió. Revisa el total antes de confirmar.`)
    }
    return { product, quantity }
  })
  const totals = calculateTotals(items)
  if (method === 'cash' && (receivedCents === null || receivedCents < totals.totalCents)) {
    throw new OfflineError(400, 'INVALID_CASH', 'El efectivo recibido debe cubrir el total.')
  }
  if (method !== 'cash' && receivedCents !== null) {
    throw new OfflineError(400, 'INVALID_PAYMENT', 'El valor recibido solo se usa para pagos en efectivo.')
  }

  const sale = createLocalSale({
    id: (state.sales.at(-1)?.invoice.id ?? 0) + 1, user, customer, method, receivedCents,
    date: new Date().toISOString(), key, fingerprint,
  }, items, totals)
  for (const { product, quantity } of items) {
    product.stock -= quantity
    refreshCatalogAlert(state, product)
  }
  state.sales.push(sale)
  return confirmation(sale)
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
})
const hourFormatter = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' })
function commercialDate(value: string | Date = new Date()) {
  const parts = dateFormatter.formatToParts(new Date(value))
  const part = (name: string) => parts.find(piece => piece.type === name)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}
const dayValue = (date: string) => Date.parse(`${date}T00:00:00Z`)
const addDays = (date: string, days: number) => new Date(dayValue(date) + days * 86_400_000).toISOString().slice(0, 10)
const pageSchema = z.string().regex(/^\d{1,7}$/).transform(Number).pipe(z.number().min(1))
const periodSchema = z.enum(['today', 'week', 'month', 'custom'])
const daySchema = z.string().regex(/^20\d{2}-\d{2}-\d{2}$/).refine(day =>
  Number.isFinite(dayValue(day)) && new Date(dayValue(day)).toISOString().slice(0, 10) === day, 'Ingresa una fecha válida.')

function dateFilter(query: URLSearchParams, key: string) {
  const date = query.get(key)
  return date ? parse(daySchema, date) : undefined
}

function stockTotals(state: State) {
  return {
    availableProducts: state.products.filter(product => product.status === 'available').length,
    lowStock: state.products.filter(product => product.status === 'low').length,
    outOfStock: state.products.filter(product => product.status === 'out').length,
  }
}

function row(sale: LocalSale): HistoryRow {
  const { id, number, date, customer, method, totalCents } = sale.invoice
  return { id, invoiceId: id, number, date, customer: customerName(customer), seller: sale.seller, method, totalCents, status: 'completed' }
}

function latestFirst(a: LocalSale, b: LocalSale) {
  return b.invoice.date.localeCompare(a.invoice.date) || b.invoice.id - a.invoice.id
}

function salesMetrics(sales: LocalSale[]) {
  return { salesCents: sales.reduce((sum, sale) => sum + sale.invoice.totalCents, 0), transactions: sales.length }
}

function dashboard(state: State, user: User) {
  const date = commercialDate()
  const sales = state.sales.filter(sale =>
    commercialDate(sale.invoice.date) === date && (user.role === 'manager' || sale.userId === user.id))
  return {
    date, ...salesMetrics(sales), ...stockTotals(state),
    alertsUnread: state.alerts.filter(alert => !alert.readBy.includes(user.id)).length,
    activity: sales.sort(latestFirst).slice(0, 6).map(row),
  }
}

function history(state: State, query: URLSearchParams) {
  const from = dateFilter(query, 'from')
  const to = dateFilter(query, 'to')
  if (from && to && from > to) throw new OfflineError(400, 'INVALID_RANGE', 'La fecha final debe ser igual o posterior a la inicial.')
  const name = parse(z.string().trim().max(160), query.get('customer') ?? '')
  const q = parse(z.string().trim().max(160), query.get('q') ?? '')
  const method = parse(methodSchema.or(z.literal('')), query.get('method') ?? '')
  const status = parse(z.enum(['completed', 'cancelled', '']), query.get('status') ?? '')
  const page = parse(pageSchema, query.get('page') ?? '1')
  const pageSize = 10
  function matchesCustomer(customer: Customer, search: string) {
    return normalizeName(customerName(customer)).includes(normalizeName(search)) || customer.identification.includes(search)
  }
  const sales = state.sales.filter(({ invoice }) => {
    const date = commercialDate(invoice.date)
    return (!from || date >= from) && (!to || date <= to)
      && (!method || invoice.method === method) && (!status || status === 'completed')
      && (!name || matchesCustomer(invoice.customer, name))
      && (!q || invoice.number.includes(q) || matchesCustomer(invoice.customer, q))
  }).sort(latestFirst)
  return { items: sales.slice((page - 1) * pageSize, page * pageSize).map(row), total: sales.length, page, pageSize }
}

function report(state: State, query: URLSearchParams) {
  const today = commercialDate()
  let from = today
  let to = today
  const start = dateFilter(query, 'from')
  const end = dateFilter(query, 'to')
  const period = parse(periodSchema, query.get('period') ?? (start || end ? 'custom' : 'today'))
  if (period === 'custom') {
    if (!start || !end) throw new OfflineError(400, 'MISSING_DATES', 'Elige la fecha inicial y final.')
    if (start > end || dayValue(end) - dayValue(start) > 365 * 86_400_000) {
      throw new OfflineError(400, 'INVALID_RANGE', 'Selecciona un rango ordenado de hasta 366 días.')
    }
    from = start
    to = end
  } else if (period === 'week') {
    from = addDays(today, -((new Date(dayValue(today)).getUTCDay() + 6) % 7))
  } else if (period === 'month') {
    from = `${today.slice(0, 7)}-01`
  }

  const sales = state.sales.filter(({ invoice }) => {
    const date = commercialDate(invoice.date)
    return date >= from && date <= to
  })
  const series = new Map<string, number>()
  const categories = new Map<string, { label: string; units: number; totalCents: number }>()
  const products = new Map<number, { label: string; units: number }>()
  let units = 0
  for (const { invoice, lines } of sales) {
    const point = from === to ? `${hourFormatter.format(new Date(invoice.date))}:00` : commercialDate(invoice.date)
    series.set(point, (series.get(point) ?? 0) + invoice.totalCents)
    for (const line of lines) {
      const category = categories.get(line.category) ?? { label: line.category, units: 0, totalCents: 0 }
      category.units += line.quantity
      category.totalCents += line.lineSubtotalCents
      categories.set(line.category, category)
      products.set(line.productId, { label: line.name, units: (products.get(line.productId)?.units ?? 0) + line.quantity })
      units += line.quantity
    }
  }
  const mostUnits = (a: { label: string; units: number }, b: { label: string; units: number }) =>
    b.units - a.units || a.label.localeCompare(b.label, 'es-EC')
  return {
    from, to, ...salesMetrics(sales), units, ...stockTotals(state),
    series: Array.from(series, ([label, totalCents]) => ({ label, totalCents })).sort((a, b) => a.label.localeCompare(b.label)),
    categories: Array.from(categories.values()).sort(mostUnits),
    topProducts: Array.from(products.values()).sort(mostUnits).slice(0, 6),
  }
}

function findSale(state: State, id: string) {
  return state.sales.find(sale => sale.invoice.id === Number(id))
}

function managerOnly(user: User) {
  if (user.role !== 'manager') throw new OfflineError(403, 'PERMISO_INSUFICIENTE', 'Esta acción requiere el rol de gerente.')
}

export function commercialRoute(state: State, { path, method, user, body, query }: OfflineRequest) {
  if (path === '/api/customers') {
    if (method === 'GET') {
      const name = query.get('name')
      if (name !== null && !query.has('identification')) {
        const search = normalizeName(parse(z.string().trim().min(2).max(80).transform(normalizeSpaces), name))
        const customers = state.customers.filter(customer => normalizeName(customerName(customer)).includes(search)
          || normalizeName(`${customer.lastName} ${customer.firstName}`).includes(search))
          .sort((a, b) => a.lastName.localeCompare(b.lastName, 'es-EC') || a.firstName.localeCompare(b.firstName, 'es-EC') || a.id - b.id)
          .slice(0, 16)
          .map(({ id, identification, firstName, lastName, phone }) => ({ id, identification, firstName, lastName, phone }))
        return Response.json({ customers })
      }
      const id = parse(identifier, query.get('identification'))
      return Response.json({ customer: state.customers.find(customer => customer.identification === id) ?? null })
    }
    if (method === 'POST') {
      const data = parse(customerSchema, body)
      if (state.customers.some(customer => customer.identification === data.identification)) {
        throw new OfflineError(409, 'CUSTOMER_EXISTS', 'Esta cédula ya está registrada. Búscala para seleccionar al cliente.')
      }
      const customer = { id: (state.customers.at(-1)?.id ?? 0) + 1, ...data }
      state.customers.push(customer)
      return Response.json({ customer }, { status: 201 })
    }
  }
  if (path === '/api/sales/confirm' && method === 'POST') return Response.json(confirmSale(state, user, body))
  if (method !== 'GET') return
  if (path === '/api/dashboard') return Response.json(dashboard(state, user))

  const recovery = /^\/api\/sales\/confirmation\/([\w-]+)$/.exec(path)
  if (recovery) {
    const key = parse(keySchema, recovery[1])
    const sale = state.sales.find(item => item.userId === user.id && item.key === key)
    if (!sale) throw new OfflineError(404, 'SALE_NOT_FOUND', 'No hay una venta confirmada con esta clave.')
    return Response.json(confirmation(sale))
  }
  if (path === '/api/sales') {
    managerOnly(user)
    return Response.json(history(state, query))
  }
  const detail = /^\/api\/sales\/(\d+)$/.exec(path)
  if (detail) {
    managerOnly(user)
    const sale = findSale(state, detail[1])
    if (!sale) throw new OfflineError(404, 'SALE_NOT_FOUND', 'No se encontró esta venta.')
    return Response.json({ sale: row(sale), invoice: sale.invoice })
  }
  const invoiceMatch = /^\/api\/invoices\/(\d+)(\/pdf)?$/.exec(path)
  if (invoiceMatch) {
    const sale = findSale(state, invoiceMatch[1])
    if (!sale) throw new OfflineError(404, 'INVOICE_NOT_FOUND', 'No se encontró el comprobante.')
    if (sale.userId !== user.id && user.role !== 'manager') {
      throw new OfflineError(403, 'FORBIDDEN', 'No tienes permiso para consultar este comprobante.')
    }
    return invoiceMatch[2] ? () => offlineInvoicePdf(sale.invoice) : Response.json({ invoice: sale.invoice })
  }
  if (path === '/api/reports' || path === '/api/reports/export') {
    managerOnly(user)
    const result = report(state, query)
    if (path === '/api/reports') return Response.json(result)
    const format = parse(z.enum(['csv', 'pdf']), query.get('format') ?? 'csv')
    return () => offlineReportFile(result, format)
  }
}
