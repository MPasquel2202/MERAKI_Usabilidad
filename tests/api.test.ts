import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../server/src/app.ts'
import * as pdf from '../server/src/commercial-pdf.ts'
import { createDb, seedDemo } from '../server/src/db.ts'

type DemoAccount = 'gerente' | 'vendedor' | 'cajero'
type Product = {
  id: number
  code: string
  name: string
  categoryId: number
  subcategoryId: number
  priceCents: number
  stock: number
  minStock: number
  imageUrl: string | null
  status: 'available' | 'low' | 'out'
}
type ProductList = { products: Product[]; total: number; page: number; pageSize: number }
type Alert = { id: number; type: 'low' | 'out'; read: boolean; product: Product }
type Alerts = { alerts: Alert[]; counts: { unread: number; low: number; out: number } }
type Line = { productId: number; quantity: number; expectedPriceCents: number }
type Sale = {
  saleId: number
  invoiceId: number
  number: string
  subtotalCents: number
  taxCents: number
  totalCents: number
  changeCents: number | null
}
type SaleRequest = {
  customerId: number
  lines: Line[]
  expectedTaxRateBps: number
  method: 'cash' | 'card' | 'transfer'
  receivedCents?: number
  paymentConfirmed: boolean
  idempotencyKey: string
}
type Customer = {
  id: number
  identification: string
  firstName: string
  lastName: string
  email: string | null
}
type History = {
  items: { id: number; method: string; status: string; totalCents: number }[]
  total: number
}
type Report = { transactions: number; units: number; salesCents: number; from: string; to: string }

let server: Server | undefined
let database: ReturnType<typeof createDb> | undefined
let origin: string
let directory: string
let databaseFile: string

async function start() {
  database = createDb(databaseFile)
  seedDemo(database)
  const app = createApp(database)
  const listener = app.listen(0, '127.0.0.1')
  server = listener
  await new Promise<void>((resolve, reject) => {
    listener.once('listening', resolve)
    listener.once('error', reject)
  })
  origin = `http://127.0.0.1:${(listener.address() as AddressInfo).port}`
}

async function stop() {
  const listener = server
  server = undefined
  if (listener) await new Promise<void>((resolve, reject) => {
    listener.close((error) => error ? reject(error) : resolve())
  })
  database?.close()
  database = undefined
}

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'meraki-api-'))
  databaseFile = join(directory, 'prueba.sqlite')
  await start()
})

afterEach(async () => {
  await stop()
  await rm(directory, { recursive: true, force: true })
})

function request(path: string, cookie = '', method = 'GET', body?: unknown, headers: Record<string, string> = {}) {
  return fetch(`${origin}/api${path}`, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

async function result<T>(response: Response, expected = 200): Promise<T> {
  const body: unknown = await response.json()
  expect(response.status, JSON.stringify(body)).toBe(expected)
  return body as T
}

function credentials(account: DemoAccount, password = 'MerakiDemo2026!') {
  return { email: `${account}@meraki.test`, password }
}

async function login(account: DemoAccount) {
  const response = await request('/auth/login', '', 'POST', credentials(account))
  expect(response.status).toBe(200)
  const cookie = response.headers.get('set-cookie')
  expect(cookie).toMatch(/;\s*HttpOnly\b/i)
  await response.json()
  return cookie!.split(';')[0]!
}

async function product(cookie: string, code: string) {
  const { products } = await result<ProductList>(await request(`/products?q=${code}`, cookie))
  const matching = products.find((item) => item.code === code)
  expect(matching, code).toBeDefined()
  return matching!
}

function customerData() {
  return { identification: '0000000017', firstName: 'Cliente', lastName: 'Prueba', email: 'cliente@meraki.test' }
}

async function createCustomer(cookie: string) {
  const response = await request('/customers', cookie, 'POST', customerData())
  return (await result<{ customer: Customer }>(response, 201)).customer
}

function line(item: Product, quantity: number): Line {
  return { productId: item.id, quantity, expectedPriceCents: item.priceCents }
}

function saleRequest(customer: Customer, lines: Line[]): SaleRequest {
  return {
    customerId: customer.id,
    lines,
    expectedTaxRateBps: 1500,
    method: 'cash',
    receivedCents: 2000,
    paymentConfirmed: true,
    idempotencyKey: randomUUID(),
  }
}

function confirm(cookie: string, body: SaleRequest) {
  return request('/sales/confirm', cookie, 'POST', body)
}

function count(table: 'sales' | 'sale_items' | 'invoices' | 'inventory_movements' | 'alerts' | 'customers') {
  return database!.prepare(`SELECT count(*) AS count FROM ${table}`).get()!.count
}

function expectPdf(buffer: ArrayBuffer) {
  const pdf = Buffer.from(buffer).toString('latin1')
  expect(pdf).toMatch(/^%PDF-1\.[0-9]/)
  expect(pdf).toMatch(/xref[\s\S]+startxref\s+\d+\s+%%EOF\s*$/)
}

describe('Sesión y catálogo', () => {
  it('CP-01 · valida las tres cuentas y cierra cada sesión de servidor', async () => {
    expect((await request('/products')).status).toBe(401)
    expect((await request('/auth/login', '', 'POST', credentials('gerente', 'incorrecta'))).status).toBe(401)

    for (const [account, role] of [['gerente', 'manager'], ['vendedor', 'seller'], ['cajero', 'cashier']] as const) {
      const cookie = await login(account)
      const { user } = await result<{ user: { email: string; role: string; passwordHash?: string } }>(await request('/auth/me', cookie))
      expect(user).toMatchObject({ email: credentials(account).email, role })
      expect(user).not.toHaveProperty('passwordHash')
      expect((await request('/auth/logout', cookie, 'POST')).status).toBe(204)
      expect((await request('/auth/me', cookie)).status).toBe(401)
    }
  })

  it('acepta el inicio de sesión del navegador a través del proxy de Vite', async () => {
    const { createServer } = await import('vite')
    vi.stubEnv('PORT', new URL(origin).port)
    vi.stubEnv('MERAKI_ORIGIN', undefined)
    vi.stubEnv('MERAKI_SECURE_COOKIES', '0')
    let vite: Awaited<ReturnType<typeof createServer>> | undefined
    try {
      vite = await createServer({
        cacheDir: join(directory, 'vite-cache'),
        logLevel: 'error',
        server: { host: '127.0.0.1', hmr: false, watch: null },
        optimizeDeps: { noDiscovery: true, include: [] },
      })
      await vite.listen(0)
      const browserOrigin = `http://127.0.0.1:${(vite.httpServer!.address() as AddressInfo).port}`
      const response = await fetch(`${browserOrigin}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: browserOrigin },
        body: JSON.stringify(credentials('gerente')),
      })
      expect(await result(response)).toMatchObject({ user: { role: 'manager' } })
      expect(response.headers.get('set-cookie')).toMatch(/;\s*HttpOnly\b/i)
    } finally {
      vi.unstubAllEnvs()
      await vite?.close()
    }
  })

  it('CP-02 · impide ajustes, historial y reportes a vendedor y cajero', async () => {
    const manager = await login('gerente')
    const bracelet = await product(manager, 'BIS003')
    const originalMovementCount = count('inventory_movements')

    for (const account of ['vendedor', 'cajero'] as const) {
      const cookie = await login(account)
      expect((await request(`/products/${bracelet.id}/movements`, cookie, 'POST', { quantity: 12 })).status).toBe(403)
      expect((await request(`/products/${bracelet.id}`, cookie, 'PATCH', { priceCents: 1 })).status).toBe(403)
      expect((await request('/sales', cookie)).status).toBe(403)
      expect((await request('/reports', cookie)).status).toBe(403)
      expect((await request('/reports/export?format=csv', cookie)).status).toBe(403)
    }

    expect(await product(manager, 'BIS003')).toEqual(bracelet)
    expect(count('inventory_movements')).toBe(originalMovementCount)
  })

  it('CP-03 · busca por nombre y código, combina filtros y pagina', async () => {
    const cookie = await login('vendedor')
    const bracelet = await product(cookie, 'BIS003')
    expect(bracelet).toMatchObject({ stock: 4, minStock: 5, priceCents: 500, status: 'low' })
    expect(bracelet).toHaveProperty('imageUrl')
    const query = new URLSearchParams({
      q: 'Pulsera', status: 'low', categoryId: String(bracelet.categoryId), subcategoryId: String(bracelet.subcategoryId),
      minPriceCents: '500', maxPriceCents: '500',
    })
    const { products, total } = await result<ProductList>(await request(`/products?${query}`, cookie))
    expect(products).toEqual([bracelet])
    expect(total).toBe(1)
    query.set('status', 'out')
    expect((await result<ProductList>(await request(`/products?${query}`, cookie))).products).toEqual([])

    const firstPage = await result<ProductList>(await request('/products?page=1&pageSize=2', cookie))
    const secondPage = await result<ProductList>(await request('/products?page=2&pageSize=2', cookie))
    expect(firstPage.total).toBeGreaterThan(4)
    expect(secondPage.products).toHaveLength(2)
    expect(secondPage.page).toBe(2)
    expect(firstPage.products.some((item) => secondPage.products.some((other) => item.id === other.id))).toBe(false)
  })

  it('CP-04 · mantiene lecturas por usuario y resuelve la alerta después de recibir stock', async () => {
    const manager = await login('gerente')
    const seller = await login('vendedor')
    const sellerAlerts = await result<Alerts>(await request('/alerts', seller))
    const alert = sellerAlerts.alerts.find((item) => item.product.code === 'BIS003')!
    expect(alert).toMatchObject({ type: 'low', read: false })
    expect((await request(`/alerts/${alert.id}/read`, seller, 'POST')).status).toBe(204)
    expect((await result<Alerts>(await request('/alerts', seller))).alerts.find((item) => item.id === alert.id)?.read).toBe(true)
    const before = await result<Alerts>(await request('/alerts', manager))
    expect(before.alerts.find((item) => item.id === alert.id)?.read).toBe(false)
    const movementCount = count('inventory_movements')
    const alertCount = count('alerts')

    const movementPath = `/products/${alert.product.id}/movements`
    const headers = { 'Idempotency-Key': randomUUID() }
    const [saved, retried] = await Promise.all([
      request(movementPath, manager, 'POST', { quantity: 12, type: 'receipt' }, headers),
      request(movementPath, manager, 'POST', { quantity: 12, type: 'receipt' }, headers),
    ])
    const { product: updated } = await result<{ product: Product }>(saved, 201)
    expect(await result(retried, 201)).toEqual({ product: updated })
    expect(await result(await request(movementPath, manager, 'POST', { quantity: 8, type: 'receipt' }, headers), 409))
      .toMatchObject({ code: 'CLAVE_REUTILIZADA' })
    expect(updated).toMatchObject({ stock: 16, status: 'available' })
    expect(count('inventory_movements')).toBe(Number(movementCount) + 1)
    expect(count('alerts')).toBe(alertCount)
    const after = await result<Alerts>(await request('/alerts', manager))
    expect(after.alerts.some((item) => item.id === alert.id)).toBe(false)
    expect(after.counts.low).toBe(before.counts.low - 1)
  })

  it('CP-05 · rechaza código duplicado, cantidad inválida y subcategoría de otra categoría', async () => {
    const manager = await login('gerente')
    const bracelet = await product(manager, 'BIS003')
    const lipstick = await product(manager, 'MAQ001')
    const validFields = {
      code: bracelet.code, name: bracelet.name, categoryId: bracelet.categoryId, subcategoryId: bracelet.subcategoryId,
      priceCents: bracelet.priceCents, stock: 4, minStock: 5,
    }
    const original = await result<ProductList>(await request('/products', manager))
    expect((await request('/products', manager, 'POST', validFields)).status).toBe(409)
    const invalidCategory = await request('/products', manager, 'POST', { ...validFields, code: 'PRB999', subcategoryId: lipstick.subcategoryId })
    expect([400, 422]).toContain(invalidCategory.status)
    const invalidQuantity = await request(`/products/${bracelet.id}/movements`, manager, 'POST', { quantity: -2 })
    expect([400, 422]).toContain(invalidQuantity.status)
    expect(await result<ProductList>(await request('/products', manager))).toEqual(original)
  })

  it('registra un producto con imagen y permite consultarla dentro de una sesión', async () => {
    const manager = await login('gerente')
    const seller = await login('vendedor')
    const template = await product(manager, 'BIS001')
    const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zg1sAAAAASUVORK5CYII='
    const created = await request('/products', manager, 'POST', {
      code: 'PRB001', name: 'Producto de prueba', categoryId: template.categoryId,
      subcategoryId: template.subcategoryId, priceCents: 499, stock: 0, minStock: 1,
      image: `data:image/png;base64,${pixel}`,
    })
    const { product: item } = await result<{ product: Product }>(created, 201)
    expect(item).toMatchObject({ code: 'PRB001', priceCents: 499, stock: 0, status: 'out' })
    expect(await product(seller, item.code)).toEqual(item)
    expect(item.imageUrl).toMatch(/^\/api\/product-images\//)
    const url = item.imageUrl!.slice('/api'.length)
    expect((await request(url)).status).toBe(401)
    const image = await request(url, seller)
    expect(image.status).toBe(200)
    expect(image.headers.get('content-type')).toMatch(/^image\/png\b/)
    expect(Buffer.from(await image.arrayBuffer()).toString('base64')).toBe(pixel)
  })
})

describe('Venta, clientes y comprobantes', () => {
  it('CP-06 · impide confirmar ventas vacías, con productos agotados o con stock insuficiente', async () => {
    const cookie = await login('vendedor')
    const customer = await createCustomer(cookie)
    const mascara = await product(cookie, 'MAQ003')
    const earrings = await product(cookie, 'BIS001')
    const sales = count('sales')

    const empty = await confirm(cookie, saleRequest(customer, []))
    expect([400, 422]).toContain(empty.status)
    for (const item of [mascara, earrings]) {
      const response = await confirm(cookie, saleRequest(customer, [line(item, item.stock + 1)]))
      expect(await result(response, 409)).toMatchObject({ code: 'INSUFFICIENT_STOCK' })
      expect(await product(cookie, item.code)).toEqual(item)
    }
    expect(count('sales')).toBe(sales)
  })

  it('CP-07 · confirma una sola venta cuando dos solicitudes compiten por la última unidad', async () => {
    const manager = await login('gerente')
    const seller = await login('vendedor')
    const cashier = await login('cajero')
    const mascara = await product(manager, 'MAQ003')
    const receipt = await request(`/products/${mascara.id}/movements`, manager, 'POST', { quantity: 1 })
    expect(receipt.status).toBe(201)
    const customer = await createCustomer(seller)
    const affectedTables = ['sales', 'sale_items', 'invoices', 'inventory_movements'] as const
    const original = affectedTables.map((table) => Number(count(table)))

    const results = await Promise.all([
      confirm(seller, saleRequest(customer, [line(mascara, 1)])),
      confirm(cashier, saleRequest(customer, [line(mascara, 1)])),
    ])
    expect(results.map((response) => response.status).sort()).toEqual([200, 409])
    expect((await product(manager, mascara.code)).stock).toBe(0)
    expect(affectedTables.map(count)).toEqual(original.map((total) => total + 1))
  })

  it('revierte venta, existencias, movimientos y alertas si falla la inserción de la factura', async () => {
    const seller = await login('vendedor')
    const item = await product(seller, 'BIS003')
    const payload = { ...saleRequest(await createCustomer(seller), [line(item, 4)]), receivedCents: 2500 }
    const affectedTables = ['sales', 'sale_items', 'invoices', 'inventory_movements', 'alerts'] as const
    const original = affectedTables.map(count)
    database!.exec(`
      CREATE TEMP TRIGGER test_invoice_failure BEFORE INSERT ON invoices
      BEGIN SELECT RAISE(ABORT, 'Fallo de escritura simulado'); END;
    `)
    const logger = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect((await confirm(seller, payload)).status).toBe(500)
    } finally {
      database!.exec('DROP TRIGGER test_invoice_failure')
      logger.mockRestore()
    }
    expect(affectedTables.map(count)).toEqual(original)
    expect(await product(seller, item.code)).toEqual(item)
    expect((await request(`/sales/confirmation/${payload.idempotencyKey}`, seller)).status).toBe(404)
  })

  it('CP-08, CP-10 · calcula importes exactos, recupera el resultado y deduplica la confirmación', async () => {
    const cookie = await login('vendedor')
    const customer = await createCustomer(cookie)
    const earrings = await product(cookie, 'BIS001')
    const lipstick = await product(cookie, 'MAQ001')
    const payload = saleRequest(customer, [line(earrings, 2), line(lipstick, 1)])
    const sales = Number(count('sales'))
    const invoices = Number(count('invoices'))
    const [first, repeated] = await Promise.all([confirm(cookie, payload), confirm(cookie, payload)])
    const confirmed = await result<Sale>(first)
    expect(confirmed).toMatchObject({ subtotalCents: 1150, taxCents: 173, totalCents: 1323, changeCents: 677 })
    expect(await result<Sale>(repeated)).toEqual(confirmed)
    expect(await result<Sale>(await request(`/sales/confirmation/${payload.idempotencyKey}`, cookie))).toEqual(confirmed)
    expect(await result(await confirm(cookie, { ...payload, receivedCents: 2500 }), 409)).toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' })
    expect(count('sales')).toBe(sales + 1)
    expect(count('invoices')).toBe(invoices + 1)
    expect((await product(cookie, earrings.code)).stock).toBe(earrings.stock - 2)
    expect((await product(cookie, lipstick.code)).stock).toBe(lipstick.stock - 1)
  })

  it('CP-09 · exige revisar de nuevo tras un cambio de precio', async () => {
    const manager = await login('gerente')
    const seller = await login('vendedor')
    const item = await product(seller, 'BIS001')
    const payload = saleRequest(await createCustomer(seller), [line(item, 1)])
    const saved = await request(`/products/${item.id}`, manager, 'PATCH', { priceCents: 399 })
    expect(saved.status).toBe(200)
    const sales = count('sales')
    expect(await result(await confirm(seller, payload), 409)).toMatchObject({ code: 'PRICE_CHANGED' })
    expect((await product(seller, item.code)).stock).toBe(item.stock)
    expect(count('sales')).toBe(sales)
    const revised = { ...payload, lines: [line({ ...item, priceCents: 399 }, 1)] }
    expect(await result<Sale>(await confirm(seller, revised))).toMatchObject({ subtotalCents: 399, taxCents: 60, totalCents: 459 })
  })

  it('CP-11 · registra y localiza un cliente por cédula sin duplicarlo', async () => {
    const cookie = await login('cajero')
    const lookup = `/customers?identification=${customerData().identification}`
    const original = Number(count('customers'))
    expect(await result(await request(lookup, cookie))).toEqual({ customer: null })
    const customer = await createCustomer(cookie)
    expect(customer).toMatchObject(customerData())
    expect(await result(await request(lookup, cookie))).toEqual({ customer })
    expect((await request('/customers', cookie, 'POST', customerData())).status).toBe(409)
    expect(count('customers')).toBe(original + 1)
  })

  it('CP-12, CP-14, CP-15 · descarga un PDF protegido y conserva el detalle histórico', async () => {
    const seller = await login('vendedor')
    const cashier = await login('cajero')
    const manager = await login('gerente')
    const customer = await createCustomer(seller)
    const item = await product(seller, 'BIS001')
    const sale = await result<Sale>(await confirm(seller, saleRequest(customer, [line(item, 2)])))
    const otherSale = await result<Sale>(await confirm(seller, saleRequest(customer, [line(item, 1)])))
    expect(sale.number).toMatch(/^001-001-\d{9}$/)
    expect(otherSale.number).not.toBe(sale.number)
    const url = `/invoices/${sale.invoiceId}`
    const invoice = await result(await request(url, seller))
    expect(invoice).toMatchObject({ invoice: { number: sale.number, customer, status: 'SIMULADO', lines: [{ name: item.name, unitPriceCents: 350 }] } })
    expect([403, 404]).toContain((await request(url, cashier)).status)
    expect([403, 404]).toContain((await request(`${url}/pdf`, cashier)).status)
    expect(await result(await request(url, manager))).toEqual(invoice)

    const updated = await request(`/products/${item.id}`, manager, 'PATCH', { name: 'Aretes edición nueva', priceCents: 499 })
    expect(updated.status).toBe(200)
    expect(await result(await request(url, seller))).toEqual(invoice)
    const pdf = await request(`${url}/pdf`, seller)
    expect(pdf.status).toBe(200)
    expect(pdf.headers.get('content-type')).toMatch(/^application\/pdf\b/)
    expect(pdf.headers.get('content-disposition')).toMatch(/attachment.+\.pdf/)
    expectPdf(await pdf.arrayBuffer())
  })

  it('CP-13 · recupera el PDF si la generación falla después de confirmar la venta', async () => {
    const seller = await login('vendedor')
    const item = await product(seller, 'BIS001')
    const payload = saleRequest(await createCustomer(seller), [line(item, 2)])
    const originalSales = Number(count('sales'))
    const sale = await result<Sale>(await confirm(seller, payload))
    const url = `/invoices/${sale.invoiceId}/pdf`
    const generator = vi.spyOn(pdf, 'invoicePdf').mockRejectedValueOnce(new Error('Fallo de PDF simulado en la prueba'))
    const logger = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const failed = await request(url, seller)
      expect(failed.status).toBe(500)
      expect(await failed.json()).not.toHaveProperty('stack')
      expect(generator).toHaveBeenCalledTimes(1)
    } finally {
      generator.mockRestore()
      logger.mockRestore()
    }
    const recovered = await request(url, seller)
    expect(recovered.status).toBe(200)
    expectPdf(await recovered.arrayBuffer())
    expect(await result<Sale>(await request(`/sales/confirmation/${payload.idempotencyKey}`, seller))).toEqual(sale)
    expect(count('sales')).toBe(originalSales + 1)
    expect((await product(seller, item.code)).stock).toBe(item.stock - 2)
  })
})

describe('Consultas y persistencia', () => {
  it('CP-16 · concilia importes del historial y del reporte con filtros comerciales', async () => {
    const manager = await login('gerente')
    const { date } = await result<{ date: string }>(await request('/dashboard', manager))
    const range = `from=${date}&to=${date}`
    const previous = await result<Report>(await request('/reports?period=today', manager))
    const customer = await createCustomer(manager)
    const item = await product(manager, 'BIS001')
    const sale = await result<Sale>(await confirm(manager, saleRequest(customer, [line(item, 2)])))

    const filtered = await result<History>(await request(`/sales?${range}&q=${sale.number}&method=cash&status=completed`, manager))
    expect(filtered.total).toBe(1)
    expect(filtered.items[0]).toMatchObject({ id: sale.saleId, totalCents: sale.totalCents, status: 'completed', method: 'cash' })
    expect((await result<History>(await request(`/sales?${range}&q=${sale.number}&method=card`, manager))).total).toBe(0)
    expect((await result<History>(await request(`/sales?${range}&q=${sale.number}&status=cancelled`, manager))).total).toBe(0)
    const current = await result<Report>(await request(`/reports?period=custom&${range}`, manager))
    expect(current).toMatchObject({
      from: date, to: date, salesCents: previous.salesCents + sale.totalCents,
      transactions: previous.transactions + 1, units: previous.units + 2,
    })

    const cancelled = await result<History>(await request(`/sales?${range}&status=cancelled`, manager))
    const completed = await result<History>(await request(`/sales?${range}&status=completed`, manager))
    expect(cancelled.total).toBeGreaterThan(0)
    expect(cancelled.items.every(({ status }) => status === 'cancelled')).toBe(true)
    expect(completed.total).toBe(current.transactions)
    expect(completed.items.reduce((sum, entry) => sum + entry.totalCents, 0)).toBe(current.salesCents)

    const csv = await request(`/reports/export?period=custom&${range}&format=csv`, manager)
    expect(csv.status).toBe(200)
    expect(csv.headers.get('content-type')).toMatch(/^text\/csv\b/)
    expect(await csv.text()).toContain(date)
    const pdf = await request('/reports/export?period=today&format=pdf', manager)
    expect(pdf.status).toBe(200)
    expectPdf(await pdf.arrayBuffer())
  })

  it('CP-17 · vuelve a abrir SQLite y ejecuta el seed sin borrar ni duplicar ventas, clientes o movimientos', async () => {
    const seller = await login('vendedor')
    const customer = await createCustomer(seller)
    const item = await product(seller, 'BIS001')
    const payload = saleRequest(customer, [line(item, 2)])
    const sale = await result<Sale>(await confirm(seller, payload))
    const totals = [count('sales'), count('customers'), count('inventory_movements')]

    await stop()
    await start()
    const freshSeller = await login('vendedor')
    expect(await result(await request(`/customers?identification=${customer.identification}`, freshSeller))).toEqual({ customer })
    expect((await product(freshSeller, item.code)).stock).toBe(item.stock - 2)
    expect(await result<Sale>(await confirm(freshSeller, payload))).toEqual(sale)
    expect([count('sales'), count('customers'), count('inventory_movements')]).toEqual(totals)
  })
})
