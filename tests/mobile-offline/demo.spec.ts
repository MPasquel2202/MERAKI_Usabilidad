import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, resolve, sep } from 'node:path'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { emitAndroidEvent, installAndroidBridge } from '../mobile/bridge.js'

const origin = 'https://meraki-offline.test'
const product = 'Aretes de corazón'
const customer = 'Patricia Prueba Local'
const packagedAssets = process.env.MERAKI_OFFLINE_TEST_WEB_DIR
let bundle: string

test.beforeAll(async () => {
  if (packagedAssets) {
    bundle = resolve(packagedAssets)
    if (!existsSync(resolve(bundle, 'index.html'))) {
      throw new Error('MERAKI_OFFLINE_TEST_WEB_DIR debe contener el index.html empaquetado.')
    }
    return
  }
  test.setTimeout(120_000)
  bundle = mkdtempSync(resolve(tmpdir(), 'meraki-offline-'))
  execFileSync(process.execPath, [
    'node_modules/vite/bin/vite.js', 'build', '--mode', 'android',
    '--outDir', bundle, '--emptyOutDir',
  ], {
    env: { ...process.env, VITE_MERAKI_OFFLINE_DEMO: '1' },
    stdio: 'inherit',
    timeout: 100_000,
  })
})

test.afterAll(() => {
  if (!packagedAssets && bundle) rmSync(bundle, { recursive: true, force: true })
})

async function startOfflineDemo(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, offline: true, serviceWorkers: 'block',
  })
  const bridge = await installAndroidBridge(context, null)
  const denied: string[] = []
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    const pathname = decodeURIComponent(url.pathname)
    const path = resolve(bundle, `.${pathname}`)
    const localAsset = path.startsWith(`${bundle}${sep}`) || path === bundle
    if (url.origin !== origin || !localAsset || pathname === '/api' || pathname.startsWith('/api/')) {
      denied.push(url.href)
      await route.abort('internetdisconnected')
      return
    }
    const asset = extname(pathname) ? path : resolve(bundle, 'index.html')
    if (!existsSync(asset)) {
      denied.push(url.href)
      await route.abort('filenotfound')
      return
    }
    await route.fulfill({ path: asset })
  })
  const page = await context.newPage()
  await page.goto(`${origin}/login`)
  expect(await page.evaluate(() => navigator.onLine)).toBe(false)
  await expect(page.locator('html')).toHaveAttribute('data-platform', 'android')
  return { context, page, bridge, denied }
}

async function login(page: Page, role: 'gerente' | 'vendedor') {
  await page.getByLabel('Correo electrónico', { exact: true }).fill(`${role}@meraki.test`)
  await page.getByLabel('Contraseña', { exact: true }).fill('MerakiDemo2026!')
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Menú principal' })).toBeVisible()
}

test('registra cliente, venta y factura sin red y conserva las existencias al reabrir', async ({ browser }, testInfo) => {
  const { context, page, bridge, denied } = await startOfflineDemo(browser)
  try {
    await login(page, 'vendedor')
    const nav = page.getByRole('navigation', { name: 'Navegación móvil', exact: true })
    await nav.getByRole('link', { name: 'Inventario', exact: true }).click()
    await expect(page.getByText('BIS001 · 25 disponibles', { exact: true }).filter({ visible: true }).first()).toBeVisible()
    const openQuantity = page.getByRole('button', { name: `Agregar ${product}`, exact: true })
    const quantity = page.getByRole('dialog', { name: 'Agregar producto', exact: true })
    await openQuantity.click()
    await expect(quantity).toBeVisible()
    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 })
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
        .toBeLessThanOrEqual(1)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await emitAndroidEvent(page, 'backButton', { canGoBack: true })
    await expect(quantity).toBeHidden()
    await expect(page).toHaveURL(/\/inventario/)
    await openQuantity.click()
    const plus = quantity.getByRole('button', { name: 'Aumentar cantidad', exact: true })
    await plus.click()
    await plus.click()
    await quantity.getByRole('button', { name: 'Confirmar', exact: true }).click()
    await page.getByRole('link', { name: 'Ver carrito', exact: true }).click()
    const count = page.getByRole('spinbutton', { name: `Cantidad en carrito de ${product}`, exact: true })
    await expect(count).toHaveValue('3')

    await page.getByRole('link', { name: /Seleccionar cliente|Elegir cliente|Cambiar cliente/i })
      .or(page.getByRole('button', { name: /Seleccionar cliente|Elegir cliente|Cambiar cliente/i })).first().click()
    await page.getByRole('link', { name: 'Registrar nuevo cliente', exact: true })
      .or(page.getByRole('button', { name: 'Registrar nuevo cliente', exact: true })).click()
    await page.getByLabel('Cédula de identidad', { exact: true }).fill('9900130025')
    await page.getByLabel('Nombres', { exact: true }).fill('Patricia')
    await page.getByLabel('Apellidos', { exact: true }).fill('Prueba Local')
    await page.getByRole('button', { name: 'Guardar cliente', exact: true }).click()
    await expect(count).toHaveValue('3')
    await expect(page.getByText(customer, { exact: true }).first()).toBeVisible()

    await page.getByRole('button', { name: 'Tarjeta', exact: true }).click()
    await page.getByRole('checkbox', { name: 'Confirmar recepción del pago' }).check()
    await page.getByRole('button', { name: 'Confirmar venta', exact: true }).click()
    const invoiceHeading = page.getByRole('heading', { name: /^Factura \d/ })
    await expect(invoiceHeading).toBeVisible()
    const invoiceUrl = page.url()
    const invoiceNumber = (await invoiceHeading.innerText()).replace(/^Factura /, '')
    await expect(page.getByText(/12[,.]08/).first()).toBeVisible()
    await expect(page.getByText('Comprobante de demostración — sin validez tributaria', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Descargar PDF', exact: true }).click()
    await expect.poll(() => bridge.saved.length).toBe(1)
    expect(bridge.saved[0]).toMatchObject({ filename: `MERAKI-${invoiceNumber}.pdf`, contentType: 'application/pdf' })
    expect((await PDFDocument.load(Buffer.from(bridge.saved[0].base64, 'base64'))).getPageCount()).toBeGreaterThanOrEqual(1)
    await page.getByRole('button', { name: 'Compartir factura', exact: true }).click()
    await expect.poll(() => bridge.shared.length).toBe(1)
    await page.screenshot({ path: testInfo.outputPath('factura-offline.png'), fullPage: true })

    await page.reload()
    await expect(invoiceHeading).toHaveText(`Factura ${invoiceNumber}`)
    await nav.getByRole('link', { name: 'Inventario', exact: true }).click()
    await expect(page.getByText('BIS001 · 22 disponibles', { exact: true }).filter({ visible: true }).first()).toBeVisible()
    await page.goto(invoiceUrl)
    await expect(invoiceHeading).toHaveText(`Factura ${invoiceNumber}`)
    await nav.getByRole('link', { name: 'Clientes', exact: true }).click()
    await page.getByRole('searchbox', { name: 'Buscar por cédula o nombre' }).fill('Prueba Local')
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await expect(page.getByRole('heading', { name: customer, exact: true })).toBeVisible()
    await page.goto(`${origin}/reportes`)
    await expect(page.getByRole('heading', { name: 'Acceso restringido' })).toBeVisible()
    expect(bridge.requestAttempts).toEqual([])
    expect(denied).toEqual([])
  } finally {
    await context.close()
  }
})

test('permite reabastecer, resolver alertas y generar reportes de gerencia sin red', async ({ browser }) => {
  const { context, page, bridge, denied } = await startOfflineDemo(browser)
  try {
    await login(page, 'gerente')
    const notifications = page.getByRole('banner').getByRole('link', { name: /^Notificaciones/ })
    await notifications.click()
    const alert = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Pulsera de perlas', exact: true }) })
    await alert.getByRole('button', { name: 'Marcar como leída', exact: true }).click()
    await expect(alert.getByText('Leída', { exact: true })).toBeVisible()
    await alert.getByRole('link', { name: 'Reabastecer', exact: true }).click()
    await page.getByLabel('Cantidad recibida', { exact: true }).fill('12')
    await page.getByRole('button', { name: 'Guardar', exact: true }).click()
    await expect(page.getByText('Registro guardado. Existencias: 16 unidades.', { exact: true })).toBeVisible()
    await notifications.click()
    await expect(page.getByRole('heading', { name: 'Máscara de pestañas', exact: true })).toBeVisible()
    await expect(alert).toHaveCount(0)

    const nav = page.getByRole('navigation', { name: 'Navegación móvil', exact: true })
    await nav.getByRole('button', { name: /^Más(?: |$)/ }).click()
    await page.getByRole('dialog', { name: 'Más opciones' }).getByRole('link', { name: 'Reportes y estadísticas', exact: true }).click()
    await expect(page.getByRole('heading', { name: /Reportes/ })).toBeVisible()
    await page.getByRole('button', { name: 'Exportar reporte PDF', exact: true }).click()
    await expect.poll(() => bridge.saved.length).toBe(1)
    expect(bridge.saved[0].contentType).toBe('application/pdf')
    expect((await PDFDocument.load(Buffer.from(bridge.saved[0].base64, 'base64'))).getPageCount()).toBeGreaterThanOrEqual(1)
    expect(bridge.requestAttempts).toEqual([])
    expect(denied).toEqual([])
  } finally {
    await context.close()
  }
})
