import type {Category, Product} from '../catalog/model.js'

export type {Category, Product}

export interface Customer {
  id: number
  identification: string
  firstName: string
  lastName: string
  phone: string
  email: string
  address: string
}

export interface CartLine {
  product: Product
  quantity: number
}

export interface Totals {
  subtotalCents: number
  taxCents: number
  totalCents: number
}

export type Method = 'cash' | 'card' | 'transfer'

export interface Confirmation {
  saleId: number
  invoiceId: number
}

export interface ConfirmationRequest {
  customerId: number
  lines: {productId: number; quantity: number; expectedPriceCents: number}[]
  expectedTaxRateBps: number
  method: Method
  receivedCents?: number
  paymentConfirmed: true
  idempotencyKey: string
}

export interface InvoiceLine {
  code: string
  name: string
  quantity: number
  unitPriceCents: number
  lineSubtotalCents: number
}

export interface Invoice extends Totals {
  id: number
  saleId: number
  number: string
  date: string
  customer: Customer
  lines: InvoiceLine[]
  method: Method
  receivedCents: number | null
  changeCents: number | null
  status: 'SIMULADO'
}

export const methods: {value: Method; label: string}[] = [
  {value: 'cash', label: 'Efectivo'},
  {value: 'card', label: 'Tarjeta'},
  {value: 'transfer', label: 'Transferencia'},
]
export const taxRateBps = 1500
export const maxUnitsPerLine = 10_000
export const maxLines = 100
export const maxReceivedCents = 2_000_000_000_000

export function addCartProduct(lines: CartLine[], product: Product, quantity: number) {
  const existing = lines.find(line => line.product.id === product.id)
  if (!existing && lines.length >= maxLines) {
    return {error: `Agrega hasta ${maxLines} productos distintos por venta.`} as const
  }
  const total = quantity + (existing?.quantity ?? 0)
  if (!Number.isInteger(quantity) || quantity < 1 || total > Math.min(product.stock, maxUnitsPerLine)) {
    return {error: 'Revisa las existencias disponibles para ese producto.'} as const
  }
  return {
    quantity: total,
    lines: existing
      ? lines.map(line => line.product.id === product.id ? {product, quantity: total} : line)
      : [...lines, {product, quantity}],
  }
}

export function calculateTotals(lines: CartLine[]): Totals {
  const subtotalCents = lines.reduce((sum, line) => sum + line.product.priceCents * line.quantity, 0)
  const taxCents = Number((BigInt(subtotalCents) * BigInt(taxRateBps) + 5000n) / 10000n)
  return {subtotalCents, taxCents, totalCents: subtotalCents + taxCents}
}

export function parseCash(value: string) {
  if (!/^\d{1,11}(?:[.,]\d{1,2})?$/.test(value.trim())) return null
  const [dollars, cents = ''] = value.trim().split(/[.,]/)
  const result = Number(dollars) * 100 + Number(cents.padEnd(2, '0'))
  return result <= maxReceivedCents ? result : null
}

export function customerName(customer: Customer) {
  return [customer.firstName, customer.lastName].join(' ')
}

const pendingSales = new Map<number, {key: string; payload: ConfirmationRequest | null}>()
const storageKey = (userId: number) => `meraki.sale-confirmation.${userId}`

export function readPendingSale(userId: number) {
  const fallback = pendingSales.get(userId)?.key ?? null
  try {
    return sessionStorage.getItem(storageKey(userId)) ?? fallback
  } catch {
    return fallback
  }
}

export function readPendingPayload(userId: number, key: string) {
  const sale = pendingSales.get(userId)
  return sale?.key === key ? sale.payload : null
}

export function savePendingSale(userId: number, key: string | null, payload: ConfirmationRequest | null = null) {
  if (key) pendingSales.set(userId, {key, payload})
  else pendingSales.delete(userId)
  try {
    if (key) sessionStorage.setItem(storageKey(userId), key)
    else sessionStorage.removeItem(storageKey(userId))
  } catch {
    // Keep recovery available until reload even if the browser forbids storage.
  }
}
