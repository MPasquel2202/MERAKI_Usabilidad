import { ArrowLeft, Bell, Check, CircleAlert, PackagePlus, TriangleAlert } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorText } from '../../lib/api.js'
import { dateTime } from '../../lib/format.js'
import { isAndroidApp } from '../../lib/platform.js'
import { CatalogEmpty, CatalogState } from './components.js'
import { type CatalogProps, type Product, useCatalogResource } from './model.js'

type Alert = { id: number; type: 'low' | 'out'; createdAt: string; read: boolean; product: Product }
type AlertsResult = { alerts: Alert[]; counts: { unread: number; low: number; out: number } }

const filters = { all: 'Todas', unread: 'No leídas', low: 'Existencias bajas', out: 'Agotados' }

export function Alerts({ role, onChange }: CatalogProps) {
  const [filter, setFilter] = useState<keyof typeof filters>('all')
  const [reading, setReading] = useState<number>()
  const [readingAll, setReadingAll] = useState(false)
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

  async function markAllRead() {
    if (readLock.current) return
    readLock.current = true
    setReadingAll(true)
    setMessage('')
    setProblem('')
    try {
      const pending = await api<AlertsResult>('/alerts?filter=unread')
      for (const alert of pending.alerts) {
        await api(`/alerts/${alert.id}/read`, { method: 'POST' })
      }
      setMessage(pending.alerts.length ? 'Notificaciones marcadas como leídas.' : 'Ya no hay notificaciones sin leer.')
    } catch (error) {
      setProblem(errorText(error))
    } finally {
      setReadingAll(false)
      readLock.current = false
      result.reload()
      onChange?.()
    }
  }

  return <div className="catalog-page catalog-notifications">
    {isAndroidApp ? <header className="android-catalog-heading">
      <Link className="btn catalog-button tinted" to="/" aria-label="Volver al inicio"><ArrowLeft size={17} aria-hidden="true" /><span>Volver</span></Link>
      <h1>Notificaciones</h1>
      {result.data && <span className="catalog-badge is-out">{result.data.counts.unread} {result.data.counts.unread === 1 ? 'nueva' : 'nuevas'}</span>}
    </header> : <header className="catalog-heading"><h1>Alertas y notificaciones</h1></header>}
    {!isAndroidApp && result.data && <div className="catalog-alert-metrics" aria-label="Resumen de alertas">
      <div className="card catalog-panel catalog-alert-metric"><span className="catalog-alert-icon"><Bell size={20} /></span><div><strong>{result.data.counts.unread}</strong><span>Alertas sin leer</span></div></div>
      <div className="card catalog-panel catalog-alert-metric low"><span className="catalog-alert-icon"><TriangleAlert size={20} /></span><div><strong>{result.data.counts.low}</strong><span>Existencias bajas</span></div></div>
      <div className="card catalog-panel catalog-alert-metric out"><span className="catalog-alert-icon"><CircleAlert size={20} /></span><div><strong>{result.data.counts.out}</strong><span>Productos agotados</span></div></div>
    </div>}
    {isAndroidApp ? <div className="android-alert-toolbar">
      <label className="catalog-field">
        <span className="catalog-screen-reader" id="android-alert-filter">Filtrar notificaciones</span>
        <select className="android-alert-select" aria-labelledby="android-alert-filter" value={filter} onChange={event => {
          setFilter(event.target.value as keyof typeof filters); setProblem(''); setMessage('')
        }}>
          <option value="all">{result.data ? `Todas (${result.data.counts.low + result.data.counts.out})` : 'Todas'}</option>
          <option value="unread">No leídas</option>
          <option value="low">Stock bajo</option>
          <option value="out">Agotados</option>
        </select>
      </label>
      <button type="button" className="btn catalog-button tinted" disabled={!result.data?.counts.unread || readingAll || reading !== undefined} onClick={() => void markAllRead()}>
        <Check size={18} aria-hidden="true" /> {readingAll ? 'Guardando…' : 'Marcar leídas'}
      </button>
    </div> : <div className="catalog-alert-filters" role="group" aria-label="Filtrar notificaciones">
      {(Object.keys(filters) as (keyof typeof filters)[]).map(key => <button key={key} className={`btn catalog-button ${filter === key ? 'primary' : ''}`} aria-pressed={filter === key} onClick={() => { setFilter(key); setProblem(''); setMessage('') }}>{filters[key]}</button>)}
    </div>}
    {problem && <p className="catalog-error" role="alert">{problem}</p>}
    <span className="catalog-screen-reader" role="status">{message}</span>
    <CatalogState loading={result.loading} error={result.error} retry={result.reload}>
      {result.data?.alerts.length
        ? <ul className="catalog-alerts">
          {result.data.alerts.map(alert => {
            const isOut = alert.type === 'out'
            const Icon = isOut ? CircleAlert : TriangleAlert
            return <li className={`card catalog-panel catalog-alert ${alert.type}`} key={alert.id}>
              {isAndroidApp ? <>
                <header className="android-alert-head">
                  <span className={`catalog-badge is-${alert.type}`}><Icon size={17} aria-hidden="true" />{isOut ? 'Producto agotado' : 'Stock bajo'}</span>
                  <span className={`catalog-tag ${alert.read ? 'read' : ''}`}>{alert.read ? 'Leída' : 'Sin leer'}</span>
                </header>
                <h2 className="android-alert-product">{alert.product.name}</h2>
                <p className="catalog-muted">{alert.product.code} · <strong>{alert.product.stock} disponibles</strong> · Mínimo: {alert.product.minStock}</p>
              </> : <div className="catalog-alert-main">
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
              </div>}
              <div className="catalog-alert-bottom">
                {!isAndroidApp && <p><strong>{alert.product.stock} unidades disponibles</strong> · Mínimo: {alert.product.minStock}</p>}
                <div className="catalog-alert-actions">
                  <Link className="btn catalog-button" to={`/inventario/${alert.product.id}`}>Ver producto</Link>
                  {!alert.read && <button className="btn catalog-button tinted catalog-alert-read" disabled={readingAll || reading !== undefined} onClick={() => void markRead(alert)}><Check size={16} /> {reading === alert.id ? 'Guardando…' : 'Marcar como leída'}</button>}
                  {role === 'manager' && <Link className="btn catalog-button primary catalog-alert-receipt" to={`/inventario/mercaderia?product=${alert.product.id}`}><PackagePlus size={17} /> {isAndroidApp ? 'Reabastecer' : 'Actualizar existencias'}</Link>}
                </div>
                {isAndroidApp && <time className="catalog-muted" dateTime={alert.createdAt}>{dateTime(alert.createdAt)}</time>}
              </div>
            </li>
          })}
        </ul>
        : result.data && <div className="card catalog-panel"><CatalogEmpty title="No hay alertas en esta vista." /></div>}
    </CatalogState>
  </div>
}
