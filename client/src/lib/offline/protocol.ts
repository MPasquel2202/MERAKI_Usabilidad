import type { User } from '../../types.js'

export interface OfflineRequest {
  path: string
  query: URLSearchParams
  method: string
  body: unknown
  headers: Headers
  user: User
}

// Files are rendered after the IndexedDB transaction has completed.
export type OfflineResult = Response | (() => Promise<Blob>)

export class OfflineError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}
