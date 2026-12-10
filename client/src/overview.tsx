import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowDownToLine, ArrowLeft, ArrowRight, Bell, CalendarDays, ChartNoAxesCombined, ChevronLeft, ChevronRight, ClipboardList, CreditCard, FileText, Package, ReceiptText, RefreshCw, ShoppingCart, TriangleAlert, X } from 'lucide-react'
import { download, errorText } from './lib/api.js'
import { commercialDay, dateLabel, dateTime, methodLabel, money, timeLabel } from './lib/format.js'
import { useResource } from './lib/useResource.js'
import { isAndroidApp } from './lib/platform.js'
import { useAndroidRefresh } from './lib/android-lifecycle.js'
import { type HistoryRow, type User } from './types.js'

const SalesChart = lazy(() => import('./sales-chart.js'))

type MetricIcon = typeof CreditCard

function Metric({ icon: Icon, value, label, tone = 'purple' }: { icon: MetricIcon; value: string | number; label: string; tone?: string }) {
  return <div className="metric card"><span className={`metric-icon ${tone}`}><Icon size={20} strokeWidth={1.85} /></span><div><strong>{value}</strong><span>{label}</span></div></div>
}

function ResourceStatus({ loading, error, retry }: { loading: boolean; error: string; retry: () => void }) {
  if (error) return <div className="card empty" role="alert"><p>{error}</p><button className="btn secondary" onClick={retry}>Reintentar</button></div>
  if (loading) return <p className="card empty muted" role="status">Cargando información…</p>
  return null
}

function StockLevels({ available, low, out }: { available: number; low: number; out: number }) {
  const total = available + low + out
  return <>
    <div className="stock-track" aria-hidden="true">
      {[['teal', available], ['amber', low], ['red', out]].map(([tone, amount]) => <span key={tone} className={String(tone)} style={{ flexGrow: Number(amount) }} />)}
    </div>
    <ul className="stock-list">
      <li><span><i className="teal" /> Existencias suficientes</span><strong>{available}</strong></li>
      <li><span><i className="amber" /> Existencias bajas</span><strong>{low}</strong></li>
      <li><span><i className="red" /> Productos agotados</span><strong>{out}</strong></li>
    </ul>
    {total === 0 && <p className="muted">Aún no hay productos activos.</p>}
  </>
}

type DashboardData = {
  date: string
  salesCents: number
  transactions: number
  availableProducts: number
  lowStock: number
  outOfStock: number
  alertsUnread: number
  activity: HistoryRow[]
}

const shortcuts = [
  { label: 'Consultar inventario', hint: 'Productos y existencias', to: '/inventario', Icon: Package, tone: 'purple' },
  { label: 'Registrar venta', hint: 'Productos, cliente y pago', to: '/ventas/nueva', Icon: ShoppingCart, tone: 'teal' },
  { label: 'Ver notificaciones', hint: 'Alertas de inventario', to: '/notificaciones', Icon: Bell, tone: 'amber' },
  { label: 'Ver reportes', hint: 'Resultados de ventas', to: '/reportes', Icon: ChartNoAxesCombined, tone: 'purple', manager: true },
]

const androidShortcuts = [
  { label: 'Nueva venta', path: '/ventas/nueva', Icon: ShoppingCart, primary: true },
  { label: 'Mercadería', path: '/inventario/mercaderia', Icon: Package, manager: true },
  { label: 'Historial', path: '/historial', Icon: ClipboardList, manager: true },
  { label: 'Reportes', path: '/reportes', Icon: ChartNoAxesCombined, manager: true },
  { label: 'Inventario', path: '/inventario', Icon: Package, staff: true },
  { label: 'Clientes', path: '/clientes', Icon: ReceiptText, staff: true },
  { label: 'Facturación', path: '/facturas', Icon: ReceiptText, staff: true },
]

function AndroidRefresh({ refresh, loading }: { refresh: () => void; loading: boolean }) {
  return <button className="icon-button android-refresh" type="button" aria-label="Actualizar datos" onClick={refresh} disabled={loading}>
    <RefreshCw size={19} />
  </button>
}

function AndroidDashboard({ user, data, error, loading, refresh }: {
  user: User; data: DashboardData | null; error: string; loading: boolean; refresh: () => void
}) {
  const manager = user.role === 'manager'
  const day = data?.date ?? commercialDay()
  const stockAlerts = data ? data.lowStock + data.outOfStock : 0
  return <div className="overview-page android-dashboard">
    <div className="android-page-heading"><h1>Menú principal</h1><AndroidRefresh refresh={refresh} loading={loading} /></div>
    <section className="welcome-banner">
      <div><h2>Te damos la bienvenida</h2><p><time dateTime={day}>{dateLabel(day)}</time> · Quito, Ecuador</p>
        <p>{manager ? 'Resumen de tu negocio hoy.' : `Resumen de tus operaciones, ${user.name.split(' ')[0]}.`}</p>
      </div>
    </section>
    <ResourceStatus loading={loading && !data} error={error} retry={refresh} />
    {data && <div className="metric-grid">
      <Metric icon={CreditCard} value={money(data.salesCents)} label={manager ? 'Ventas del día' : 'Mis ventas de hoy'} />
      <Metric icon={Package} value={data.availableProducts} label="Productos disponibles" tone="teal" />
      <Metric icon={TriangleAlert} value={stockAlerts} label="Alertas de stock" tone="amber" />
      <Metric icon={ReceiptText} value={data.transactions} label={manager ? 'Transacciones' : 'Mis transacciones'} />
    </div>}
    <section aria-labelledby="android-shortcuts-title">
      <h2 id="android-shortcuts-title">Accesos principales</h2>
      <div className="android-shortcuts">
        {androidShortcuts.filter((item) => manager ? !item.staff : !item.manager).map(({ label, path, Icon, primary }) =>
          <Link key={path} className={`btn ${primary ? 'primary' : 'secondary'}`} to={path}><Icon size={20} />{label}</Link>)}
      </div>
    </section>
    <Link className="btn secondary android-alert-link" to="/notificaciones"><Bell size={20} />Ver alertas de inventario{data && ` (${data.alertsUnread})`}</Link>
  </div>
}

export function RecentInvoices() {
  const { data, loading, error, refresh } = useResource<DashboardData>('/dashboard')
  useAndroidRefresh(refresh)
  const invoices = data?.activity.filter((item) => item.invoiceId !== null) ?? []
  return <div className="overview-page">
    <div className="android-back-heading"><Link className="btn secondary" to="/"><ArrowLeft size={18} />Volver</Link><h1>Facturación</h1><AndroidRefresh refresh={refresh} loading={loading} /></div>
    <ResourceStatus loading={loading && !data} error={error} retry={refresh} />
    {data && (invoices.length
      ? <ul className="activity-list android-invoice-list">{invoices.map((item) => <li className="card" key={item.id}>
        <span className="metric-icon purple"><ReceiptText size={20} /></span>
        <div className="activity-customer"><strong>{item.customer}</strong><span>{item.number} · {dateTime(item.date)}</span></div>
        <strong className="activity-total">{money(item.totalCents)}</strong>
        <Link className="btn secondary" to={`/facturas/${item.invoiceId}`}>Ver factura <ArrowRight size={15} /></Link>
      </li>)}</ul>
      : <div className="card empty"><p>Aún no hay comprobantes recientes.</p><Link to="/ventas/nueva" className="btn primary">Nueva venta</Link></div>)}
  </div>
}

export function Dashboard({ user }: { user: User }) {
  const { data, error, loading, refresh } = useResource<DashboardData>('/dashboard')
  const manager = user.role === 'manager'
  useEffect(() => {
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])

  if (isAndroidApp) return <AndroidDashboard user={user} data={data} error={error} loading={loading} refresh={refresh} />

  return <div className="overview-page">
    <div className="page-head overview-heading"><div><h1>Menú principal</h1><p>Resumen de inventario y ventas</p></div><span className="date-chip"><CalendarDays size={16} /><time dateTime={data?.date ?? commercialDay()}>{dateLabel(data?.date ?? commercialDay())}</time></span></div>
    <section className="welcome-banner">
      <div><h2>Te damos la bienvenida, {user.name.split(' ')[0]}</h2><p>{manager ? 'Consulta las ventas, el inventario y las alertas de hoy.' : 'Consulta tu actividad de hoy y registra tus ventas.'}</p></div>
      <Link to="/ventas/nueva" className="btn welcome-action"><ShoppingCart size={17} /> Nueva venta <ArrowRight size={16} /></Link>
    </section>
    <ResourceStatus loading={loading && !data} error={error} retry={refresh} />
    {data && <div className="metric-grid">
      <Metric icon={CreditCard} value={money(data.salesCents)} label={manager ? 'Ventas de hoy' : 'Mis ventas de hoy'} />
      <Metric icon={Package} value={data.availableProducts} label="Productos en stock suficiente" tone="teal" />
      <Metric icon={TriangleAlert} value={data.lowStock} label="Productos con existencias bajas" tone="amber" />
      <Metric icon={ReceiptText} value={data.transactions} label={manager ? 'Transacciones de hoy' : 'Mis transacciones de hoy'} />
    </div>}
    <section className="shortcut-section" aria-labelledby="quick-title">
      <h2 id="quick-title">Accesos rápidos</h2>
      <div className="shortcut-grid">{shortcuts.filter((item) => !item.manager || manager).map(({ label, hint, to, Icon, tone }) => <Link className="shortcut card" to={to} key={to}><span className={`metric-icon ${tone}`}><Icon size={18} /></span><span><strong>{label}</strong><small>{hint}</small></span><ArrowRight className="shortcut-arrow" size={17} /></Link>)}</div>
    </section>
    {data && <div className="dashboard-bottom">
      <section className="card overview-panel">
        <div className="panel-title"><div><h2>Actividad reciente</h2><p>{manager ? 'Últimas ventas registradas' : 'Tus últimas ventas registradas'}</p></div>{manager && <Link className="inline-link" to="/historial">Ver historial <ArrowRight size={15} /></Link>}</div>
        {!data.activity.length ? <p className="overview-empty muted">Aún no hay ventas para mostrar.</p> : <ul className="activity-list">
          {data.activity.map((item) => <li key={item.id}><span className="metric-icon purple"><ReceiptText size={17} /></span><div className="activity-customer"><strong>{item.customer}</strong><span>{item.invoiceId != null ? <Link to={`/facturas/${item.invoiceId}`}>{item.number}</Link> : 'Venta anulada'}</span></div><time dateTime={item.date}>{timeLabel(item.date)}</time><strong className="activity-total">{money(item.totalCents)}</strong></li>)}
        </ul>}
      </section>
      <section className="card overview-panel stock-panel">
        <div className="panel-title"><div><h2>Estado de existencias</h2><p>Inventario actual</p></div><span className="metric-icon purple"><Package size={18} /></span></div>
        <StockLevels available={data.availableProducts} low={data.lowStock} out={data.outOfStock} />
        <Link className="inline-link" to="/notificaciones">Ver alertas{data.alertsUnread > 0 ? ` (${data.alertsUnread})` : ''} <ArrowRight size={15}/></Link>
      </section>
    </div>}
  </div>
}

type HistoryData = { items: HistoryRow[]; total: number; page: number; pageSize: number }
const emptyFilters = { q: '', from: '', to: '', customer: '', status: '', method: '' }

function statusBadge(status: HistoryRow['status']) {
  return <span className={`status-pill ${status === 'completed' ? 'teal' : 'red'}`}>{status === 'completed' ? 'Completada' : 'Anulada'}</span>
}

function HistoryDetail({ id, close }: { id: number; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { data, ...state } = useResource<{ sale: HistoryRow; invoice: unknown }>(`/sales/${id}`)
  useEffect(() => { dialog.current?.showModal() }, [])

  return <dialog className="history-dialog card" ref={dialog} onClose={close} aria-labelledby="detail-title">
    <div className="panel-title"><h2 id="detail-title">Detalle de venta</h2><button className="icon-button" type="button" aria-label="Cerrar detalle" onClick={() => dialog.current?.close()}><X size={20} /></button></div>
    <ResourceStatus loading={state.loading} error={state.error} retry={state.refresh} />
    {data && <><dl className="history-detail-list">
      <div><dt>Factura</dt><dd>{data.sale.number ?? 'Sin comprobante'}</dd></div>
      <div><dt>Fecha</dt><dd>{dateTime(data.sale.date)}</dd></div>
      <div><dt>Cliente</dt><dd>{data.sale.customer}</dd></div>
      <div><dt>Responsable</dt><dd>{data.sale.seller}</dd></div>
      <div><dt>Método de pago</dt><dd>{methodLabel[data.sale.method]}</dd></div>
      <div><dt>Estado</dt><dd>{statusBadge(data.sale.status)}</dd></div>
      <div><dt>Total</dt><dd><strong>{money(data.sale.totalCents)}</strong></dd></div>
    </dl>{data.sale.invoiceId !== null && <Link className="btn primary" to={`/facturas/${data.sale.invoiceId}`}>Ver factura <ArrowRight size={16} /></Link>}</>}
  </dialog>
}

export function History() {
  const [params] = useSearchParams()
  const [filters, setFilters] = useState(() => {
    const customer = params.get('customer') ?? ''
    return isAndroidApp && /^\d{10}$/.test(customer) ? { ...emptyFilters, customer } : emptyFilters
  })
  const [page, setPage] = useState(1)
  const [detail, setDetail] = useState<number | null>(null)
  const [feedback, setFeedback] = useState('')
  const [downloading, setDownloading] = useState<number | null>(null)
  const validDates = !filters.from || !filters.to || filters.from <= filters.to
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value))
  query.set('page', String(page))
  const { data, ...state } = useResource<HistoryData>(validDates ? `/sales?${query}` : null)
  useAndroidRefresh(state.refresh)
  const adjust = (key: keyof typeof filters, value: string) => {
    setFilters((previous) => ({ ...previous, [key]: value }))
    setPage(1)
  }

  async function getPdf(row: HistoryRow) {
    if (row.invoiceId === null) return
    setFeedback('')
    setDownloading(row.id)
    try {
      await download(`/invoices/${row.invoiceId}/pdf`, `Factura-${row.number}.pdf`)
    } catch (error) {
      setFeedback(errorText(error))
    } finally {
      setDownloading(null)
    }
  }

  function actions(row: HistoryRow) {
    return <div className="history-actions">
      <button type="button" className="btn secondary" onClick={() => setDetail(row.id)}>Ver detalle</button>
      {row.invoiceId != null && <button type="button" className="btn" onClick={() => void getPdf(row)} disabled={downloading === row.id} aria-label="Descargar factura"><ArrowDownToLine size={16} /> <span>{downloading === row.id ? 'Descargando…' : 'Factura'}</span></button>}
    </div>
  }

  return <div className="overview-page">
    {isAndroidApp
      ? <div className="android-back-heading"><Link className="btn secondary" to="/"><ArrowLeft size={18} />Volver</Link><h1>Historial de ventas</h1><AndroidRefresh refresh={state.refresh} loading={state.loading} /></div>
      : <div className="page-head"><div><h1>Historial de ventas</h1><p>Consulta ventas y descarga sus comprobantes.</p></div></div>}
    <section className="card overview-panel history-filters">
      <div className="panel-title"><h2>Búsqueda y filtros</h2><button className="btn secondary" onClick={() => { setFilters(emptyFilters); setPage(1) }}>Limpiar filtros</button></div>
      <div className="history-filter-grid">
        <label className="field history-search">Buscar por factura o cliente<input type="search" value={filters.q} onChange={(event) => adjust('q', event.target.value)} placeholder="Número de factura o nombre" /></label>
        <label className="field">Fecha inicial<input type="date" value={filters.from} onChange={(event) => adjust('from', event.target.value)} /></label>
        <label className="field">Fecha final<input type="date" value={filters.to} onChange={(event) => adjust('to', event.target.value)} /></label>
        <label className="field">Cliente<input value={filters.customer} onChange={(event) => adjust('customer', event.target.value)} placeholder="Nombre del cliente" /></label>
        <label className="field">Estado<select value={filters.status} onChange={(event) => adjust('status', event.target.value)}><option value="">Todos</option><option value="completed">Completada</option><option value="cancelled">Anulada</option></select></label>
        <label className="field">Método de pago<select value={filters.method} onChange={(event) => adjust('method', event.target.value)}><option value="">Todos</option>{Object.entries(methodLabel).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
      </div>
    </section>
    {!validDates && <p className="notice error" role="alert">La fecha inicial debe ser anterior o igual a la final.</p>}
    {feedback && <p className="notice error" role="alert">{feedback}</p>}
    {validDates && <ResourceStatus loading={state.loading} error={state.error} retry={state.refresh} />}
    {validDates && !state.loading && data && (data.total ? <section className="card history-result" aria-label="Ventas registradas">
      <div className="table-wrap history-table"><table><thead><tr><th>Factura</th><th>Cliente</th><th>Fecha</th><th>Responsable</th><th>Método</th><th>Total</th><th>Estado</th><th>Acciones</th></tr></thead>
        <tbody>{data.items.map((row) => <tr key={row.id}><td>{row.number ?? '—'}</td><td>{row.customer}</td><td>{dateTime(row.date)}</td><td>{row.seller}</td><td>{methodLabel[row.method]}</td><td><strong>{money(row.totalCents)}</strong></td><td>{statusBadge(row.status)}</td><td>{actions(row)}</td></tr>)}</tbody>
      </table></div>
      <ul className="history-cards">{data.items.map((row) => <li key={row.id}>
        {isAndroidApp
          ? <div className="history-card-top"><div><strong>{row.customer}</strong><span>{row.number ?? 'Sin comprobante'} · {methodLabel[row.method]}</span><span>{dateTime(row.date)} · {row.seller}</span></div><div className="android-history-total"><strong>{money(row.totalCents)}</strong>{statusBadge(row.status)}</div></div>
          : <><div className="history-card-top"><div><strong>{row.number ?? 'Sin comprobante'}</strong><span>{dateTime(row.date)}</span></div><strong>{money(row.totalCents)}</strong></div>
            <p>{row.customer} · {row.seller}</p><div className="history-card-line">{statusBadge(row.status)} <span>{methodLabel[row.method]}</span></div></>}
        {actions(row)}
      </li>)}</ul>
      <div className="pagination"><span>{(data.page - 1) * data.pageSize + 1}–{Math.min(data.page * data.pageSize, data.total)} de {data.total} ventas</span><div><button className="btn" aria-label="Página anterior" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={17} /></button><button className="btn" aria-label="Página siguiente" disabled={page * data.pageSize >= data.total} onClick={() => setPage(page + 1)}><ChevronRight size={17} /></button></div></div>
    </section> : <div className="card empty"><ClipboardList /><h2>No se encontraron ventas</h2><p>Cambia o limpia los filtros para ampliar la búsqueda.</p></div>)}
    {detail !== null && <HistoryDetail id={detail} close={() => setDetail(null)} />}
  </div>
}

type Period = 'today' | 'week' | 'month' | 'custom'
type ReportData = { from: string; to: string; salesCents: number; transactions: number; units: number; lowStock: number; outOfStock: number; availableProducts: number; series: { label: string; totalCents: number }[]; categories: { label: string; units: number; totalCents: number }[]; topProducts: { label: string; units: number }[] }

function ReportPanel({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return <section className="card overview-panel"><div className="panel-title"><div><h2>{title}</h2><p>{note}</p></div></div>{children}</section>
}

export function Reports() {
  const [period, setPeriod] = useState<Period>('today')
  const [from, setFrom] = useState(commercialDay)
  const [to, setTo] = useState(commercialDay)
  const [exporting, setExporting] = useState('')
  const [feedback, setFeedback] = useState('')
  const valid = period !== 'custom' || (Boolean(from && to) && from <= to)
  const query = new URLSearchParams({ period, ...(period === 'custom' ? { from, to } : {}) })
  const { data, ...state } = useResource<ReportData>(valid ? `/reports?${query}` : null)
  useAndroidRefresh(state.refresh)
  const singleDay = data ? data.from === data.to : period === 'today'
  const maxCategory = Math.max(1, ...(data?.categories.map((category) => category.units) ?? []))

  async function exportReport(format: 'csv' | 'pdf') {
    setExporting(format)
    setFeedback('')
    try {
      await download(`/reports/export?${query}&format=${format}`, `MERAKI-ventas-${data?.from}.${format}`)
    } catch (error) {
      setFeedback(errorText(error))
    } finally {
      setExporting('')
    }
  }

  const periods: [Period, string][] = isAndroidApp
    ? [['today', 'Día'], ['week', 'Semana'], ['month', 'Mes']]
    : [['today', 'Hoy'], ['week', 'Esta semana'], ['month', 'Este mes'], ['custom', 'Personalizado']]

  return <div className="overview-page android-report-layout">
    {isAndroidApp ? <div className="android-back-heading"><Link className="btn secondary" to="/"><ArrowLeft size={18} />Volver</Link><h1>Reportes</h1><AndroidRefresh refresh={state.refresh} loading={state.loading} /></div> :
    <div className="page-head"><div><h1>Reportes del gerente</h1><p>Ventas completadas y estado actual del inventario.</p></div>
      <div className="toolbar-actions"><button className="btn secondary" disabled={!valid || !data || state.loading || !!exporting} onClick={() => void exportReport('csv')}><ArrowDownToLine size={16} /> {exporting === 'csv' ? 'Exportando…' : 'Exportar CSV'}</button><button className="btn primary" disabled={!valid || !data || state.loading || !!exporting} onClick={() => void exportReport('pdf')}><FileText size={16} /> {exporting === 'pdf' ? 'Generando…' : 'Descargar PDF'}</button></div>
    </div>}
    <div className="card overview-panel reports-toolbar">
      <span className="toolbar-label">Periodo</span><div className="period-switch" role="group" aria-label="Periodo del reporte">{periods.map(([value, label]) => <button key={value} className={`btn ${period === value ? 'primary' : ''}`} aria-pressed={period === value} onClick={() => setPeriod(value)}>{label}</button>)}</div>
      {data && valid && !state.loading && <span className="date-chip"><CalendarDays size={16} />{singleDay ? dateLabel(data.from) : `${dateLabel(data.from)} – ${dateLabel(data.to)}`}</span>}
      {period === 'custom' && <div className="custom-dates"><label className="field">Desde<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label className="field">Hasta<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label></div>}
    </div>
    {!valid && <p className="notice error" role="alert">Selecciona un rango de fechas válido.</p>}
    {feedback && <p className="notice error" role="alert">{feedback}</p>}
    {valid && <ResourceStatus loading={state.loading} error={state.error} retry={state.refresh} />}
    {valid && data && !state.loading && <>
      <div className="metric-grid">
        <Metric icon={CreditCard} value={money(data.salesCents)} label="Total de ventas" />
        <Metric icon={ReceiptText} value={data.transactions} label="Transacciones completadas" tone="teal" />
        {!isAndroidApp && <><Metric icon={ShoppingCart} value={data.units} label="Unidades vendidas" />
          <Metric icon={TriangleAlert} value={data.lowStock} label="Existencias bajas (sin agotados)" tone="amber" /></>}
      </div>
      <div className="reports-panels">
        <ReportPanel title={singleDay ? 'Ventas por hora' : 'Ventas por día'} note="Importes en USD">
          <div className="report-chart" aria-label={`Total del periodo: ${money(data.salesCents)}`}>
            <Suspense fallback={<p className="overview-empty muted" role="status">Cargando gráfico…</p>}>
              <SalesChart series={data.series} />
            </Suspense>
          </div>
          <details className="report-data-table"><summary>Ver datos del gráfico</summary><table><thead><tr><th>{singleDay ? 'Hora' : 'Día'}</th><th>Ventas</th></tr></thead><tbody>{data.series.map((point) => <tr key={point.label}><td>{point.label}</td><td>{money(point.totalCents)}</td></tr>)}</tbody></table></details>
        </ReportPanel>
        {isAndroidApp ? <ReportPanel title="Más vendidos y categorías" note={`${data.units} unidades vendidas en este periodo`}>
          {data.topProducts.length ? <ol className="ranking-list">{data.topProducts.map(({ label, units }) => <li key={label}><span>{label}</span><strong>{units} u.</strong></li>)}</ol> : <p className="overview-empty muted">No hay ventas en este periodo.</p>}
          <ul className="android-category-summary">{data.categories.map(({ label, units }) => <li key={label}>{label} <strong>{units} u.</strong></li>)}</ul>
        </ReportPanel> : <>
        <ReportPanel title="Ventas por categoría" note="Unidades vendidas">
          {data.categories.length ? <ul className="category-list">{data.categories.map(({ label, units, totalCents }, index) => <li key={label}><div><strong>{label}</strong><span>{units} · {money(totalCents)}</span></div><div className="category-track"><div className={index % 2 ? 'teal' : 'purple'} style={{ width: `${units / maxCategory * 100}%` }} /></div></li>)}</ul> : <p className="overview-empty muted">No hay ventas en este periodo.</p>}
        </ReportPanel>
        <ReportPanel title="Productos más vendidos" note="Ordenados por unidades">
          {data.topProducts.length ? <ol className="ranking-list">{data.topProducts.map(({ label, units }) => <li key={label}><span>{label}</span><strong>{units} {units === 1 ? 'unidad' : 'unidades'}</strong></li>)}</ol> : <p className="overview-empty muted">No hay productos vendidos en este periodo.</p>}
        </ReportPanel>
        <ReportPanel title="Resumen de existencias" note="Inventario actual">
          <StockLevels available={data.availableProducts} low={data.lowStock} out={data.outOfStock} />
        </ReportPanel></>}
      </div>
    </>}
    {isAndroidApp && <button type="button" className="btn primary android-report-export" disabled={!data || state.loading || !!exporting} onClick={() => void exportReport('pdf')}>
      <ArrowDownToLine size={20} /> {exporting === 'pdf' ? 'Generando…' : 'Exportar reporte PDF'}
    </button>}
  </div>
}
