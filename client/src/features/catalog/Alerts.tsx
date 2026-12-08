import { Bell, Check, CircleAlert, PackagePlus, TriangleAlert } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorText } from '../../lib/api.js'
import { dateTime } from '../../lib/format.js'
import { CatalogEmpty, CatalogState } from './components.js'
import { type CatalogProps, type Product, useCatalogResource } from './model.js'

type Alert = { id: number; type: 'low' | 'out'; createdAt: string; read: boolean; product: Product }
type AlertsResult = { alerts: Alert[]; counts: { unread: number; low: number; out: number } }

const filters = { all: 'Todas', unread: 'No leídas', low: 'Existencias bajas', out: 'Agotados' }

export function Alerts({ role, onChange }: CatalogProps) {
  const [filter, setFilter] = useState<keyof typeof filters>('all')
  const [reading, setReading] = useState<number>()
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const readLock = useRef(false)
  const result = useCatalogResource<AlertsResult>(`/alerts?filter=${filter}`, true)

  async function markRead(alert: Alert) {
    if (readLock.current) return
    readLock.current = true
    setReading(alert.id)
    setMessage('')
    setProblem('')
    try {
      await api(`/alerts/${alert.id}/read`, { method: 'POST' })
      setMessage(`Alerta de ${alert.product.name} marcada como leída.`)
      result.reload()
      onChange?.()
    } catch (error) {
      setProblem(errorText(error))
    } finally {
      readLock.current = false
      setReading(undefined)
    }
  }

  return <div className="catalog-page">
    <header className="catalog-heading"><h1>Alertas y notificaciones</h1></header>
    {result.data && <div className="catalog-alert-metrics" aria-label="Resumen de alertas">
      <div className="card catalog-panel catalog-alert-metric"><span className="catalog-alert-icon"><Bell size={20} /></span><div><strong>{result.data.counts.unread}</strong><span>Alertas sin leer</span></div></div>
      <div className="card catalog-panel catalog-alert-metric low"><span className="catalog-alert-icon"><TriangleAlert size={20} /></span><div><strong>{result.data.counts.low}</strong><span>Existencias bajas</span></div></div>
      <div className="card catalog-panel catalog-alert-metric out"><span className="catalog-alert-icon"><CircleAlert size={20} /></span><div><strong>{result.data.counts.out}</strong><span>Productos agotados</span></div></div>
    </div>}
    <div className="catalog-alert-filters" role="group" aria-label="Filtrar notificaciones">
      {(Object.keys(filters) as (keyof typeof filters)[]).map(key => <button key={key} className={`btn catalog-button ${filter === key ? 'primary' : ''}`} aria-pressed={filter === key} onClick={() => { setFilter(key); setProblem(''); setMessage('') }}>{filters[key]}</button>)}
    </div>
    {problem && <p className="catalog-error" role="alert">{problem}</p>}
    <span className="catalog-screen-reader" role="status">{message}</span>
    <CatalogState loading={result.loading} error={result.error} retry={result.reload}>
      {result.data?.alerts.length
        ? <ul className="catalog-alerts">
          {result.data.alerts.map(alert => {
            const isOut = alert.type === 'out'
            const Icon = isOut ? CircleAlert : TriangleAlert
            return <li className={`card catalog-panel catalog-alert ${alert.type}`} key={alert.id}>
              <div className="catalog-alert-main">
                <span className="catalog-alert-icon"><Icon size={22} aria-hidden="true" /></span>
                <div>
                  <span className={`catalog-badge is-${alert.type}`}>{isOut ? 'Agotado · Prioridad alta' : 'Existencias bajas · Prioridad media'}</span>
                  <h2>{alert.product.name}</h2>
                  <p className="catalog-muted">{alert.product.code} · {alert.product.category}</p>
                </div>
                <div className="catalog-alert-meta">
                  <span className={`catalog-tag ${alert.read ? 'read' : ''}`}>{alert.read ? 'Leída' : 'Sin leer'}</span>
                  <time dateTime={alert.createdAt}>{dateTime(alert.createdAt)}</time>
                </div>
              </div>
              <div className="catalog-alert-bottom">
                <p><strong>{alert.product.stock} unidades disponibles</strong> · Mínimo: {alert.product.minStock}</p>
                <div className="catalog-alert-actions">
                  <Link className="btn catalog-button" to={`/inventario/${alert.product.id}`}>Ver producto</Link>
                  {!alert.read && <button className="btn catalog-button tinted" disabled={reading !== undefined} onClick={() => void markRead(alert)}><Check size={16} /> {reading === alert.id ? 'Guardando…' : 'Marcar como leída'}</button>}
                  {role === 'manager' && <Link className="btn catalog-button primary" to={`/inventario/mercaderia?product=${alert.product.id}`}><PackagePlus size={17} /> Actualizar existencias</Link>}
                </div>
              </div>
            </li>
          })}
        </ul>
        : result.data && <div className="card catalog-panel"><CatalogEmpty title="No hay alertas en esta vista." /></div>}
    </CatalogState>
  </div>
}
