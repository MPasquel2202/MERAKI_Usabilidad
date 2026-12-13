import {useEffect, useRef, useState, type FormEvent, type ReactNode} from 'react'
import {ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Minus, Plus, Search, ShoppingCart, Trash2, UserRound} from 'lucide-react'
import {ProductImage} from '../catalog/index.js'
import {ApiError, api, errorText, json} from '../../lib/api.js'
import {money} from '../../lib/format.js'
import {
  customerName, maxUnitsPerLine,
  type CartLine, type Category, type Customer, type Product, type Totals,
} from './model.js'

const steps = ['Productos', 'Cliente', 'Pago y factura']

export function SaleSteps({current, go, locked = false}: {current: number; go?: (step: number) => void; locked?: boolean}) {
  return <ol className="sale-steps" aria-label="Pasos para registrar la venta">
    {steps.map((label, index) => {
      const done = index < current
      const content = <><span className="sale-step-number">{index + 1}</span>{label}{done && <Check size={16} className="sale-step-check" aria-hidden="true" />}</>
      return <li key={label} className={done ? 'done' : ''} aria-current={current === index ? 'step' : undefined}>
        {done && go && !locked
          ? <button type="button" onClick={() => go(index)}>{content}</button>
          : <span className="sale-step-label">{content}</span>}
      </li>
    })}
  </ol>
}

export function SaleNotice({children, error = false}: {children: ReactNode; error?: boolean}) {
  return <div className={`sale-notice ${error ? 'sale-notice-error' : ''}`} role={error ? 'alert' : 'status'}>{children}</div>
}

export function SaleTotals({totals}: {totals: Totals}) {
  return <dl className="sale-totals">
    <div><dt>Subtotal</dt><dd>{money(totals.subtotalCents)}</dd></div>
    <div><dt>IVA (15 %)</dt><dd>{money(totals.taxCents)}</dd></div>
    <div className="sale-total"><dt>Total</dt><dd>{money(totals.totalCents)}</dd></div>
  </dl>
}

export function QuantityControl({label, value, max, onChange}: {
  label: string; value: number; max: number; onChange: (quantity: number) => void;
}) {
  return <div className="sale-qty">
    <button type="button" aria-label={`Disminuir ${label.toLowerCase()}`} disabled={value <= 1} onClick={() => onChange(value - 1)}><Minus size={15} aria-hidden="true" /></button>
    <input aria-label={label} type="number" inputMode="numeric" min="1" max={max} step="1" value={value}
      onChange={event => {
        const quantity = event.currentTarget.valueAsNumber
        if (Number.isInteger(quantity) && quantity >= 1 && quantity <= max) onChange(quantity)
      }} />
    <button type="button" aria-label={`Aumentar ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={15} aria-hidden="true" /></button>
  </div>
}

interface CatalogProps {
  products: Product[]
  categories: Category[]
  categoryError: string
  reloadCategories: () => void
  lines: CartLine[]
  search: string
  setSearch: (search: string) => void
  categoryId?: number
  setCategoryId: (categoryId?: number) => void
  page: number
  pages: number
  setPage: (page: number) => void
  add: (product: Product, count: number) => void
  loading: boolean
  error: string
  reload: () => void
  jumpToCart: () => void
}

export function SaleCatalog(props: CatalogProps) {
  const {products, categories, categoryError, reloadCategories, lines, search, setSearch, categoryId, setCategoryId, page, pages, setPage, add, loading, error, reload, jumpToCart} = props
  const [quantities, setQuantities] = useState<Record<number, number>>({})
  return <section className="card sale-card sale-catalog" aria-label="Catálogo de productos">
    <h2>Catálogo de productos</h2>
    <div className="sale-search">
      <Search size={18} aria-hidden="true" />
      <input aria-label="Buscar por nombre o código" placeholder="Buscar por nombre o código" type="search" value={search} onChange={event => setSearch(event.target.value)} />
    </div>
    <div className="sale-filters">
      <button type="button" className="sale-filter" aria-pressed={!categoryId} onClick={() => setCategoryId(undefined)}>Todas</button>
      {categories.map(category => <button type="button" className="sale-filter" aria-pressed={category.id === categoryId} key={category.id} onClick={() => setCategoryId(category.id)}>{category.name}</button>)}
      <button type="button" className="sale-filter sale-jump-cart" onClick={jumpToCart}><ShoppingCart size={15} aria-hidden="true" /> Ver carrito</button>
    </div>
    {categoryError && !error && <SaleNotice error>No se pudieron cargar las categorías. <button className="sale-text-button" type="button" onClick={reloadCategories}>Reintentar categorías</button></SaleNotice>}
    {loading ? <p className="muted" role="status">Cargando productos…</p>
      : error ? <SaleNotice error>{error} <button className="sale-text-button" type="button" onClick={reload}>Reintentar</button></SaleNotice>
      : products.length === 0 ? <div className="sale-empty">No hay productos que coincidan con la búsqueda.</div>
      : <div className="sale-product-list">
        {products.map(product => {
          const quantityInCart = lines.find(line => line.product.id === product.id)?.quantity ?? 0
          const max = Math.max(0, Math.min(maxUnitsPerLine, product.stock) - quantityInCart)
          const quantity = Math.min(quantities[product.id] ?? 1, max)
          return <article key={product.id} className="sale-product" aria-label={product.name}>
            <ProductImage product={product} className="sale-product-image" />
            <div className="sale-product-text"><strong>{product.name}</strong><small>{product.code} · {product.stock} {product.stock === 1 ? 'unidad' : 'unidades'}</small></div>
            <strong className="sale-unit-price">{money(product.priceCents)}</strong>
            {max > 0 ? <div className="sale-product-actions">
              <QuantityControl label={`Cantidad de ${product.name}`} value={quantity} max={max} onChange={value => setQuantities(previous => ({...previous, [product.id]: value}))} />
              <button className="btn secondary sale-add" type="button" onClick={() => add(product, quantity)}>Agregar al carrito</button>
            </div> : <span className={`sale-stock-label ${product.stock ? '' : 'sale-stock-out'}`}>{product.stock ? 'Límite en carrito' : 'Agotado'}</span>}
          </article>
        })}
      </div>}
    {pages > 1 && !loading && !error && <div className="sale-pages">
      <button className="btn secondary" type="button" aria-label="Página anterior de productos" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={17} /></button>
      <span>Página {page} de {pages}</span>
      <button className="btn secondary" type="button" aria-label="Página siguiente de productos" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight size={17} /></button>
    </div>}
  </section>
}

export function CartPanel({lines, totals, change, remove, cancel, next, mobile = false}: {
  lines: CartLine[]; totals: Totals; change: (id: number, quantity: number) => void; remove: (id: number) => void;
  cancel: () => void; next: () => void; mobile?: boolean;
}) {
  const units = lines.reduce((total, line) => total + line.quantity, 0)
  const stockIssue = lines.some(line => line.quantity > line.product.stock)
  return <section className="card sale-card sale-cart" id="carrito" aria-labelledby="sale-cart-title">
    <div className="sale-card-head">
      <h2 id="sale-cart-title" tabIndex={-1}>Carrito de compras</h2>
      <span className="sale-count" aria-live="polite">{units} {units === 1 ? 'unidad' : 'unidades'}</span>
    </div>
    {!lines.length && <div className="sale-empty"><ShoppingCart size={22} aria-hidden="true" /> Agrega productos para iniciar la venta.</div>}
    {lines.map(line => <article className="sale-cart-line" key={line.product.id} aria-label={`${line.product.name} en carrito`}>
      <div><strong>{line.product.name}</strong><small>{money(line.product.priceCents)} por unidad</small></div>
      <strong className="sale-item-amount">{money(line.product.priceCents * line.quantity)}</strong>
      <div className="sale-cart-line-actions">
        <QuantityControl label={`Cantidad en carrito de ${line.product.name}`} value={line.quantity} max={Math.max(1, Math.min(maxUnitsPerLine, line.product.stock))} onChange={quantity => change(line.product.id, quantity)} />
        <button className="btn sale-remove" type="button" aria-label={`Retirar ${line.product.name}`} onClick={() => remove(line.product.id)}><Trash2 size={16} aria-hidden="true" /><span>Retirar</span></button>
      </div>
      {line.quantity > line.product.stock && <small className="sale-stock-warning">{line.product.stock ? `Quedan ${line.product.stock} unidades. Ajusta la cantidad.` : 'Producto agotado. Retíralo para continuar.'}</small>}
    </article>)}
    {!mobile && <SaleTotals totals={totals} />}
    <div className="sale-actions">
      {!mobile && <button className="btn primary" disabled={!lines.length || stockIssue} type="button" onClick={next}>Continuar con el cliente <ArrowRight size={16} aria-hidden="true" /></button>}
      <button className="btn secondary" type="button" onClick={cancel}>Cancelar venta</button>
    </div>
  </section>
}

export const customerFields = [
  {name: 'identification', label: 'Cédula de identidad', type: 'text', required: true, maxLength: 10},
  {name: 'firstName', label: 'Nombres', type: 'text', required: true, maxLength: 80},
  {name: 'lastName', label: 'Apellidos', type: 'text', required: true, maxLength: 80},
  {name: 'phone', label: 'Teléfono', type: 'tel', maxLength: 24},
  {name: 'email', label: 'Correo electrónico', type: 'email', maxLength: 160},
  {name: 'address', label: 'Dirección', type: 'text', maxLength: 200},
] as const

export function CustomerPanel({selected, choose}: {selected: Customer | null; choose: (customer: Customer) => void}) {
  const [identification, setIdentification] = useState(selected?.identification ?? '')
  const [found, setFound] = useState<Customer | null>(selected)
  const [searchError, setSearchError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [message, setMessage] = useState('')
  const [working, setWorking] = useState<'search' | 'save' | null>(null)
  const [draftIdentification, setDraftIdentification] = useState('')
  const [fieldErrors, setFieldErrors] = useState<ApiError['fieldErrors']>()
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  async function lookup(cedula: string, signal: AbortSignal) {
    const result = await api<{customer: Customer | null}>(`/customers?identification=${encodeURIComponent(cedula)}`, {signal})
    if (!signal.aborted) setFound(result.customer)
    return result.customer
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setSearchError('')
    setFound(null)
    setMessage('')
    setWorking('search')
    try {
      if (!await lookup(identification, controller.signal)) {
        setMessage('No encontramos un cliente con esa cédula. Puedes registrarlo a continuación.')
        setDraftIdentification(identification)
      }
    } catch (error) {
      if (!controller.signal.aborted) setSearchError(errorText(error))
    } finally {
      request.current = null
      if (!controller.signal.aborted) setWorking(null)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    const form = event.currentTarget
    const body = Object.fromEntries(new FormData(form))
    setSaveError('')
    setFieldErrors(undefined)
    setMessage('')
    setWorking('save')
    try {
      const {customer} = await api<{customer: Customer}>('/customers', {...json('POST', body), signal: controller.signal})
      if (controller.signal.aborted) return
      setIdentification(customer.identification)
      setFound(customer)
      choose(customer)
      form.reset()
      setDraftIdentification('')
      setMessage('Cliente registrado y seleccionado.')
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof ApiError && (error.code === 'CUSTOMER_EXISTS' || error.status === 409)) {
        setIdentification(draftIdentification)
        try {
          const existing = await lookup(draftIdentification, controller.signal)
          setSaveError(existing ? 'La cédula ya está registrada. Puedes seleccionar al cliente encontrado.' : error.message)
        } catch {
          setSaveError('La cédula ya está registrada. Usa la búsqueda para seleccionar al cliente.')
        }
      } else {
        if (error instanceof ApiError) setFieldErrors(error.fieldErrors)
        setSaveError(errorText(error))
      }
    } finally {
      request.current = null
      if (!controller.signal.aborted) setWorking(null)
    }
  }

  return <section className="card sale-card sale-customer" aria-labelledby="sale-customer-title">
    <h2 id="sale-customer-title">Buscar cliente</h2>
    <form onSubmit={search} className="sale-customer-search">
      <label className="sale-field">
        <span>Buscar por cédula</span>
        <input name="lookup" required inputMode="numeric" maxLength={10} pattern="[0-9]{10}" title="Ingresa los 10 dígitos de la cédula" value={identification} onChange={event => setIdentification(event.target.value)} />
      </label>
      <button className="btn primary" type="submit" disabled={working !== null}><Search size={16} aria-hidden="true" />{working === 'search' ? 'Buscando…' : 'Buscar'}</button>
    </form>
    {searchError && <SaleNotice error>{searchError}</SaleNotice>}
    {found && <div className="sale-found">
      <span className="sale-found-icon"><UserRound size={18} aria-hidden="true" /></span>
      <div><strong>{customerName(found)}</strong><small>Cédula {found.identification}</small></div>
      <button className={`btn ${selected?.id === found.id ? 'secondary' : 'primary'}`} type="button" disabled={selected?.id === found.id}
        onClick={() => {choose(found); setMessage('Cliente seleccionado.')}}>
        {selected?.id === found.id ? <><Check size={16} aria-hidden="true" /> Seleccionado</> : 'Seleccionar cliente'}
      </button>
    </div>}
    {message && <SaleNotice>{message}</SaleNotice>}
    <h2 className="sale-register-title">Registrar nuevo cliente</h2>
    <form onSubmit={save}>
      <div className="sale-customer-fields">
        {customerFields.map(field => {
          const message = fieldErrors?.[field.name]
          const errorId = `sale-customer-${field.name}-error`
          const errorProps = message ? {'aria-invalid': true, 'aria-describedby': errorId} : {}
          return <div key={field.name}>
            <label className="sale-field">
              <span>{field.label}{'required' in field ? '' : <small> opcional</small>}</span>
              {field.name === 'identification'
                ? <input {...errorProps} name={field.name} required inputMode="numeric" pattern="[0-9]{10}" title="Ingresa los 10 dígitos de la cédula" maxLength={10} value={draftIdentification} onChange={event => setDraftIdentification(event.target.value)} />
                : <input {...errorProps} name={field.name} type={field.type} maxLength={field.maxLength} required={'required' in field} />}
            </label>
            {message && <div className="sale-field-error" id={errorId}>{message}</div>}
          </div>
        })}
      </div>
      <p className="sale-field-hint">Ingresa una cédula de 10 dígitos.</p>
      {saveError && <SaleNotice error>{saveError}</SaleNotice>}
      <div className="sale-save-customer"><button className="btn secondary" type="submit" disabled={working !== null}>
        {working === 'save' ? 'Guardando…' : 'Guardar cliente'}
      </button></div>
    </form>
  </section>
}

export function CustomerSummary({lines, totals, customer, back, next}: {
  lines: CartLine[]; totals: Totals; customer: Customer | null; back: () => void; next: () => void;
}) {
  return <section className="card sale-card sale-summary" aria-labelledby="sale-summary-title">
    <h2 id="sale-summary-title">Resumen de la venta</h2>
    <ul className="sale-summary-lines">
      {lines.map(line => <li key={line.product.id}><strong>{line.product.name}</strong><span>{line.quantity} {line.quantity === 1 ? 'unidad' : 'unidades'}</span></li>)}
    </ul>
    <SaleTotals totals={totals} />
    <p className="sale-summary-customer">{customer ? <>Cliente seleccionado: <strong>{customerName(customer)}</strong></> : 'Busca o registra un cliente para continuar.'}</p>
    <div className="sale-actions">
      <button className="btn primary" type="button" onClick={next} disabled={!customer}>{lines.length ? 'Continuar' : 'Ir a productos'} <ArrowRight size={16} aria-hidden="true" /></button>
      <button className="btn secondary" type="button" onClick={back}><ArrowLeft size={16} aria-hidden="true" /> Regresar</button>
    </div>
  </section>
}

export function DiscardDialog({open, discard, close}: {open: boolean; discard: () => void; close: () => void}) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
    if (!open && dialog.current?.open) dialog.current.close()
  }, [open])

  return <dialog className="sale-dialog" ref={dialog} onCancel={event => {event.preventDefault(); close()}} aria-labelledby="sale-discard-title">
    <h2 id="sale-discard-title">¿Cancelar esta venta?</h2>
    <p>Se vaciará el carrito y se descartará la selección del cliente.</p>
    <div className="sale-actions">
      <button className="btn primary" type="button" onClick={close} autoFocus>Seguir con la venta</button>
      <button className="btn secondary" type="button" onClick={discard}>Descartar venta</button>
    </div>
  </dialog>
}
