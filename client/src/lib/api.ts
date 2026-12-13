import { requestAndroidApi, saveAndroidFile } from './android-transport.js'
import { isAndroidApp, isOfflineDemo } from './platform.js'

export class ApiError extends Error {
  code: string
  details: Record<string, unknown>
  fieldErrors?: Record<string, string | string[]>

  constructor(public status: number, payload: Record<string, unknown>) {
    super(typeof payload.message === 'string' ? payload.message : 'No se pudo completar la operación.')
    this.name = 'ApiError'
    this.code = typeof payload.code === 'string' ? payload.code : 'REQUEST_FAILED'
    this.details = (payload.details && typeof payload.details === 'object'
      ? payload.details : payload) as Record<string, unknown>
    this.fieldErrors = payload.fieldErrors as typeof this.fieldErrors
  }
}

export function json(method: string, body?: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) }
}

async function request(url: string, options?: RequestInit, binary = false) {
  const path = url.startsWith('/api/') ? url : `/api${url}`
  if (isOfflineDemo) {
    const { requestOfflineApi } = await import('./offline/request.js')
    return requestOfflineApi(path, options)
  }
  return isAndroidApp ? requestAndroidApi(path, options, binary) : fetch(path, options)
}

async function rejectApiError(url: string, response: Response) {
  if (response.ok) return
  const error = new ApiError(response.status, await response.json().catch(() => ({})))
  if (response.status === 401 && !url.endsWith('/auth/login') && !url.endsWith('/auth/me')) {
    window.dispatchEvent(new Event('meraki:session-expired'))
  }
  throw error
}

export async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await request(url, options)
  if (response.status === 204) return undefined as T
  await rejectApiError(url, response)
  return await response.json().catch(() => ({})) as T
}

export async function apiBlob(url: string, options?: RequestInit): Promise<Blob> {
  const response = await request(url, options, true)
  await rejectApiError(url, response)
  return response.blob()
}

export function errorText(error: unknown) {
  if (error instanceof ApiError) return error.message
  return isOfflineDemo
    ? 'No se pudo completar la operación en el dispositivo. Vuelve a intentarlo.'
    : 'No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.'
}

export async function download(url: string, filename: string) {
  const blob = await apiBlob(url)
  if (isAndroidApp) {
    await saveAndroidFile(new File([blob], filename, { type: blob.type }))
    return
  }
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}
