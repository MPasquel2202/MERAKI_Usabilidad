import type { BrowserContext, Page } from '@playwright/test'

type RequestOptions = {
  path: string
  method: string
  data?: string
  headers?: Record<string, string>
  binary: boolean
}
type SavedFile = { filename: string; contentType: string; base64: string }
type NativeMethod = { plugin: string; method: string; options?: unknown }
type MobileEvent = 'backButton' | 'resume' | 'appStateChange'

export async function installAndroidBridge(context: BrowserContext, origin: string | null) {
  const saved: SavedFile[] = []
  const shared: string[][] = []
  const requestAttempts: string[] = []
  const fetched: { path: string; method: string; status: number; data?: unknown; requestBody?: string }[] = []
  let nextSaleNetworkFailure: 'before' | 'after' | undefined

  await context.exposeBinding('merakiNativeCall', async (_source, call: NativeMethod) => {
    if (call.plugin === 'MerakiNative' && call.method === 'request') {
      const options = call.options as RequestOptions
      requestAttempts.push(options.path)
      if (origin === null) throw new Error('El puente no tiene conexión con un servidor.')
      if (!options.path.startsWith('/api/') || new URL(options.path, origin).origin !== origin) {
        throw new Error('Ruta API no permitida en la prueba.')
      }
      const sale = options.path === '/api/sales/confirm' && options.method === 'POST'
      const failure = sale ? nextSaleNetworkFailure : undefined
      if (sale) nextSaleNetworkFailure = undefined
      if (failure === 'before') throw new Error('Red interrumpida en el puente de prueba.')

      const response = await context.request.fetch(new URL(options.path, origin).href, {
        method: options.method,
        headers: options.headers,
        data: options.data,
        maxRedirects: 0,
      })
      try {
        const status = response.status()
        const contentType = response.headers()['content-type']
        const body = await response.body()
        const data = options.binary && response.ok() ? body.toString('base64')
          : contentType?.includes('application/json') ? JSON.parse(body.toString('utf8')) : undefined
        fetched.push({ path: options.path, method: options.method, status, data, requestBody: options.data })
        if (failure === 'after') throw new Error('Respuesta de venta interrumpida después de guardar.')
        return { status, contentType, data }
      } finally {
        await response.dispose()
      }
    }

    if (call.plugin === 'MerakiNative' && call.method === 'saveFile') {
      saved.push(call.options as SavedFile)
      return { saved: true }
    }
    if (call.plugin === 'Filesystem' && call.method === 'writeFile') {
      const { path } = call.options as { path: string }
      return { uri: `file:///data/user/0/ec.edu.espe.meraki.comercial/cache/${path}` }
    }
    if (call.plugin === 'Share' && call.method === 'canShare') return { value: true }
    if (call.plugin === 'Share' && call.method === 'share') {
      shared.push((call.options as { files: string[] }).files)
      return { activityType: 'test' }
    }
    if (call.plugin === 'App' && call.method === 'getState') return { isActive: true }
    if (call.plugin === 'App' && ['minimizeApp', 'toggleBackButtonHandler'].includes(call.method)) return
    throw new Error(`Método de prueba inesperado: ${call.plugin}.${call.method}`)
  })

  await context.addInitScript(() => {
    const plugins = {
      MerakiNative: ['request', 'saveFile'],
      Filesystem: ['writeFile'],
      Share: ['share', 'canShare'],
      App: ['getState', 'minimizeApp', 'toggleBackButtonHandler'],
    }
    const callbacks = new Map<string, { eventName: string; callback: (arg: unknown) => void }>()
    let callbackCounter = 0
    const native = globalThis as typeof globalThis & {
      merakiNativeCall: (call: NativeMethod) => Promise<unknown>
    }
    Object.assign(window, {
      androidBridge: { postMessage() {} },
      merakiEmit(eventName: string, data: unknown) {
        for (const listener of callbacks.values()) {
          if (listener.eventName === eventName) listener.callback(data)
        }
      },
      Capacitor: {
        PluginHeaders: Object.entries(plugins).map(([name, methods]) => ({
          name,
          methods: [
            ...methods.map(method => ({ name: method, rtype: 'promise' })),
            ...(name === 'App' ? [
              { name: 'addListener', rtype: 'callback' }, { name: 'removeListener', rtype: 'callback' },
            ] : []),
          ],
        })),
        nativePromise(plugin: string, method: string, options?: unknown) {
          return native.merakiNativeCall({ plugin, method, options })
        },
        nativeCallback(_plugin: string, method: string, options: { eventName: string; callbackId?: string }, callback: (arg: unknown) => void) {
          if (method === 'addListener') {
            const id = String(++callbackCounter)
            callbacks.set(id, { eventName: options.eventName, callback })
            return id
          }
          if (options.callbackId) callbacks.delete(options.callbackId)
          return undefined
        },
      },
    })
  })

  return {
    saved, shared, fetched, requestAttempts,
    failNextSale(position: 'before' | 'after') { nextSaleNetworkFailure = position },
  }
}

export async function emitAndroidEvent(page: Page, event: MobileEvent, data: unknown = {}) {
  await page.evaluate(({ event, data }) => {
    const android = window as typeof window & { merakiEmit: (event: string, arg: unknown) => void }
    android.merakiEmit(event, data)
  }, { event, data })
}
