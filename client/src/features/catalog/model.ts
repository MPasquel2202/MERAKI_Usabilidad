import { useEffect, useState } from 'react'
import { api, errorText } from '../../lib/api.js'

export type Status = 'available' | 'low' | 'out'

export interface Category {
  id: number
  name: string
  subcategories: { id: number; name: string }[]
}

export interface Product {
  id: number
  code: string
  name: string
  categoryId: number
  category: string
  subcategoryId: number
  subcategory: string
  description: string
  imageUrl: string | null
  priceCents: number
  stock: number
  minStock: number
  status: Status
}

export interface ProductList {
  products: Product[]
  total: number
  page: number
  pageSize: number
}

export interface CatalogProps {
  role: string
  onChange?: () => void
}

export const statuses: Record<Status, string> = {
  available: 'Disponible',
  low: 'Existencias bajas',
  out: 'Agotado',
}

type Resource<T> = { path: string; revision: number; data?: T; error?: string }

export function useCatalogResource<T>(path: string | null, refreshOnFocus = false) {
  const [result, setResult] = useState<Resource<T>>()
  const [revision, setRevision] = useState(0)
  const reload = () => setRevision(value => value + 1)

  useEffect(() => {
    if (!refreshOnFocus) return
    const refresh = () => setRevision(value => value + 1)
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refreshOnFocus])

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api<T>(path, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setResult({ path, revision, data }) },
      error => { if (!controller.signal.aborted) setResult({ path, revision, error: errorText(error) }) },
    )
    return () => controller.abort()
  }, [path, revision])

  const samePath = path !== null && result?.path === path
  const loading = path !== null && (!samePath || result.revision !== revision)
  return {
    data: samePath ? result.data : undefined,
    error: samePath && !loading ? result.error : undefined,
    loading,
    reload,
  }
}

export function priceToCents(value: string) {
  const normalized = value.trim().replace(',', '.')
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(normalized)) return undefined
  const [whole, fraction = ''] = normalized.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}
