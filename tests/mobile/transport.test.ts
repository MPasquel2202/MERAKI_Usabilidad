import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api, apiBlob, json } from '../../client/src/lib/api.ts'

const native = vi.hoisted(() => ({
  request: vi.fn(),
  saveFile: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({
  registerPlugin: (name: string) => name === 'MerakiNative' ? native : undefined,
  Capacitor: { getPlatform: () => 'android' },
}))
vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Filesystem: {} }))
vi.mock('@capacitor/share', () => ({ Share: {} }))

describe('Transporte nativo hacia la API compartida', () => {
  beforeEach(() => {
    native.request.mockReset()
  })

  it('transmite mutaciones JSON y su clave de idempotencia sin enviar cookies desde JavaScript', async () => {
    const product = { id: 12, stock: 22 }
    native.request.mockResolvedValue({ status: 200, contentType: 'application/json', data: { product } })
    const options = json('PATCH', { stock: 22 })
    const headers = new Headers(options.headers)
    headers.set('Idempotency-Key', 'prueba-19')

    expect(await api('/products/12', { ...options, headers })).toEqual({ product })
    expect(native.request).toHaveBeenCalledExactlyOnceWith({
      path: '/api/products/12',
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'prueba-19' },
      data: '{"stock":22}',
      binary: false,
    })
  })

  it('conserva bytes y MIME del comprobante', async () => {
    const pdf = Buffer.from([37, 80, 68, 70, 45, 0, 128, 255])
    native.request.mockResolvedValue({ status: 200, contentType: 'application/pdf', data: pdf.toString('base64') })

    const blob = await apiBlob('/api/invoices/12/pdf')
    expect(blob.type).toBe('application/pdf')
    expect(Buffer.from(await blob.arrayBuffer())).toEqual(pdf)
    expect(native.request).toHaveBeenCalledExactlyOnceWith({
      path: '/api/invoices/12/pdf',
      method: 'GET',
      headers: {},
      data: undefined,
      binary: true,
    })
  })

  it('conserva un error de autorización aun si se solicitó un archivo', async () => {
    native.request.mockResolvedValue({
      status: 403,
      contentType: 'application/json',
      data: { code: 'FORBIDDEN', message: 'Permiso insuficiente.' },
    })

    await expect(apiBlob('/invoices/12/pdf')).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Permiso insuficiente.',
    })
  })

  it('permite cancelar la espera de una confirmación sin volver a enviar la venta', async () => {
    const controller = new AbortController()
    let finishNativeRequest: (response: unknown) => void = () => {}
    native.request.mockImplementation(() => new Promise((resolve) => { finishNativeRequest = resolve }))
    const confirmation = api('/sales/confirm', { ...json('POST', { idempotencyKey: 'prueba-23' }), signal: controller.signal })
    controller.abort()

    await expect(confirmation).rejects.toMatchObject({ name: 'AbortError' })
    finishNativeRequest({ status: 201, contentType: 'application/json', data: { invoiceId: 9 } })
    expect(native.request).toHaveBeenCalledTimes(1)
  })

  it('acepta las respuestas vacías de cierre de sesión', async () => {
    native.request.mockResolvedValue({ status: 204 })
    await expect(api('/auth/logout', json('POST'))).resolves.toBeUndefined()
  })
})
