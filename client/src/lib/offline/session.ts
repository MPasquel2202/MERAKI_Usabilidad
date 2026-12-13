import type { User } from '../../types.js'
import { OfflineError } from './protocol.js'

export const demoUsers: User[] = [
  { id: 1, name: 'Jordy Rivera', email: 'gerente@meraki.test', role: 'manager' },
  { id: 2, name: 'Sofía Ríos', email: 'vendedor@meraki.test', role: 'seller' },
  { id: 3, name: 'Ana Ruiz', email: 'cajero@meraki.test', role: 'cashier' },
]

const sessionKey = 'meraki.offline.session.v1'
const demoPassword = 'MerakiDemo2026!'
const hour = 60 * 60 * 1_000

function clearSession() {
  sessionStorage.removeItem(sessionKey)
  localStorage.removeItem(sessionKey)
}

export function demoUser(): User {
  const stored = sessionStorage.getItem(sessionKey) ?? localStorage.getItem(sessionKey)
  let session: { id?: number; expires?: number } | null = null
  try {
    if (stored) session = JSON.parse(stored)
  } catch {
    // Treat an unreadable session as expired.
  }
  const user = demoUsers.find(({ id }) => id === session?.id)
  if (!user || typeof session?.expires !== 'number' || session.expires <= Date.now()) {
    if (stored) clearSession()
    throw new OfflineError(401, 'SESION_REQUERIDA', 'Inicia sesión para continuar.')
  }
  return user
}

export function demoAuth(path: string, method: string, body: unknown): Response | undefined {
  if (path === '/api/auth/login' && method === 'POST') {
    const fields = body as { email?: unknown; password?: unknown; remember?: unknown } | null
    const email = typeof fields?.email === 'string' ? fields.email.trim().toLowerCase() : ''
    const user = demoUsers.find((candidate) => candidate.email === email)
    if (!user || fields?.password !== demoPassword) {
      throw new OfflineError(401, 'CREDENCIALES_INVALIDAS', 'El correo o la contraseña no son correctos.')
    }
    clearSession()
    const storage = fields.remember === true ? localStorage : sessionStorage
    storage.setItem(sessionKey, JSON.stringify({ id: user.id, expires: Date.now() + hour * (fields.remember === true ? 168 : 8) }))
    return Response.json({ user })
  }
  if (path === '/api/auth/me' && method === 'GET') return Response.json({ user: demoUser() })
  if (path === '/api/auth/logout' && method === 'POST') {
    demoUser()
    clearSession()
    return new Response(null, { status: 204 })
  }
}
