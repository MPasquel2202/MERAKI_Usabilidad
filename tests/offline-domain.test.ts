import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import type { User } from '../client/src/types.ts'
import { catalogRoute, seedCatalog } from '../client/src/lib/offline/catalog.ts'
import { commercialRoute, seedCommercialState } from '../client/src/lib/offline/commercial.ts'
import type { OfflineRequest, OfflineResult } from '../client/src/lib/offline/protocol.ts'
import { demoUsers } from '../client/src/lib/offline/session.ts'

function fixture() {
  const catalog = seedCatalog()
  return { ...catalog, ...seedCommercialState(catalog.products, demoUsers) }
}

const [manager, seller, cashier] = demoUsers

function request(target: string, user: User, method = 'GET', body?: unknown, key?: string): OfflineRequest {
  const url = new URL(target, 'https://localhost')
  return {
    path: url.pathname, query: url.searchParams, user, method, body,
    headers: new Headers(key ? { 'Idempotency-Key': key } : {}),
  }
}

function response(result: OfflineResult | undefined): Response {
  if (!(result instanceof Response)) throw new TypeError('La operación no produjo una respuesta.')
  return result
}

async function file(result: OfflineResult | undefined) {
  if (typeof result !== 'function') throw new TypeError('La operación no produjo un archivo.')
  return result()
}

function sale(overrides: Record<string, unknown> = {}) {
  return {
    customerId: 1, expectedTaxRateBps: 1500, idempotencyKey: 'demo-offline-order-001', method: 'card',
    paymentConfirmed: true, lines: [{ productId: 1, quantity: 2, expectedPriceCents: 350 }],
    ...overrides,
  }
}

describe('Operaciones de la demo local', () => {
  it('confirma y recupera una venta una sola vez y muestra su factura según el rol', async () => {
    const state = fixture()
    const initial = state.sales.length
    const confirm = request('/api/sales/confirm', seller, 'POST', sale())
    const receipt = await response(commercialRoute(state, confirm)).json()
    expect(receipt).toMatchObject({ subtotalCents: 700, taxCents: 105, totalCents: 805 })
    expect(await response(commercialRoute(state, confirm)).json()).toEqual(receipt)
    expect(state.products[0].stock).toBe(23)
    expect(state.sales).toHaveLength(initial + 1)
    const recovery = request('/api/sales/confirmation/demo-offline-order-001', seller)
    expect(await response(commercialRoute(state, recovery)).json()).toEqual(receipt)

    const invoice = `/api/invoices/${receipt.invoiceId}`
    expect(() => commercialRoute(state, request(invoice, cashier))).toThrow(/permiso/)
    const pdf = await file(commercialRoute(state, request(`${invoice}/pdf`, seller)))
    expect(pdf.type).toBe('application/pdf')
    const document = await PDFDocument.load(await pdf.arrayBuffer())
    expect(document.getTitle()).toContain(receipt.number)
    expect(document.getPageCount()).toBeGreaterThan(0)
  })

  it('rechaza una venta incompleta sin descontar líneas válidas y valida el alcance de reportes', async () => {
    const state = fixture()
    const initial = state.sales.length
    const invalid = sale({
      lines: [{ productId: 1, quantity: 2, expectedPriceCents: 350 }, { productId: 6, quantity: 1, expectedPriceCents: 650 }],
    })
    expect(() => commercialRoute(state, request('/api/sales/confirm', seller, 'POST', invalid))).toThrow(/Solo hay 0/)
    expect(state.products[0].stock).toBe(25)
    expect(state.sales).toHaveLength(initial)
    expect(() => commercialRoute(state, request('/api/reports', seller))).toThrow(/gerente/)
    const pdf = await file(commercialRoute(state, request('/api/reports/export?period=today&format=pdf', manager)))
    expect(pdf.type).toBe('application/pdf')
    expect((await PDFDocument.load(await pdf.arrayBuffer())).getTitle()).toMatch(/Reporte de ventas/)
    const csv = await file(commercialRoute(state, request('/api/reports/export?period=today&format=csv', manager)))
    expect(await csv.text()).toContain('Productos más vendidos')
  })

  it('guarda clientes con los mismos formatos de búsqueda y normalización', async () => {
    const state = fixture()
    const create = request('/api/customers', cashier, 'POST', {
      firstName: ' María  José ', lastName: 'García', identification: '9999999942',
      phone: ' 099 876 5432 ', email: 'MARIA@EXAMPLE.COM',
    })
    const created = response(commercialRoute(state, create))
    expect(created.status).toBe(201)
    const { customer } = await created.json()
    expect(customer).toMatchObject({ firstName: 'María José', phone: '099 876 5432', email: 'maria@example.com' })
    const lookup = request('/api/customers?name=garcia+maria', seller)
    expect(await response(commercialRoute(state, lookup)).json()).toEqual({
      customers: [{ id: customer.id, identification: '9999999942', firstName: 'María José', lastName: 'García', phone: '099 876 5432' }],
    })
    expect(() => commercialRoute(state, create)).toThrow(/ya está registrada/)
  })

  it('protege cambios de inventario, evita repetir recepciones y retira alertas resueltas', async () => {
    const state = fixture()
    const movement = '/api/products/3/movements'
    expect(() => catalogRoute(state, request(movement, seller, 'POST', { quantity: 2 }))).toThrow(/gerente/)
    const receive = request(movement, manager, 'POST', { quantity: 2 }, 'demo-receipt-001')
    const updated = await response(catalogRoute(state, receive)).json()
    expect(updated).toMatchObject({ product: { stock: 6, status: 'available' } })
    expect(await response(catalogRoute(state, receive)).json()).toEqual(updated)
    expect(state.products[2].stock).toBe(6)
    expect(state.alerts.some(alert => alert.productId === 3)).toBe(false)

    const invalid = request('/api/products/3', manager, 'PATCH', {
      name: 'Cambio inválido', quantity: 2, image: 'data:image/png;base64,aGVsbG9oZWxsb2hlbGxv',
    })
    expect(() => catalogRoute(state, invalid)).toThrow(/PNG, JPEG o WebP/)
    expect(state.products[2]).toMatchObject({ name: 'Pulsera de perlas', stock: 6 })
  })
})
