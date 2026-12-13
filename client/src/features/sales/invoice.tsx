import {useEffect, useState, type FormEvent} from 'react'
import {Link, useNavigate, useParams} from 'react-router-dom'
import {ArrowLeft, Check, CircleCheck, Download, Gem, Share2} from 'lucide-react'
import {api, apiBlob, errorText} from '../../lib/api.js'
import {saveAndroidFile, shareAndroidFile} from '../../lib/android-transport.js'
import {isAndroidApp} from '../../lib/platform.js'
import {dateTime, money} from '../../lib/format.js'
import {SaleNotice, SaleSteps, SaleTotals} from './components.js'
import {customerName, methods, parseCash, type Customer, type Invoice, type InvoiceLine, type Method, type Totals} from './model.js'

export function InvoiceDocument({customer, lines, totals, invoice}: {
  customer: Customer; lines: InvoiceLine[]; totals: Totals; invoice?: Invoice;
}) {
  return <section className="card sale-card sale-paper" aria-labelledby="sale-invoice-document-title">
    <div className="sale-paper-header">
      <div className="sale-paper-brand"><span className="sale-paper-icon"><Gem size={20} aria-hidden="true" /></span><strong>MERAKI Comercial</strong></div>
      <span>Quito, Ecuador</span>
    </div>
    <div className="sale-fiscal-status">Comprobante de demostración — sin validez tributaria</div>
    <div className="sale-card-head sale-invoice-heading">
      <h2 id="sale-invoice-document-title">{invoice ? `Factura ${invoice.number}` : 'Vista previa de la factura'}</h2>
      {invoice && <time dateTime={invoice.date}>{dateTime(invoice.date)}</time>}
    </div>
    <div className="sale-invoice-customer">
      <strong>{customerName(customer)}</strong>
      <span>Cédula de identidad: {customer.identification}</span>
      {customer.address && <span>{customer.address}</span>}
    </div>
    <table className="sale-invoice-lines">
      <thead><tr><th scope="col">Producto</th><th scope="col">Cant.</th><th scope="col">Precio unitario</th><th scope="col">Importe</th></tr></thead>
      <tbody>{lines.map(line => <tr key={line.code}>
        <th scope="row">{line.name}</th><td>{line.quantity}</td><td>{money(line.unitPriceCents)}</td><td>{money(line.lineSubtotalCents)}</td>
      </tr>)}</tbody>
    </table>
    <SaleTotals totals={totals} />
  </section>
}

interface PaymentProps {
  totals: Totals
  method: Method
  received: string
  checked: boolean
  setMethod: (method: Method) => void
  setReceived: (received: string) => void
  setChecked: (checked: boolean) => void
  submit: () => void
  back: () => void
  locked: boolean
  busy: boolean
  mobile?: { units: number; enabled: boolean }
}

export function PaymentPanel({totals, method, received, checked, setMethod, setReceived, setChecked, submit, back, locked, busy, mobile}: PaymentProps) {
  const cashCents = parseCash(received)
  const change = cashCents === null ? null : cashCents - totals.totalCents
  const covered = method !== 'cash' || (change !== null && change >= 0)
  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (checked && covered && !locked && (mobile?.enabled ?? true)) submit()
  }

  return <section className="card sale-card sale-payment" aria-labelledby="sale-payment-title">
    {mobile ? <>
      <div className="mobile-sale-summary-header"><h2 id="sale-payment-title">Resumen ({mobile.units} u.)</h2></div>
      <SaleTotals totals={totals} />
    </> : <h2 id="sale-payment-title">Confirmar pago</h2>}
    <form onSubmit={onSubmit}>
      <fieldset disabled={locked || (mobile ? !mobile.enabled : false)}>
        <legend>Método de pago</legend>
        <div className="sale-methods">
          {methods.map(item => <button key={item.value} className="sale-filter" type="button" aria-pressed={method === item.value}
            onClick={() => {setMethod(item.value); setChecked(false)}}>{item.label}</button>)}
        </div>
        {method === 'cash'
          ? <label className="sale-field sale-received"><span>Valor recibido</span><input inputMode="decimal" placeholder="0,00" value={received} onChange={event => {setReceived(event.target.value); setChecked(false)}} /></label>
          : <p className="sale-field-hint">{method === 'card' ? 'Confirma que el cobro simulado con tarjeta se completó.' : 'Confirma que recibiste la transferencia simulada.'}</p>}
        <label className="sale-checkbox"><input type="checkbox" checked={checked} onChange={event => setChecked(event.target.checked)} /> Confirmar recepción del pago</label>
      </fieldset>
      {method === 'cash' && received !== '' && (
        cashCents === null ? <SaleNotice error>Ingresa un importe válido con hasta dos decimales.</SaleNotice>
          : change !== null && change >= 0 ? <SaleNotice><Check size={17} aria-hidden="true" /> Cambio <strong>{money(change)}</strong></SaleNotice>
          : <SaleNotice error>El valor recibido debe cubrir {money(totals.totalCents)}.</SaleNotice>
      )}
      <div className="sale-actions">
        <button className="btn primary" type="submit" disabled={!covered || !checked || locked || (mobile ? !mobile.enabled : false)}>{busy ? 'Confirmando venta…' : mobile ? 'Confirmar venta' : 'Generar factura'}</button>
        {!mobile && <button className="btn secondary" type="button" disabled={locked} onClick={back}><ArrowLeft size={16} aria-hidden="true" /> Regresar</button>}
      </div>
    </form>
  </section>
}

async function getInvoiceFile(invoice: Invoice) {
  const blob = await apiBlob(`/invoices/${invoice.id}/pdf`, {credentials: 'same-origin', cache: 'no-store'})
  if (blob.type.split(';', 1)[0] !== 'application/pdf') {
    throw new Error('No se pudo obtener el PDF. Intenta descargarlo de nuevo.')
  }
  return new File([blob], `MERAKI-${invoice.number}.pdf`, {type: 'application/pdf'})
}

function download(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000)
}

function InvoiceActions({invoice}: {invoice: Invoice}) {
  const [file, setFile] = useState<File>()
  const [busy, setBusy] = useState<'download' | 'share' | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const method = methods.find(item => item.value === invoice.method)?.label

  async function act(action: 'download' | 'share') {
    setError('')
    setMessage('')
    if (action === 'share' && !isAndroidApp && (!navigator.share || !navigator.canShare)) {
      setMessage('Este navegador no comparte archivos desde la aplicación. Descarga el PDF para enviarlo.')
      return
    }
    setBusy(action)
    try {
      const report = file ?? await getInvoiceFile(invoice)
      if (!file) setFile(report)
      if (isAndroidApp) {
        if (action === 'share') await shareAndroidFile(report, `Factura ${invoice.number}`)
        else if (await saveAndroidFile(report)) setMessage('PDF guardado.')
      } else if (action === 'download') {
        download(report)
      } else if (navigator.canShare({files: [report]})) {
        await navigator.share({files: [report], title: `Factura ${invoice.number}`})
      } else {
        setMessage('Este navegador no permite compartir el PDF. Descárgalo para adjuntarlo por tu cuenta.')
      }
    } catch (failure) {
      if (failure instanceof DOMException && failure.name === 'AbortError') return
      setError(action === 'share'
        ? 'No se pudo compartir el PDF. Descárgalo para enviarlo.'
        : 'No se pudo descargar el PDF. Puedes volver a intentarlo.')
    } finally {
      setBusy(null)
    }
  }

  return <section className="card sale-card sale-payment sale-confirmed" aria-labelledby="sale-confirmed-title">
    <div className="sale-confirmed-label"><CircleCheck size={21} aria-hidden="true" /><h2 id="sale-confirmed-title">Venta confirmada</h2></div>
    <dl className="sale-totals sale-confirmed-data">
      <div><dt>Método de pago</dt><dd>{method}</dd></div>
      {invoice.receivedCents != null && <div><dt>Valor recibido</dt><dd>{money(invoice.receivedCents)}</dd></div>}
      {invoice.changeCents != null && <div><dt>Cambio</dt><dd>{money(invoice.changeCents)}</dd></div>}
    </dl>
    <div className="sale-actions">
      <button className="btn primary" type="button" onClick={() => void act('download')} disabled={busy !== null}><Download size={17} aria-hidden="true" />{busy === 'download' ? 'Descargando…' : 'Descargar PDF'}</button>
      <button className="btn secondary" type="button" onClick={() => void act('share')} disabled={busy !== null}><Share2 size={17} aria-hidden="true" />{busy === 'share' ? 'Preparando PDF…' : 'Compartir factura'}</button>
      <Link className="btn secondary" to="/">Finalizar venta</Link>
    </div>
    {message && <SaleNotice>{message}</SaleNotice>}
    {error && <SaleNotice error>{error}</SaleNotice>}
  </section>
}

export function InvoiceView() {
  const {id} = useParams()
  const navigate = useNavigate()
  const [invoice, setInvoice] = useState<Invoice>()
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setInvoice(undefined)
    setError('')
    void api<{invoice: Invoice}>(`/invoices/${encodeURIComponent(id ?? '')}`, {signal: controller.signal})
      .then(result => setInvoice(result.invoice))
      .catch(failure => {
        if (!controller.signal.aborted) setError(errorText(failure))
      })
    return () => controller.abort()
  }, [id, attempt])

  return <div className="sale-flow">
    {isAndroidApp ? <div className="android-back-heading">
      <button className="btn secondary" type="button" onClick={() => {
        if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
        else navigate('/', {replace: true})
      }}><ArrowLeft size={17} aria-hidden="true" /> Volver</button>
      <h1 className="page-title">Factura de venta</h1>
    </div> : <div className="page-head"><h1 className="page-title">Factura de venta</h1></div>}
    {invoice ? <>
      <SaleSteps current={2} />
      <div className="sale-grid sale-detail-grid">
        <InvoiceDocument customer={invoice.customer} lines={invoice.lines} totals={invoice} invoice={invoice} />
        <InvoiceActions key={invoice.id} invoice={invoice} />
      </div>
    </> : <section className="card sale-card">
      {error ? <SaleNotice error>{error} <button className="sale-text-button" type="button" onClick={() => retry(value => value + 1)}>Reintentar</button></SaleNotice>
        : <p className="muted" role="status">Cargando factura…</p>}
      <Link className="btn secondary" to="/"><ArrowLeft size={16} aria-hidden="true" /> Volver al inicio</Link>
    </section>}
  </div>
}
