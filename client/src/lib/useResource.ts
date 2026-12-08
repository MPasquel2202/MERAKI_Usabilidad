import { useCallback, useEffect, useState } from 'react'
import { api, errorText } from './api.js'

export function useResource<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(Boolean(url))
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    api<T>(url, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setData(result) })
      .catch((failure) => { if (!controller.signal.aborted) { setError(errorText(failure)); setData(null) } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [url, revision])

  const refresh = useCallback(() => setRevision((value) => value + 1), [])
  return { data, error, loading, refresh }
}
