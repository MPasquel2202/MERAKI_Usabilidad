import { ZodError } from 'zod'
import { catalogRoute } from './catalog.js'
import { commercialRoute } from './commercial.js'
import { OfflineError } from './protocol.js'
import { demoAuth, demoUser } from './session.js'
import { runOffline } from './store.js'

export async function requestOfflineApi(path: string, options?: RequestInit): Promise<Response> {
  options?.signal?.throwIfAborted()
  try {
    const { pathname, searchParams } = new URL(path, 'https://localhost')
    const method = options?.method?.toUpperCase() ?? 'GET'
    const body = typeof options?.body === 'string' && options.body ? JSON.parse(options.body) as unknown : null
    const auth = demoAuth(pathname, method, body)
    if (auth) return auth
    const request = {
      path: pathname, query: searchParams, method, body,
      headers: new Headers(options?.headers), user: demoUser(),
    }
    const result = await runOffline(method !== 'GET', (state) => (
      catalogRoute(state, request) ?? commercialRoute(state, request)
      ?? Response.json({ code: 'RUTA_NO_ENCONTRADA', message: 'La operación no está disponible en la demo local.' }, { status: 404 })
    ))
    if (typeof result === 'function') {
      const file = await result()
      return new Response(file)
    }
    return result
  } catch (error) {
    if (error instanceof OfflineError) {
      return Response.json({ code: error.code, message: error.message }, { status: error.status })
    }
    if (error instanceof ZodError || error instanceof SyntaxError) {
      const fieldErrors = error instanceof ZodError
        ? Object.fromEntries(error.issues.map((issue) => [issue.path.join('.'), issue.message]))
        : undefined
      return Response.json({ code: 'DATOS_INVALIDOS', message: 'Revisa los datos ingresados.', fieldErrors }, { status: 400 })
    }
    return Response.json({
      code: 'LOCAL_STORAGE_ERROR',
      message: 'No se pudo completar la operación en la demo local. Comprueba el espacio del dispositivo y vuelve a intentarlo.',
    }, { status: 500 })
  }
}
