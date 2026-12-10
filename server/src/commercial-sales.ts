import { createHash } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { transaction } from './db.ts'
import { HttpError } from './http.ts'
import { refreshAlert } from './inventory.ts'
import { addDays, commercialDate, commercialDayStart } from './commercial-time.ts'

export const paymentMethod = z.enum(['cash', 'card', 'transfer'])
export type PaymentMethod = z.infer<typeof paymentMethod>
export const taxRateBps = 1500
const id = z.number().int().positive()
export const idempotencyKey = z.string().regex(/^[A-Za-z0-9_-]{8,100}$/, 'La clave de confirmación no es válida.')
export const identificationSchema = z.string().trim().regex(/^\d{10}$/, 'Ingresa los 10 dígitos de la cédula.')

function normalizedText(value: string) {
  return value.replace(/\s+/gu, ' ')
}

export const customerSchema = z.object({
  identification: identificationSchema,
  firstName: z.string().trim().min(1).max(80).transform(normalizedText),
  lastName: z.string().trim().min(1).max(80).transform(normalizedText),
  phone: z.string().trim().regex(/^(?:(?=(?:\D*\d){7,15}\D*$)\+?[0-9 ()-]{7,24})?$/, 'Ingresa un teléfono válido.').default(''),
  email: z.string().trim().max(160).pipe(z.union([z.email(), z.literal('')]))
    .default('').transform(email => email.toLowerCase()),
  address: z.string().trim().max(200).default('').transform(normalizedText),
})

export type Customer = z.infer<typeof customerSchema> & { id: number }
const customerColumns = 'id, identification, first_name AS firstName, last_name AS lastName, phone, email, address'

export function findCustomer(db: DatabaseSync, identification: string) {
  return db.prepare(`SELECT ${customerColumns} FROM customers WHERE identification = ?`).get(identification) as Customer | undefined
}

export const customerNameSchema = z.string().trim().min(2).max(80).transform(normalizedText)

type CustomerMatch = Pick<Customer, 'id' | 'identification' | 'firstName' | 'lastName' | 'phone'>

export function searchCustomers(db: DatabaseSync, name: string) {
  return db.prepare(`
    SELECT id, identification, first_name AS firstName, last_name AS lastName, phone
    FROM customers
    WHERE instr(normalize(first_name || ' ' || last_name), normalize(?)) > 0
       OR instr(normalize(last_name || ' ' || first_name), normalize(?)) > 0
    ORDER BY normalize(last_name), normalize(first_name), id
    LIMIT 16
  `).all(name, name) as CustomerMatch[]
}

export function createCustomer(db: DatabaseSync, customer: z.infer<typeof customerSchema>) {
  const result = db.prepare(`
    INSERT INTO customers (identification, first_name, last_name, phone, email, address)
    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (identification) DO NOTHING
    RETURNING ${customerColumns}
  `).get(customer.identification, customer.firstName, customer.lastName, customer.phone,
    customer.email, customer.address) as Customer | undefined
  if (!result) {
    throw new HttpError(409, 'CUSTOMER_EXISTS', 'Esta cédula ya está registrada. Búscala para seleccionar al cliente.')
  }
  return result
}

export const confirmationSchema = z.object({
  idempotencyKey,
  customerId: id,
  lines: z.array(z.object({
    productId: id,
    quantity: z.number().int().min(1).max(10_000),
    expectedPriceCents: z.number().int().min(1).max(9_999_999),
  })).min(1).max(100).refine(lines => new Set(lines.map(line => line.productId)).size === lines.length,
    'Cada producto debe aparecer una sola vez en el carrito.'),
  expectedTaxRateBps: z.number().int().min(0).max(10_000),
  method: paymentMethod,
  receivedCents: z.number().int().nonnegative().max(2_000_000_000_000).nullable().optional(),
  paymentConfirmed: z.literal(true),
})

export function saleTotals(subtotalCents: number) {
  const taxCents = Number((BigInt(subtotalCents) * BigInt(taxRateBps) + 5000n) / 10000n)
  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents }
}

const issuer = { name: 'MERAKI Comercial', city: 'Quito, Ecuador' }

type Product = {
  id: number
  code: string
  name: string
  stock: number
  priceCents: number
  category: string
}
type SaleLine = Product & { quantity: number }
type Sale = {
  customer: Customer
  userId: number
  lines: SaleLine[]
  subtotalCents: number
  taxCents: number
  totalCents: number
  method: PaymentMethod
  receivedCents: number | null
  changeCents: number | null
  key: string
  fingerprint: string
  date: string
  status: 'completed' | 'cancelled'
}

const saleProduct = `
  SELECT p.id, p.code, p.name, p.stock, p.price_cents AS priceCents, c.name AS category
  FROM products p
  JOIN subcategories s ON s.id = p.subcategory_id
  JOIN categories c ON c.id = s.category_id
  WHERE p.active = 1
`

function recordSale(db: DatabaseSync, sale: Sale) {
  const { customer, userId, lines, subtotalCents, taxCents, totalCents, method, receivedCents,
    changeCents, key, fingerprint, date, status } = sale
  const saleId = Number(db.prepare(`
    INSERT INTO sales (customer_id, user_id, status, subtotal_cents, tax_cents, total_cents,
      tax_rate_bps, payment_method, received_cents, change_cents, idempotency_key, request_fingerprint, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(customer.id, userId, status, subtotalCents, taxCents, totalCents, taxRateBps, method,
    receivedCents, changeCents, key, fingerprint, date).lastInsertRowid)

  const saveLine = db.prepare(`
    INSERT INTO sale_items (sale_id, product_id, product_code_snapshot, product_name_snapshot,
      category_name_snapshot, quantity, unit_price_cents, line_subtotal_cents) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const consumeStock = db.prepare(`
    UPDATE products SET stock = stock - ?, updated_at = ?
    WHERE id = ? AND active = 1 AND stock >= ?
  `)
  const movement = db.prepare(`
    INSERT INTO inventory_movements (product_id, type, signed_quantity, previous_stock, resulting_stock,
      user_id, sale_id, reason, created_at) VALUES (?, 'sale', ?, ?, ?, ?, ?, 'Venta confirmada', ?)
  `)
  for (const line of lines) {
    const { id: productId, code, name, category, quantity, priceCents, stock } = line
    saveLine.run(saleId, productId, code, name, category, quantity, priceCents, quantity * priceCents)
    if (status === 'completed') {
      if (consumeStock.run(quantity, date, productId, quantity).changes !== 1) {
        throw new HttpError(409, 'INSUFFICIENT_STOCK', `Ya no hay suficientes unidades de ${name}. Revisa el carrito.`)
      }
      movement.run(productId, -quantity, stock, stock - quantity, userId, saleId, date)
      refreshAlert(db, productId, date)
    }
  }

  if (status === 'cancelled') return null
  const sequence = Number(db.prepare('SELECT COALESCE(MAX(sequence), 0) + 1 AS next FROM invoices').get()!.next)
  const number = `001-001-${String(sequence).padStart(9, '0')}`
  const invoiceId = Number(db.prepare(`
    INSERT INTO invoices (sale_id, number, sequence, issuer_snapshot, customer_snapshot, fiscal_status, created_at)
    VALUES (?, ?, ?, ?, ?, 'SIMULADO', ?)
  `).run(saleId, number, sequence, JSON.stringify(issuer), JSON.stringify(customer), date).lastInsertRowid)
  return { saleId, invoiceId, number, subtotalCents, taxCents, totalCents, changeCents }
}

type Confirmation = NonNullable<ReturnType<typeof recordSale>>
type StoredConfirmation = Confirmation & { fingerprint: string }

function storedConfirmation(db: DatabaseSync, userId: number, key: string) {
  return db.prepare(`
    SELECT s.id AS saleId, i.id AS invoiceId, i.number, s.subtotal_cents AS subtotalCents,
      s.tax_cents AS taxCents, s.total_cents AS totalCents, s.change_cents AS changeCents,
      s.request_fingerprint AS fingerprint
    FROM sales s JOIN invoices i ON i.sale_id = s.id
    WHERE s.user_id = ? AND s.idempotency_key = ?
  `).get(userId, key) as StoredConfirmation | undefined
}

function publicConfirmation({ fingerprint: _fingerprint, ...sale }: StoredConfirmation): Confirmation {
  return sale
}

export function recoverSale(db: DatabaseSync, userId: number, key: string) {
  const existing = storedConfirmation(db, userId, key)
  if (!existing) throw new HttpError(404, 'SALE_NOT_FOUND', 'No hay una venta confirmada con esta clave.')
  return publicConfirmation(existing)
}

export function confirmSale(db: DatabaseSync, userId: number, data: z.infer<typeof confirmationSchema>) {
  const { idempotencyKey: key, customerId, expectedTaxRateBps, method } = data
  const receivedCents = data.receivedCents ?? null
  const requestedLines = [...data.lines].sort((a, b) => a.productId - b.productId)
  const fingerprint = createHash('sha256').update(JSON.stringify({
    customerId, expectedTaxRateBps, method, receivedCents, lines: requestedLines,
  })).digest('hex')

  return transaction(db, () => {
    const existing = storedConfirmation(db, userId, key)
    if (existing) {
      if (existing.fingerprint !== fingerprint) {
        throw new HttpError(409, 'IDEMPOTENCY_CONFLICT', 'Esta confirmación ya se procesó con datos distintos.')
      }
      return publicConfirmation(existing)
    }

    if (expectedTaxRateBps !== taxRateBps) {
      throw new HttpError(409, 'TAX_CHANGED', 'La tasa de IVA cambió. Actualiza el resumen antes de confirmar.')
    }
    const customer = db.prepare(`SELECT ${customerColumns} FROM customers WHERE id = ?`).get(customerId) as Customer | undefined
    if (!customer) throw new HttpError(400, 'CUSTOMER_NOT_FOUND', 'Selecciona un cliente registrado.')

    const getProduct = db.prepare(`${saleProduct} AND p.id = ?`)
    const lines = requestedLines.map(({ productId, quantity, expectedPriceCents }) => {
      const product = getProduct.get(productId) as Product | undefined
      if (!product || product.stock < quantity) {
        const message = product ? `Solo hay ${product.stock} unidades de ${product.name}.` : 'Un producto ya no está disponible.'
        throw new HttpError(409, 'INSUFFICIENT_STOCK', `${message} Revisa el carrito.`)
      }
      if (product.priceCents !== expectedPriceCents) {
        throw new HttpError(409, 'PRICE_CHANGED', `El precio de ${product.name} cambió. Revisa el total antes de confirmar.`)
      }
      return { ...product, quantity }
    })

    const totals = saleTotals(lines.reduce((sum, line) => sum + line.priceCents * line.quantity, 0))
    let changeCents: number | null = null
    if (method === 'cash') {
      if (receivedCents === null || receivedCents < totals.totalCents) {
        throw new HttpError(400, 'INVALID_CASH', 'El efectivo recibido debe cubrir el total.')
      }
      changeCents = receivedCents - totals.totalCents
    } else if (receivedCents !== null) {
      throw new HttpError(400, 'INVALID_PAYMENT', 'El valor recibido solo se usa para pagos en efectivo.')
    }

    return recordSale(db, {
      ...totals, customer, userId, lines, key, fingerprint, method, receivedCents, changeCents,
      status: 'completed', date: new Date().toISOString(),
    })!
  })
}

type InvoiceLine = { code: string; name: string; quantity: number; unitPriceCents: number; lineSubtotalCents: number }
export type Invoice = {
  id: number
  saleId: number
  number: string
  date: string
  issuer: typeof issuer
  customer: Customer
  lines: InvoiceLine[]
  method: PaymentMethod
  subtotalCents: number
  taxRateBps: number
  taxCents: number
  totalCents: number
  receivedCents: number | null
  changeCents: number | null
  status: 'SIMULADO'
}

export function getInvoice(db: DatabaseSync, invoiceId: number, userId?: number): Invoice {
  type InvoiceRow = Omit<Invoice, 'issuer' | 'customer' | 'lines'> & { issuer: string; customer: string; userId: number }
  const invoice = db.prepare(`
    SELECT i.id, s.id AS saleId, i.number, i.created_at AS date,
      i.issuer_snapshot AS issuer, i.customer_snapshot AS customer, i.fiscal_status AS status,
      s.user_id AS userId, s.payment_method AS method, s.subtotal_cents AS subtotalCents,
      s.tax_cents AS taxCents, s.total_cents AS totalCents, s.tax_rate_bps AS taxRateBps,
      s.received_cents AS receivedCents, s.change_cents AS changeCents
    FROM invoices i JOIN sales s ON s.id = i.sale_id
    WHERE i.id = ? AND s.status = 'completed'
  `).get(invoiceId) as InvoiceRow | undefined
  if (!invoice) throw new HttpError(404, 'INVOICE_NOT_FOUND', 'No se encontró el comprobante.')
  if (userId !== undefined && invoice.userId !== userId) {
    throw new HttpError(403, 'FORBIDDEN', 'No tienes permiso para consultar este comprobante.')
  }
  const { issuer, customer, userId: _userId, ...fields } = invoice
  const lines = db.prepare(`
    SELECT product_code_snapshot AS code, product_name_snapshot AS name, quantity,
      unit_price_cents AS unitPriceCents, line_subtotal_cents AS lineSubtotalCents
    FROM sale_items WHERE sale_id = ? ORDER BY id
  `).all(invoice.saleId) as InvoiceLine[]
  return { ...fields, issuer: JSON.parse(issuer), customer: JSON.parse(customer), lines }
}

export function seedCommercial(db: DatabaseSync) {
  const customers = [
    { identification: '0000000101', firstName: 'Elena', lastName: 'Andrade', email: 'elena@example.test' },
    { identification: '0000000102', firstName: 'Mateo', lastName: 'Lara' },
    { identification: '0000000103', firstName: 'Inés', lastName: 'Vega' },
    { identification: '0000000104', firstName: 'Nicolás', lastName: 'Ríos' },
  ].map(customer => createCustomer(db, customerSchema.parse(customer)))
  const users = ['gerente', 'vendedor', 'cajero'].map(role =>
    Number(db.prepare('SELECT id FROM users WHERE email = ?').get(`${role}@meraki.test`)!.id))

  type DemoSale = { daysAgo: number; method: PaymentMethod; items: [string, number][]; cancelled?: boolean }
  const plan: DemoSale[] = [
    { daysAgo: 10, method: 'card', items: [['BIS001', 2], ['MAQ001', 1]] },
    { daysAgo: 3, method: 'cash', items: [['BIS002', 1], ['MAQ002', 1]] },
    { daysAgo: 1, method: 'transfer', items: [['BIS001', 1]] },
    { daysAgo: 0, method: 'cash', items: [['BIS001', 2], ['MAQ001', 1]] },
    { daysAgo: 0, method: 'card', items: [['BIS003', 2], ['MAQ002', 1]] },
    { daysAgo: 0, method: 'transfer', items: [['BIS002', 1], ['MAQ001', 2]] },
    { daysAgo: 0, method: 'card', items: [['MAQ001', 1]], cancelled: true },
    { daysAgo: 0, method: 'cash', items: [['BIS001', 1], ['BIS003', 1]] },
    { daysAgo: 0, method: 'card', items: [['BIS002', 1]] },
  ]
  const historicalUnits = new Map<string, number>()
  for (const sale of plan) {
    if (!sale.cancelled) for (const [code, quantity] of sale.items) {
      historicalUnits.set(code, (historicalUnits.get(code) ?? 0) + quantity)
    }
  }

  const today = commercialDate()
  const seededAt = commercialDayStart(addDays(today, -14)).toISOString()
  for (const [code, quantity] of historicalUnits) {
    const row = db.prepare('SELECT id FROM products WHERE code = ?').get(code)!
    db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(quantity, row.id)
    db.prepare(`
      UPDATE inventory_movements
      SET signed_quantity = signed_quantity + ?, resulting_stock = resulting_stock + ?, created_at = ?
      WHERE product_id = ? AND type = 'initial'
    `).run(quantity, quantity, seededAt, row.id)
  }

  const dayStart = commercialDayStart(today).getTime()
  for (const customer of customers) {
    db.prepare('UPDATE customers SET created_at = ? WHERE id = ?').run(seededAt, customer.id)
  }
  const recentHours = Math.min(50_400_000, Date.now() - dayStart)
  const findProduct = db.prepare(`${saleProduct} AND p.code = ?`)
  plan.forEach((sale, index) => {
    const lines = sale.items.map(([code, quantity]) => ({ ...(findProduct.get(code) as Product), quantity }))
    const totals = saleTotals(lines.reduce((sum, line) => sum + line.priceCents * line.quantity, 0))
    const changeCents = sale.method === 'cash' ? 300 : null
    const receivedCents = changeCents === null ? null : totals.totalCents + changeCents
    const dayOffset = sale.daysAgo ? 41_400_000 : Math.floor(recentHours * (index - 2) / 7)
    const date = new Date(commercialDayStart(addDays(today, -sale.daysAgo)).getTime() + dayOffset).toISOString()
    recordSale(db, {
      ...totals, customer: customers[index % customers.length], userId: users[index % users.length], lines,
      key: `demo-history-${index + 1}`, fingerprint: 'demo-history', date, method: sale.method,
      status: sale.cancelled ? 'cancelled' : 'completed', receivedCents, changeCents,
    })
  })
}
