import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const demoPassword = 'MerakiDemo2026!'
const saleItems = [
  { name: 'Aretes de corazón', quantity: '2' },
  { name: 'Labial mate', quantity: '1' },
]

async function login(page: Page, role: 'gerente' | 'vendedor' | 'cajero') {
  await page.goto('/login')
  await page.getByLabel('Correo electrónico', { exact: true }).fill(`${role}@meraki.test`)
  await page.getByLabel('Contraseña', { exact: true }).fill(demoPassword)
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'Menú principal' })).toBeVisible()
}

async function checkOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() => {
    const root = document.documentElement
    return root.scrollWidth - root.clientWidth
  })).toBeLessThanOrEqual(1)
}

async function capture(page: Page, path: string) {
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({
    path,
    fullPage: true,
    style: '.app-shell { position: relative } .bottom-nav { position: absolute }',
  })
}

test('registra la venta, conserva el carrito al redimensionar y descarga la factura', async ({ page }, testInfo) => {
  const viewport = page.viewportSize()
  if (!viewport) throw new Error('No hay viewport configurado')
  const role = viewport.width === 360 ? 'vendedor' : viewport.width === 390 ? 'cajero' : 'gerente'
  if (viewport.width === 1440) {
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }))
  }
  await login(page, role)
  await checkOverflow(page)
  await capture(page, testInfo.outputPath('menu.png'))
  await page.getByRole('navigation', { name: /^Navegación (principal|móvil)$/ })
    .getByRole('link', { name: 'Nueva venta', exact: true }).click()
  await expect(page).toHaveURL(/\/ventas\/nueva$/)
  const nextCustomer = page.getByRole('button', { name: 'Continuar con el cliente' })
  await expect(nextCustomer).toBeDisabled()
  const unavailable = page.getByRole('article', { name: 'Máscara de pestañas', exact: true })
  await expect(unavailable.getByText('Agotado', { exact: true })).toBeVisible()
  await expect(unavailable.getByRole('button', { name: 'Agregar al carrito' })).toHaveCount(0)

  for (const item of saleItems) {
    const card = page.getByRole('article', { name: item.name, exact: true })
    await card.getByLabel(`Cantidad de ${item.name}`, { exact: true }).fill(item.quantity)
    await card.getByRole('button', { name: 'Agregar al carrito' }).click()
  }

  await checkOverflow(page)
  await page.setViewportSize({ ...viewport, width: viewport.width < 768 ? 1440 : 390 })
  await checkOverflow(page)
  await expect(page.getByText(/13[,.]23/).first()).toBeVisible()
  await page.setViewportSize(viewport)
  await checkOverflow(page)
  await capture(page, testInfo.outputPath('carrito.png'))

  await nextCustomer.click()
  const customerId = `990001${String(viewport.width).padStart(4, '0')}`
  await page.getByLabel('Buscar por cédula', { exact: true }).fill(customerId)
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page.getByText(/No encontramos un cliente con esa cédula/)).toBeVisible()
  await expect(page.getByLabel('Cédula de identidad', { exact: true })).toHaveValue(customerId)
  await page.getByLabel('Nombres', { exact: true }).fill('Cliente')
  await page.getByLabel('Apellidos', { exact: true }).fill('Pruebas Meraki')
  await page.getByRole('button', { name: 'Guardar cliente', exact: true }).click()
  await expect(page.getByText('Cliente Pruebas Meraki', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Regresar', exact: true }).click()
  await expect(page.getByRole('spinbutton', { name: 'Cantidad en carrito de Aretes de corazón', exact: true })).toHaveValue('2')
  await nextCustomer.click()
  await expect(page.getByText('Cliente Pruebas Meraki', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()

  await page.getByRole('button', { name: 'Efectivo', exact: true }).click()
  await page.getByLabel('Valor recibido', { exact: true }).fill('20')
  await expect(page.getByText(/6[,.]77/).first()).toBeVisible()
  await checkOverflow(page)
  await page.getByRole('checkbox', { name: 'Confirmar recepción del pago' }).check()

  const recoverConfirmation = viewport.width === 390
  let originalConfirmation: { invoiceId: number } | undefined
  let confirmations = 0
  if (recoverConfirmation) {
    await page.route('**/api/sales/confirm', async (route) => {
      confirmations++
      const response = await route.fetch()
      if (response.ok()) originalConfirmation = await response.json()
      await route.abort('connectionreset')
    })
  }
  await page.getByRole('button', { name: 'Generar factura', exact: true }).click()
  if (recoverConfirmation) {
    await page.getByRole('button', { name: 'Comprobar confirmación', exact: true }).click()
  }
  await expect(page).toHaveURL(/\/facturas\/[^/]+$/)
  if (recoverConfirmation) {
    expect(originalConfirmation?.invoiceId).toBeDefined()
    expect(page.url()).toMatch(new RegExp(`/facturas/${originalConfirmation?.invoiceId}$`))
    expect(confirmations).toBe(1)
  }
  await expect(page.getByRole('heading', { name: 'Venta confirmada' })).toBeVisible()
  await expect(page.getByText('Comprobante de demostración — sin validez tributaria', { exact: true })).toBeVisible()

  const downloadButton = page.getByRole('button', { name: 'Descargar PDF', exact: true })
  if (viewport.width === 1440) {
    const pdfRoute = '**/api/invoices/*/pdf'
    const invoiceUrl = page.url()
    await page.route(pdfRoute, (route) => route.fulfill({ status: 503, body: '' }), { times: 1 })
    await downloadButton.click()
    await expect(page.getByRole('alert')).toHaveText('No se pudo descargar el PDF. Puedes volver a intentarlo.')
    await expect(page).toHaveURL(invoiceUrl)
  }

  const downloadPromise = page.waitForEvent('download')
  await downloadButton.click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i)
  const path = testInfo.outputPath(download.suggestedFilename())
  await download.saveAs(path)
  const pdf = await readFile(path)
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  expect(pdf.length).toBeGreaterThan(1000)
  await checkOverflow(page)
  await capture(page, testInfo.outputPath('factura.png'))

  if (viewport.width === 1440) {
    await page.getByRole('button', { name: 'Compartir factura', exact: true }).click()
    await expect(page.getByText(/Este navegador no comparte archivos.*Descarga el PDF/)).toBeVisible()
  }
})

test('informa credenciales inválidas, admite acceso por teclado y cierra la sesión', async ({ page }) => {
  await page.goto('/login')
  const email = page.getByLabel('Correo electrónico', { exact: true })
  await expect(email).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(email).toBeFocused()
  await page.keyboard.type('vendedor@meraki.test')
  await page.keyboard.press('Tab')
  const password = page.getByLabel('Contraseña', { exact: true })
  await expect(password).toBeFocused()
  await page.keyboard.type('incorrecta')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page).toHaveURL(/\/login$/)

  await password.fill(demoPassword)
  await password.press('Enter')
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'Menú principal' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Reportes', exact: true })).toHaveCount(0)
  await page.goto('/reportes')
  await expect(page.getByRole('heading', { name: 'Acceso restringido' })).toBeVisible()
  await page.getByRole('button', { name: /^Perfil de .+, Vendedor$/ }).click()
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).last().click()
  await expect(page).toHaveURL(/\/login$/)
  expect((await page.request.get('/api/auth/me')).status()).toBe(401)
})

test('combina una búsqueda de inventario con el filtro de categoría', async ({ page }, testInfo) => {
  await login(page, 'gerente')
  await page.goto('/inventario')
  await expect(page.getByRole('heading', { name: 'Inventario de productos' })).toBeVisible()

  const search = page.getByLabel('Buscar productos', { exact: true })
  await search.fill('003')
  await expect(page.getByRole('heading', { name: '2 productos', exact: true })).toBeVisible()
  await expect(page.getByText('Pulsera de perlas', { exact: true }).filter({ visible: true })).toBeVisible()
  await expect(page.getByText('Máscara de pestañas', { exact: true }).filter({ visible: true })).toBeVisible()

  await page.getByRole('combobox', { name: 'Categoría', exact: true }).selectOption({ label: 'Bisutería' })
  await expect(page.getByRole('heading', { name: '1 producto', exact: true })).toBeVisible()
  await expect(page.getByText('Pulsera de perlas', { exact: true }).filter({ visible: true })).toBeVisible()
  await expect(page.getByText('Máscara de pestañas', { exact: true }).filter({ visible: true })).toHaveCount(0)
  await checkOverflow(page)
  await capture(page, testInfo.outputPath('inventario.png'))
})

test('registra una recepción de mercadería y resuelve la alerta de existencias bajas', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'escritorio-1440', 'La recepción modifica la misma pulsera en una base aislada compartida')
  await login(page, 'gerente')
  await page.goto('/notificaciones')
  await expect(page.getByRole('heading', { name: 'Alertas y notificaciones' })).toBeVisible()
  await expect(page.getByText('Pulsera de perlas', { exact: true }).filter({ visible: true })).toBeVisible()
  await page.goto('/inventario/mercaderia')

  const findProduct = page.getByLabel('Buscar producto existente', { exact: true })
  await findProduct.fill('BIS003')
  await findProduct.press('Enter')
  await page.getByRole('button', { name: /Pulsera de perlas/ }).click()
  await page.getByLabel('Cantidad recibida', { exact: true }).fill('12')
  await page.getByRole('button', { name: 'Guardar registro', exact: true }).click()
  await expect(page.getByText('Registro guardado. Existencias: 16 unidades.', { exact: true })).toBeVisible()

  await page.goto('/notificaciones')
  await expect(page.getByText('Máscara de pestañas', { exact: true }).filter({ visible: true })).toBeVisible()
  await expect(page.getByText('Pulsera de perlas', { exact: true }).filter({ visible: true })).toHaveCount(0)
})

test('filtra el historial y descarga el reporte diario en CSV', async ({ page }, testInfo) => {
  await login(page, 'gerente')
  await page.goto('/historial')
  await expect(page.getByRole('heading', { name: 'Historial de ventas' })).toBeVisible()
  const filtered = page.waitForResponse(response => response.url().includes('/api/sales?method=cash'))
  await page.getByRole('combobox', { name: 'Método de pago', exact: true }).selectOption('cash')
  expect((await filtered).ok()).toBe(true)
  const sales = page.getByRole('region', { name: 'Ventas registradas' })
  await expect(sales.getByText('Efectivo', { exact: true }).filter({ visible: true }).first()).toBeVisible()
  await expect(sales.getByText('Tarjeta', { exact: true }).filter({ visible: true })).toHaveCount(0)
  await checkOverflow(page)

  await page.goto('/reportes')
  await expect(page.getByRole('heading', { name: 'Reportes del gerente' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hoy', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: 'Ventas por hora' })).toBeVisible()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar CSV', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.csv$/i)
  const csv = await readFile(await download.path(), 'utf8')
  expect(csv).toContain('"Sección","Indicador","Valor"')
  expect(csv).toContain('"Ventas por periodo"')
  await checkOverflow(page)
  await capture(page, testInfo.outputPath('reportes.png'))
})
