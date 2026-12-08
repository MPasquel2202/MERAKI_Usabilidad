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

export async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url.startsWith('/api/') ? url : `/api${url}`, options)
  if (response.status === 204) return undefined as T
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new ApiError(response.status, body)
    if (response.status === 401 && !url.endsWith('/auth/login') && !url.endsWith('/auth/me')) {
      window.dispatchEvent(new Event('meraki:session-expired'))
    }
    throw error
  }
  return body as T
}

export function errorText(error: unknown) {
  return error instanceof ApiError ? error.message : 'No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.'
}

export async function download(url: string, filename: string) {
  const response = await fetch(`/api${url}`)
  if (!response.ok) {
    throw new ApiError(response.status, await response.json().catch(() => ({})))
  }
  const objectUrl = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}
