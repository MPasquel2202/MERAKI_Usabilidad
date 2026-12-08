import { describe, expect, it } from 'vitest'
import { calculateTotals, parseCash, type CartLine } from '../client/src/features/sales/model.ts'
import { saleTotals } from '../server/src/commercial-sales.ts'
import { commercialDate, commercialDayStart, daySchema } from '../server/src/commercial-time.ts'

function cartLine(priceCents: number, quantity: number): CartLine {
  return {
    product: {
      id: 1, code: 'PRB001', name: 'Producto de prueba', categoryId: 1, category: 'Bisutería',
      subcategoryId: 1, subcategory: 'Aretes', description: '', imageUrl: null,
      priceCents, stock: quantity, minStock: 0, status: 'available',
    },
    quantity,
  }
}

describe('Importes', () => {
  it('redondea el IVA una vez por venta, con coincidencia entre revisión y servidor', () => {
    const review = calculateTotals([cartLine(350, 2), cartLine(450, 1)])
    expect(review).toMatchObject({ subtotalCents: 1150, taxCents: 173, totalCents: 1323 })
    expect(saleTotals(1150)).toMatchObject(review)
    expect(saleTotals(10)).toMatchObject({ taxCents: 2, totalCents: 12 })
    expect(saleTotals(9)).toMatchObject({ taxCents: 1, totalCents: 10 })
  })

  it('interpreta efectivo con coma o punto y rechaza formatos ambiguos', () => {
    expect(parseCash(' 20,05 ')).toBe(2005)
    expect(parseCash('20.5')).toBe(2050)
    expect(parseCash('20')).toBe(2000)
    for (const invalid of ['1.200,00', '2,005', '2e3', '-1', '']) expect(parseCash(invalid)).toBeNull()
  })
})

describe('Fecha comercial', () => {
  it('usa medianoche de Ecuador continental para los límites del día', () => {
    expect(commercialDate(new Date('2024-03-01T04:59:59.999Z'))).toBe('2024-02-29')
    expect(commercialDate(new Date('2024-03-01T05:00:00.000Z'))).toBe('2024-03-01')
    expect(commercialDayStart('2024-03-01').toISOString()).toBe('2024-03-01T05:00:00.000Z')
    expect(daySchema.safeParse('2024-02-29').success).toBe(true)
    expect(daySchema.safeParse('2025-02-29').success).toBe(false)
  })
})
