import { AlertCircle, Box, CircleCheck, Gem, LoaderCircle, PackageSearch, Sparkles, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { statuses, type Status } from './model.js'

type PictureProduct = { code: string; name: string; imageUrl?: string | null }

export function ProductImage({ product, className = '' }: { product: PictureProduct; className?: string }) {
  const [failed, setFailed] = useState<string>()
  const source = product.imageUrl
  const Fallback = product.code.startsWith('BIS') ? Gem : product.code.startsWith('MAQ') ? Sparkles : Box
  return (
    <span className={`catalog-image ${className}`}>
      {source && source !== failed
        ? <img src={source} alt={product.name} onError={() => setFailed(source)} loading="lazy" />
        : <Fallback aria-hidden="true" />}
    </span>
  )
}

const statusIcons = { available: CircleCheck, low: TriangleAlert, out: AlertCircle }
export function StockBadge({ status }: { status: Status }) {
  const Icon = statusIcons[status]
  return <span className={`catalog-badge is-${status}`}><Icon size={13} aria-hidden="true" />{statuses[status]}</span>
}

export function CatalogState({ loading, error, retry, children }: {
  loading?: boolean
  error?: string
  retry?: () => void
  children?: ReactNode
}) {
  if (loading) return <div className="catalog-state" role="status"><LoaderCircle className="catalog-spin" size={20} aria-hidden="true" /> Cargando…</div>
  if (error) return <div className="catalog-state" role="alert"><AlertCircle size={20} aria-hidden="true" /><p>{error}</p>{retry && <button className="btn catalog-button" onClick={retry}>Reintentar</button>}</div>
  return children
}

export function CatalogEmpty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="catalog-state catalog-empty"><PackageSearch size={28} aria-hidden="true" /><strong>{title}</strong>{children}</div>
}
