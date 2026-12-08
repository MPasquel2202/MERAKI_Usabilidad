import {useEffect, useRef, useState} from 'react'
import {Navigate, useLocation, useNavigate} from 'react-router-dom'
import {ApiError, api, errorText, json} from '../../lib/api.js'
import {newOperationKey} from '../../lib/operation-key.js'
import {useResource} from '../../lib/useResource.js'
import {CartPanel, CustomerPanel, CustomerSummary, DiscardDialog, SaleCatalog, SaleNotice, SaleSteps} from './components.js'
import {InvoiceDocument, PaymentPanel} from './invoice.js'
import {
  calculateTotals, maxLines, maxUnitsPerLine, parseCash, readPendingPayload, readPendingSale, savePendingSale, taxRateBps,
  type CartLine, type Category, type Confirmation, type ConfirmationRequest, type Customer, type Method, type Product,
} from './model.js'
import './sales.css'

export {InvoiceView} from './invoice.js'

const routes = ['/ventas/nueva', '/ventas/nueva/cliente', '/ventas/nueva/factura']
const titles = ['Registrar nueva venta', 'Gestión de clientes', 'Generación de factura']
const pageSize = 8

export function clearPendingSale(userId: number) {
  savePendingSale(userId, null)
}

function useCatalog(enabled: boolean) {
  const [products, setProducts] = useState<Product[]>([])
  const categories = useResource<{categories: Category[]}>(enabled ? '/categories' : null)
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState<number>()
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    const timer = window.setTimeout(() => {
      const query = new URLSearchParams({q: search, page: String(page), pageSize: String(pageSize)})
      if (categoryId) query.set('categoryId', String(categoryId))
      void api<{products: Product[]; total: number}>(`/products?${query}`, {signal: controller.signal})
        .then(data => {
          const nextPages = Math.max(1, Math.ceil(data.total / pageSize))
          setProducts(data.products)
          setPages(nextPages)
          if (page > nextPages) setPage(nextPages)
        })
        .catch(failure => {
          if (!controller.signal.aborted) setError(errorText(failure))
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, 150)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [enabled, search, categoryId, page, revision])

  useEffect(() => {
    if (!enabled) return
    const refresh = () => setRevision(current => current + 1)
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [enabled])

  return {
    products, categories: categories.data?.categories ?? [], search, categoryId, page, pages, setPage, loading, error,
    categoryError: categories.error, reloadCategories: categories.refresh,
    setSearch: (value: string) => {setSearch(value); setPage(1)},
    setCategoryId: (value?: number) => {setCategoryId(value); setPage(1)},
    reload: () => setRevision(current => current + 1),
  }
}

export function SaleFlow({userId}: {userId: number}) {
  const {pathname} = useLocation()
  const navigate = useNavigate()
  const step = Math.max(0, routes.indexOf(pathname.replace(/\/$/, '')))
  const [lines, setLines] = useState<CartLine[]>([])
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [method, setMethod] = useState<Method>('cash')
  const [received, setReceived] = useState('')
  const [checked, setChecked] = useState(false)
  const [pending, setPending] = useState(() => readPendingSale(userId))
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const mounted = useRef(false)
  const [error, setError] = useState('')
  const title = useRef<HTMLHeadingElement | null>(null)
  const [message, setMessage] = useState('')
  const [discard, setDiscard] = useState(false)
  const catalog = useCatalog(step === 0 && pending === null)
  const totals = calculateTotals(lines)

  useEffect(() => {
    mounted.current = true
    return () => {mounted.current = false}
  }, [])

  useEffect(() => {
    title.current?.focus({preventScroll: true})
  }, [step])

  function go(index: number) {
    setError('')
    setMessage('')
    navigate(routes[index])
  }

  function add(product: Product, quantity: number) {
    const existing = lines.find(line => line.product.id === product.id)
    if (!existing && lines.length >= maxLines) {
      setError(`Agrega hasta ${maxLines} productos distintos por venta.`)
      return
    }
    const totalQuantity = quantity + (existing?.quantity ?? 0)
    if (totalQuantity > Math.min(product.stock, maxUnitsPerLine)) {
      setError('Revisa las existencias disponibles para ese producto.')
      return
    }
    setError('')
    setChecked(false)
    setLines(previous => existing
      ? previous.map(line => line.product.id === product.id ? {product, quantity: totalQuantity} : line)
      : [...previous, {product, quantity}])
    setMessage(`${product.name}: ${totalQuantity} en el carrito.`)
  }

  function change(id: number, quantity: number) {
    setChecked(false)
    setLines(previous => previous.map(line => line.product.id === id
      ? {...line, quantity: Math.max(1, Math.min(quantity, line.product.stock, maxUnitsPerLine))}
      : line))
  }

  function cancel() {
    setDiscard(false)
    setLines([])
    setCustomer(null)
    setChecked(false)
    setReceived('')
    navigate('/')
  }

  function finish(confirmation: Confirmation) {
    if (!Number.isSafeInteger(confirmation.invoiceId) || confirmation.invoiceId < 1) {
      throw new Error('La respuesta no contiene un identificador de factura.')
    }
    if (!mounted.current) return
    clearPendingSale(userId)
    setPending(null)
    window.dispatchEvent(new Event('meraki:inventory-changed'))
    navigate(`/facturas/${confirmation.invoiceId}`, {replace: true})
  }

  async function refreshCart() {
    const refreshed = await Promise.all(lines.map(async line => {
      try {
        const {product} = await api<{product: Product}>(`/products/${line.product.id}`)
        return {...line, product}
      } catch (failure) {
        if (failure instanceof ApiError && failure.status === 404) return {...line, product: {...line.product, stock: 0}}
        return line
      }
    }))
    if (mounted.current) {
      setLines(refreshed)
      catalog.reload()
    }
  }

  async function attempt(payload: ConfirmationRequest) {
    try {
      finish(await api<Confirmation>('/sales/confirm', {...json('POST', payload), signal: AbortSignal.timeout(20_000)}))
    } catch (failure) {
      if (!mounted.current) return
      const definitive = failure instanceof ApiError && failure.status >= 400 && failure.status < 500
        && failure.status !== 408 && failure.code !== 'IDEMPOTENCY_CONFLICT'
      if (!definitive) {
        setError('No pudimos comprobar si la venta se registró. Verifica la confirmación antes de continuar.')
        return
      }
      clearPendingSale(userId)
      setPending(null)
      setChecked(false)
      if (['PRICE_CHANGED', 'TAX_CHANGED', 'INSUFFICIENT_STOCK'].includes(failure.code)) {
        await refreshCart()
        if (mounted.current) navigate(routes[0], {replace: true})
      }
      setError(failure.message)
    }
  }

  async function submit() {
    if (busyRef.current || pending || !customer || !checked || !lines.length) return
    const receivedCents = method === 'cash' ? parseCash(received) : null
    if (method === 'cash' && (receivedCents === null || receivedCents < totals.totalCents)) return
    const payload: ConfirmationRequest = {
      customerId: customer.id,
      lines: lines.map(line => ({productId: line.product.id, quantity: line.quantity, expectedPriceCents: line.product.priceCents})),
      expectedTaxRateBps: taxRateBps,
      method, ...(receivedCents !== null && {receivedCents}), paymentConfirmed: true,
      idempotencyKey: newOperationKey(),
    }
    setError('')
    savePendingSale(userId, payload.idempotencyKey, payload)
    setPending(payload.idempotencyKey)
    busyRef.current = true
    setBusy(true)
    try {
      await attempt(payload)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  async function recover() {
    if (!pending || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      finish(await api<Confirmation>(`/sales/confirmation/${encodeURIComponent(pending)}`, {signal: AbortSignal.timeout(15_000)}))
    } catch (failure) {
      if (!mounted.current) return
      if (failure instanceof ApiError && failure.status === 404) {
        const payload = readPendingPayload(userId, pending)
        if (payload) await attempt(payload)
        else {
          clearPendingSale(userId)
          setPending(null)
          setMessage('No se encontró una venta confirmada. Puedes iniciar un nuevo registro.')
          navigate(routes[0], {replace: true})
        }
      } else {
        setError('No se pudo comprobar la venta. Revisa la conexión e inténtalo nuevamente.')
      }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  if (!pending && step === 2 && !lines.length) return <Navigate to={routes[0]} replace />
  if (!pending && step === 2 && !customer) return <Navigate to={routes[1]} replace />

  const locked = Boolean(pending) || busy
  const reviewingPayment = step === 2 && customer !== null
  return <div className="sale-flow">
    <div className="page-head"><h1 ref={title} tabIndex={-1} className="page-title">{titles[step]}</h1></div>
    <SaleSteps current={step} go={go} locked={locked} />
    {error && <SaleNotice error>{error}</SaleNotice>}
    {message && !locked && <div className="sale-feedback" role="status">{message}</div>}
    {pending && !busy && <div className="sale-recovery">
      <strong>Confirmación pendiente</strong>
      <p>Consulta el resultado de la operación antes de registrar otra venta.</p>
      <button className="btn primary" type="button" onClick={() => void recover()}>Comprobar confirmación</button>
    </div>}
    {pending && busy && !reviewingPayment && <SaleNotice>Comprobando confirmación…</SaleNotice>}
    {step === 0 && !pending && <div className="sale-grid sale-products-grid">
      <SaleCatalog {...catalog} lines={lines} add={add} jumpToCart={() => {
        const title = document.getElementById('sale-cart-title')
        title?.focus({preventScroll: true})
        title?.scrollIntoView({block: 'start'})
      }} />
      <CartPanel lines={lines} totals={totals} change={change} remove={id => {
        setLines(previous => previous.filter(line => line.product.id !== id))
        setChecked(false)
      }} cancel={() => lines.length ? setDiscard(true) : cancel()} next={() => go(1)} />
    </div>}
    {step === 1 && !pending && <div className="sale-grid sale-detail-grid">
      <CustomerPanel selected={customer} choose={value => {setCustomer(value); setChecked(false)}} />
      <CustomerSummary lines={lines} totals={totals} customer={customer} back={() => go(0)} next={() => go(lines.length ? 2 : 0)} />
    </div>}
    {reviewingPayment && <div className="sale-grid sale-detail-grid">
      <InvoiceDocument customer={customer} lines={lines.map(({product, quantity}) => ({
        code: product.code, name: product.name, quantity, unitPriceCents: product.priceCents,
        lineSubtotalCents: product.priceCents * quantity,
      }))} totals={totals} />
      <PaymentPanel totals={totals} method={method} received={received} checked={checked}
        setMethod={setMethod} setReceived={setReceived} setChecked={setChecked} submit={() => void submit()} back={() => go(1)} locked={locked} busy={busy} />
    </div>}
    <DiscardDialog open={discard} discard={cancel} close={() => setDiscard(false)} />
  </div>
}
