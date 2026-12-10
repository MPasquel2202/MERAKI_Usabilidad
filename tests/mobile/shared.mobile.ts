import { expect, test, type APIResponse, type Page } from '@playwright/test'
import { androidBundleOrigin, desktopOrigin } from '../../playwright.mobile.config.js'
import { emitAndroidEvent, installAndroidBridge } from './bridge.js'

const productName = 'Aretes de corazón'
const identification = '9900130025'
const customerName = 'Prueba Sincronización Android'
type Confirmation = { invoiceId: number; number: string; subtotalCents: number; taxCents: number; totalCents: number }

async function login(page: Page, origin: string, role: 'gerente' | 'vendedor' | 'cajero') {
  await page.goto(`${origin}/login`)
  await page.getByLabel('Correo electrónico', { exact: true }).fill(`${role}@meraki.test`)
  await page.getByLabel('Contraseña', { exact: true }).fill('MerakiDemo2026!')
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Menú principal' })).toBeVisible()
}

async function result<T>(response: APIResponse) {
  expect(response.ok()).toBe(true)
  return await response.json() as T
}

async function checkOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
}

async function desktopStock(page: Page, stock: number) {
  await page.goto(`${desktopOrigin}/inventario?q=BIS001`)
  const row = page.getByRole('row').filter({ hasText: productName })
  await expect(row.getByRole('cell', { name: String(stock), exact: true })).toBeVisible()
}

async function saveProductFromDesktop(page: Page) {
  await page.goto(`${desktopOrigin}/ventas/nueva`)
  const product = page.getByRole('article', { name: productName, exact: true })
  await product.getByRole('button', { name: 'Agregar al carrito', exact: true }).click()
  await page.getByRole('button', { name: 'Continuar con el cliente' }).click()
  await page.getByLabel('Buscar por cédula', { exact: true }).fill(identification)
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page.getByText(customerName, { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Seleccionar cliente', exact: true }).click()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByRole('button', { name: 'Tarjeta', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Confirmar recepción del pago' }).check()
  const response = page.waitForResponse(value => value.url().endsWith('/api/sales/confirm'))
  await page.getByRole('button', { name: 'Generar factura', exact: true }).click()
  const pcSale = await (await response).json() as Confirmation
  await expect(page.getByRole('heading', { name: `Factura ${pcSale.number}` })).toBeVisible()
  return pcSale
}

test('ventas y cliente se comparten entre el paquete Android y PC, incluida recuperación', async ({ browser }, testInfo) => {
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  try {
    const bridge = await installAndroidBridge(mobileContext, desktopOrigin)
    const mobile = await mobileContext.newPage()
    const desktop = await desktopContext.newPage()

    // Las solicitudes de JavaScript de la página no pueden saltarse el puente emulado.
    const directRequests: string[] = []
    mobile.on('request', request => {
      if (new URL(request.url()).pathname.startsWith('/api/')) directRequests.push(request.url())
    })

    await login(mobile, androidBundleOrigin, 'vendedor')
    await login(desktop, desktopOrigin, 'gerente')
    await expect(mobile.locator('html')).toHaveAttribute('data-platform', 'android')
    await expect(desktop.locator('html')).not.toHaveAttribute('data-platform', 'android')
    await desktopStock(desktop, 25)
    const initialReport = await result<{ transactions: number; units: number; salesCents: number }>(
      await desktopContext.request.get(`${desktopOrigin}/api/reports`),
    )

    const mobileNav = mobile.getByRole('navigation', { name: 'Navegación móvil', exact: true })
    await mobileNav.getByRole('link', { name: 'Inventario', exact: true }).click()
    await expect(mobile.getByText('BIS001 · 25 disponibles', { exact: true }).filter({ visible: true }).first()).toBeVisible()
    const openQuantity = mobile.getByRole('button', { name: `Agregar ${productName}`, exact: true })
    const quantitySheet = mobile.getByRole('dialog', { name: 'Agregar producto', exact: true })
    await mobile.getByRole('button', { name: 'Agregar Pulsera de perlas', exact: true }).click()
    const limitedPlus = quantitySheet.getByRole('button', { name: 'Aumentar cantidad', exact: true })
    for (let quantity = 1; quantity < 4; quantity++) await limitedPlus.click()
    await expect(limitedPlus).toBeDisabled()
    await quantitySheet.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await expect(quantitySheet).toBeHidden()
    await openQuantity.click()
    await expect(quantitySheet).toBeVisible()
    const subtract = quantitySheet.getByRole('button', { name: 'Reducir cantidad', exact: true })
    const plus = quantitySheet.getByRole('button', { name: 'Aumentar cantidad', exact: true })
    await expect(subtract).toBeDisabled()

    for (const width of [320, 360, 390, 430]) {
      await mobile.setViewportSize({ width, height: 844 })
      await checkOverflow(mobile)
    }
    await mobile.setViewportSize({ width: 390, height: 844 })
    await mobile.screenshot({ path: testInfo.outputPath('selector-cantidad.png') })

    await emitAndroidEvent(mobile, 'backButton', { canGoBack: true })
    await expect(quantitySheet).toBeHidden()
    await expect(mobile).toHaveURL(/\/inventario/)
    await openQuantity.click()
    await plus.click()
    await plus.click()
    await quantitySheet.getByRole('button', { name: 'Confirmar', exact: true }).click()
    await mobile.getByRole('link', { name: 'Ver carrito', exact: true }).click()
    await expect(mobile.getByRole('heading', { name: 'Registro de ventas', exact: true })).toBeVisible()
    const cartUnits = mobile.getByRole('spinbutton', { name: `Cantidad en carrito de ${productName}`, exact: true })
    await expect(cartUnits).toHaveValue('3')
    await checkOverflow(mobile)

    // El alta se abre desde la venta para conservar selección y carrito.
    const chooseCustomer = mobile.getByRole('link', { name: /Seleccionar cliente|Elegir cliente|Cambiar cliente/i })
      .or(mobile.getByRole('button', { name: /Seleccionar cliente|Elegir cliente|Cambiar cliente/i }))
    await chooseCustomer.first().click()
    await mobile.getByRole('link', { name: 'Registrar nuevo cliente', exact: true })
      .or(mobile.getByRole('button', { name: 'Registrar nuevo cliente', exact: true })).click()
    await mobile.getByLabel('Cédula de identidad', { exact: true }).fill(identification)
    await mobile.getByLabel('Nombres', { exact: true }).fill('Prueba Sincronización')
    await mobile.getByLabel('Apellidos', { exact: true }).fill('Android')
    await mobile.getByRole('button', { name: 'Guardar cliente', exact: true }).click()
    await expect(mobile).toHaveURL(/\/ventas\/nueva/)
    await expect(cartUnits).toHaveValue('3')
    await expect(mobile.getByText(customerName, { exact: true }).first()).toBeVisible()

    const customerOnPc = await result<{ customer: { identification: string; firstName: string } }>(
      await desktopContext.request.get(`${desktopOrigin}/api/customers?identification=${identification}`),
    )
    expect(customerOnPc.customer).toMatchObject({ identification, firstName: 'Prueba Sincronización' })

    await mobile.getByRole('button', { name: 'Tarjeta', exact: true }).click()
    await mobile.getByRole('checkbox', { name: 'Confirmar recepción del pago' }).check()
    const submit = mobile.getByRole('button', { name: 'Confirmar venta', exact: true })
    const recover = mobile.getByRole('button', { name: 'Comprobar confirmación', exact: true })
    bridge.failNextSale('before')
    await submit.click()
    await expect(recover).toBeVisible()
    await expect(mobile.getByRole('heading', { name: 'Venta confirmada' })).toHaveCount(0)
    await desktopStock(desktop, 25)

    bridge.failNextSale('after')
    await recover.click()
    await expect(recover).toBeVisible()
    await expect(mobile.getByRole('heading', { name: 'Venta confirmada' })).toHaveCount(0)
    await desktopStock(desktop, 22)
    await recover.click()

    const confirmed = bridge.fetched.filter(call => call.path === '/api/sales/confirm' && call.method === 'POST')
    expect(confirmed).toHaveLength(1)
    const mobileSale = confirmed[0].data as Confirmation
    expect(mobileSale).toMatchObject({ subtotalCents: 1050, taxCents: 158, totalCents: 1208 })
    await expect(mobile.getByRole('heading', { name: `Factura ${mobileSale.number}` })).toBeVisible()
    await expect(mobile.getByText('Comprobante de demostración — sin validez tributaria', { exact: true })).toBeVisible()

    const duplicate = await result<Confirmation>(await mobileContext.request.post(`${desktopOrigin}/api/sales/confirm`, {
      headers: { 'Content-Type': 'application/json' },
      data: confirmed[0].requestBody,
    }))
    expect(duplicate).toEqual(mobileSale)
    await desktopStock(desktop, 22)

    await desktop.goto(`${desktopOrigin}/historial?q=${mobileSale.number}`)
    await expect(desktop.getByRole('row').filter({ hasText: mobileSale.number })).toContainText(customerName)
    await desktop.goto(`${desktopOrigin}/facturas/${mobileSale.invoiceId}`)
    await expect(desktop.getByRole('heading', { name: `Factura ${mobileSale.number}` })).toBeVisible()
    await expect(desktop.getByText(/12[,.]08/).first()).toBeVisible()
    const desktopDownload = await desktopContext.request.get(`${desktopOrigin}/api/invoices/${mobileSale.invoiceId}/pdf`)
    expect(desktopDownload.headers()['content-type']).toContain('application/pdf')
    expect((await desktopDownload.body()).subarray(0, 5).toString()).toBe('%PDF-')
    await desktopDownload.dispose()

    await mobile.getByRole('button', { name: 'Descargar PDF', exact: true }).click()
    await expect.poll(() => bridge.saved.length).toBe(1)
    expect(bridge.saved[0]).toMatchObject({ filename: `MERAKI-${mobileSale.number}.pdf`, contentType: 'application/pdf' })
    expect(Buffer.from(bridge.saved[0].base64, 'base64').subarray(0, 5).toString()).toBe('%PDF-')
    await mobile.getByRole('button', { name: 'Compartir factura', exact: true }).click()
    await expect.poll(() => bridge.shared.length).toBe(1)
    expect(bridge.shared[0][0]).toContain(`${mobileSale.number}.pdf`)
    await mobile.screenshot({ path: testInfo.outputPath('factura-android.png'), fullPage: true })

    const desktopSale = await saveProductFromDesktop(desktop)
    expect(desktopSale).toMatchObject({ subtotalCents: 350, taxCents: 53, totalCents: 403 })
    expect(desktopSale.number).not.toBe(mobileSale.number)
    await mobileNav.getByRole('link', { name: 'Inventario', exact: true }).click()
    await emitAndroidEvent(mobile, 'resume')
    await expect(mobile.getByText('BIS001 · 21 disponibles', { exact: true }).filter({ visible: true }).first()).toBeVisible()
    const finalReport = await result<{ transactions: number; units: number; salesCents: number }>(
      await desktopContext.request.get(`${desktopOrigin}/api/reports`),
    )
    expect(finalReport.transactions).toBe(initialReport.transactions + 2)
    expect(finalReport.units).toBe(initialReport.units + 4)
    expect(finalReport.salesCents).toBe(initialReport.salesCents + mobileSale.totalCents + desktopSale.totalCents)

    await mobileNav.getByRole('link', { name: 'Clientes', exact: true }).click()
    await mobile.getByRole('searchbox', { name: 'Buscar por cédula o nombre' }).fill('sincronizacion android')
    await mobile.getByRole('button', { name: 'Buscar', exact: true }).click()
    await expect(mobile.getByRole('heading', { name: customerName, exact: true })).toBeVisible()
    expect(directRequests).toEqual([])
  } finally {
    await mobileContext.close()
    await desktopContext.close()
  }
})

test('el paquete Android impide acciones de gerente en los roles operativos', async ({ browser }) => {
  for (const role of ['vendedor', 'cajero'] as const) {
    const context = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true })
    try {
      await installAndroidBridge(context, desktopOrigin)
      const page = await context.newPage()
      await login(page, androidBundleOrigin, role)
      const nav = page.getByRole('navigation', { name: 'Navegación móvil', exact: true })
      await nav.getByRole('button', { name: /^Más(?: |$)/ }).click()
      await expect(page.getByRole('heading', { name: 'Más opciones' })).toBeVisible()
      await expect(page.getByRole('link', { name: 'Reportes', exact: true })).toHaveCount(0)
      await expect(page.getByRole('link', { name: 'Historial', exact: true })).toHaveCount(0)
      await expect(page.getByRole('link', { name: 'Mercadería', exact: true })).toHaveCount(0)
      await emitAndroidEvent(page, 'backButton', { canGoBack: true })
      await expect(page.getByRole('heading', { name: 'Más opciones' })).toBeHidden()
      await page.goto(`${androidBundleOrigin}/reportes`)
      await expect(page.getByRole('heading', { name: 'Acceso restringido' })).toBeVisible()
      expect((await context.request.get(`${desktopOrigin}/api/reports`)).status()).toBe(403)
      expect((await context.request.get(`${desktopOrigin}/api/sales`)).status()).toBe(403)
      expect((await context.request.post(`${desktopOrigin}/api/products/1/movements`, { data: { quantity: 10 } })).status()).toBe(403)
    } finally {
      await context.close()
    }
  }
})

test('recepción de mercadería, lectura de alerta y reporte se reflejan en ambas interfaces', async ({ browser }) => {
  const androidContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const pcContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  try {
    const bridge = await installAndroidBridge(androidContext, desktopOrigin)
    const phone = await androidContext.newPage()
    const pc = await pcContext.newPage()
    await login(phone, androidBundleOrigin, 'gerente')
    await login(pc, desktopOrigin, 'gerente')
    const notifications = phone.getByRole('banner').getByRole('link', { name: /^Notificaciones/ })
    await notifications.click()
    const alertOnPhone = phone.getByRole('listitem').filter({ has: phone.getByRole('heading', { name: 'Pulsera de perlas', exact: true }) })
    await alertOnPhone.getByRole('button', { name: 'Marcar como leída', exact: true }).click()
    await expect(alertOnPhone.getByText('Leída', { exact: true })).toBeVisible()

    await pc.goto(`${desktopOrigin}/notificaciones`)
    const alertOnPc = pc.getByRole('listitem').filter({ has: pc.getByRole('heading', { name: 'Pulsera de perlas', exact: true }) })
    await expect(alertOnPc.getByText('Leída', { exact: true })).toBeVisible()
    await alertOnPhone.getByRole('link', { name: 'Reabastecer', exact: true }).click()
    await phone.getByLabel('Cantidad recibida', { exact: true }).fill('12')
    await phone.getByRole('button', { name: 'Guardar', exact: true }).click()
    await expect(phone.getByText('Registro guardado. Existencias: 16 unidades.', { exact: true })).toBeVisible()

    await pc.goto(`${desktopOrigin}/inventario?q=BIS003`)
    const row = pc.getByRole('row').filter({ hasText: 'Pulsera de perlas' })
    await expect(row.getByRole('cell', { name: '16', exact: true })).toBeVisible()
    await notifications.click()
    await expect(phone.getByRole('heading', { name: 'Máscara de pestañas', exact: true })).toBeVisible()
    await expect(alertOnPhone).toHaveCount(0)

    await phone.getByRole('navigation', { name: 'Navegación móvil' }).getByRole('button', { name: /^Más(?: |$)/ }).click()
    await phone.getByRole('dialog', { name: 'Más opciones' }).getByRole('link', { name: 'Reportes y estadísticas', exact: true }).click()
    await expect(phone.getByRole('heading', { name: /Reportes/ })).toBeVisible()
    await phone.getByRole('button', { name: 'Exportar reporte PDF', exact: true }).click()
    await expect.poll(() => bridge.saved.length).toBe(1)
    expect(bridge.saved[0]).toMatchObject({ contentType: 'application/pdf' })
    expect(Buffer.from(bridge.saved[0].base64, 'base64').subarray(0, 5).toString()).toBe('%PDF-')
  } finally {
    await androidContext.close()
    await pcContext.close()
  }
})
