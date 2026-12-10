import {useEffect, useRef, useState, type FormEvent} from 'react'
import {Link, useLocation, useNavigate, useSearchParams} from 'react-router-dom'
import {ArrowLeft, Check, Plus, Search, UserRound} from 'lucide-react'
import {api, ApiError, errorText, json} from '../../lib/api.js'
import {customerFields, SaleNotice} from './components.js'
import {useMobileSaleDraft} from './mobile-cart.js'
import type {Customer} from './model.js'

type CustomerMatch = Pick<Customer, 'id' | 'firstName' | 'lastName' | 'identification' | 'phone'>

function findById(identification: string, signal: AbortSignal) {
  return api<{customer: Customer | null}>(`/customers?identification=${encodeURIComponent(identification)}`, {signal})
}

function CustomerSearch({selecting, searchPath, manager}: {selecting: boolean; searchPath: string; manager: boolean}) {
  const draft = useMobileSaleDraft()
  const navigate = useNavigate()
  const {state} = useLocation()
  const registered = state?.registered === true
  const [term, setTerm] = useState('')
  const [results, setResults] = useState<CustomerMatch[] | null>(null)
  const [busy, setBusy] = useState<'search' | 'select' | null>(null)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current) return
    const query = term.trim()
    const isId = /^\d+$/.test(query)
    setError('')
    setResults(null)
    if (query.length < 2 || (isId && query.length !== 10)) {
      setError('Ingresa al menos dos caracteres del nombre o los diez dígitos de la cédula.')
      return
    }
    const controller = new AbortController()
    request.current = controller
    setBusy('search')
    try {
      if (isId) {
        const {customer} = await findById(query, controller.signal)
        if (!controller.signal.aborted) setResults(customer ? [customer] : [])
      } else {
        const {customers} = await api<{customers: CustomerMatch[]}>(`/customers?name=${encodeURIComponent(query)}`, {signal: controller.signal})
        if (!controller.signal.aborted) setResults(customers)
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorText(failure))
    } finally {
      request.current = null
      if (!controller.signal.aborted) setBusy(null)
    }
  }

  async function choose(match: CustomerMatch) {
    if (request.current || !draft || draft.locked) return
    const controller = new AbortController()
    request.current = controller
    setError('')
    setBusy('select')
    try {
      const {customer} = await findById(match.identification, controller.signal)
      if (controller.signal.aborted) return
      if (!customer) {
        setError('El cliente ya no está disponible. Vuelve a buscar.')
        return
      }
      draft.setCustomer(customer)
      navigate('/ventas/nueva', {replace: true})
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorText(failure))
    } finally {
      request.current = null
      if (!controller.signal.aborted) setBusy(null)
    }
  }

  return <section className="mobile-customers" aria-labelledby="mobile-customers-title">
    <div className="page-head"><h1 id="mobile-customers-title">Gestión de clientes</h1></div>
    <form className="mobile-customer-search" onSubmit={search}>
      <input aria-label="Buscar por cédula o nombre" placeholder="Buscar por cédula o nombre" type="search" value={term} required maxLength={80} onChange={event => setTerm(event.target.value)} />
      <button className="btn secondary" aria-label="Buscar" title="Buscar" type="submit" disabled={busy !== null}><Search size={20} aria-hidden="true" /></button>
    </form>
    <Link className="btn primary mobile-customer-register" to={searchPath.replace('/clientes', '/clientes/nuevo')} state={{fromCustomerSearch: true, identification: /^\d{10}$/.test(term.trim()) ? term.trim() : undefined}}>
      <Plus size={19} aria-hidden="true" /> Registrar nuevo cliente
    </Link>
    {registered && results === null && !busy && <SaleNotice>Cliente registrado correctamente.</SaleNotice>}
    {selecting && draft?.locked && <SaleNotice>Comprueba la venta pendiente antes de cambiar de cliente.</SaleNotice>}
    {error && <SaleNotice error>{error}</SaleNotice>}
    {busy === 'search' && <p className="muted" role="status">Buscando clientes…</p>}
    {busy === 'select' && <p className="muted" role="status">Seleccionando cliente…</p>}
    <h2>Clientes registrados</h2>
    {results === null
      ? <p className="card empty muted">Busca un cliente por nombre o cédula.</p>
      : results.length === 0
        ? <p className="card empty muted">No encontramos clientes con esa búsqueda.</p>
        : <ul className="mobile-customer-results">
          {results.map(client => <li className={`card mobile-customer-result${draft?.customer?.id === client.id ? ' selected' : ''}`} key={client.id}>
            <span className="mobile-sale-customer-icon"><UserRound size={20} aria-hidden="true" /></span>
            <div><h3>{client.firstName} {client.lastName}</h3><p>Cédula {client.identification}{client.phone && <> · {client.phone}</>}</p></div>
            {selecting
              ? <button className="btn secondary" type="button" onClick={() => void choose(client)} disabled={busy !== null || !draft || draft.locked}>Seleccionar cliente</button>
              : manager && <Link className="btn secondary" to={`/historial?customer=${encodeURIComponent(client.identification)}`}>Ver historial</Link>}
          </li>)}
        </ul>}
    {selecting && <Link className="btn secondary mobile-customer-back" to="/ventas/nueva" replace><ArrowLeft size={17} aria-hidden="true" /> Volver a ventas</Link>}
  </section>
}

function NewCustomer({selecting, searchPath}: {selecting: boolean; searchPath: string}) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  const draft = useMobileSaleDraft()
  const navigate = useNavigate()
  const {state} = useLocation()
  const request = useRef<AbortController | null>(null)
  const [dirty, setDirty] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<ApiError['fieldErrors']>()

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    return () => {
      if (element?.open) element.close()
      request.current?.abort()
    }
  }, [])

  function toSearch() {
    if (state?.fromCustomerSearch === true) navigate(-1)
    else navigate(searchPath, {replace: true})
  }

  function cancel() {
    if (request.current) return
    if (dirty) setConfirmDiscard(value => !value)
    else toSearch()
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setSaving(true)
    setError('')
    setFieldErrors(undefined)
    try {
      const fields = Object.fromEntries(new FormData(event.currentTarget))
      const {customer} = await api<{customer: Customer}>('/customers', {...json('POST', fields), signal: controller.signal})
      if (controller.signal.aborted) return
      if (selecting && draft && !draft.locked) {
        draft.setCustomer(customer)
        navigate('/ventas/nueva', {replace: true})
      } else {
        navigate(searchPath, {replace: true, state: {registered: true}})
      }
    } catch (failure) {
      if (controller.signal.aborted) return
      if (failure instanceof ApiError) setFieldErrors(failure.fieldErrors)
      setError(errorText(failure))
    } finally {
      request.current = null
      if (!controller.signal.aborted) setSaving(false)
    }
  }

  return <dialog ref={dialog} className="mobile-customer-new" aria-labelledby="mobile-customer-new-title"
    onCancel={event => {event.preventDefault(); cancel()}}>
    <div className="mobile-customer-new-head">
      <button className="btn secondary" type="button" onClick={cancel} disabled={saving} autoFocus><ArrowLeft size={17} aria-hidden="true" /> Volver</button>
      <h1 id="mobile-customer-new-title">Nuevo cliente</h1>
    </div>
    <form className="mobile-customer-form" onSubmit={save} onChange={() => setDirty(true)}>
      <fieldset className="card" disabled={saving || confirmDiscard}>
        <legend className="sr-only">Datos del cliente</legend>
        {customerFields.map(field => {
          const message = fieldErrors?.[field.name]
          const errorId = `mobile-customer-${field.name}-error`
          return <div key={field.name}>
            <label className="sale-field">
              <span>{field.label}{'required' in field ? '' : <small> opcional</small>}</span>
              <input name={field.name} type={field.type} required={'required' in field} maxLength={field.maxLength}
                {...(field.name === 'identification' && {
                  autoComplete: 'off', inputMode: 'numeric', pattern: '[0-9]{10}', title: 'Ingresa los 10 dígitos de la cédula',
                  defaultValue: typeof state?.identification === 'string' ? state.identification : undefined,
                })}
                aria-invalid={message ? true : undefined} aria-describedby={message ? errorId : undefined} />
            </label>
            {message && <p id={errorId} className="sale-field-error">{message}</p>}
          </div>
        })}
      </fieldset>
      {error && <SaleNotice error>{error}</SaleNotice>}
      {confirmDiscard
        ? <div className="card mobile-customer-discard">
          <p role="status">¿Descartar los datos del cliente?</p>
          <div><button className="btn secondary" type="button" onClick={toSearch}>Descartar</button><button className="btn primary" type="button" onClick={() => setConfirmDiscard(false)}>Seguir editando</button></div>
        </div>
        : <div className="mobile-customer-buttons">
          <button className="btn secondary" type="button" onClick={cancel} disabled={saving}>Cancelar</button>
          <button className="btn primary" type="submit" disabled={saving}><Check size={18} aria-hidden="true" />{saving ? 'Guardando…' : 'Guardar cliente'}</button>
        </div>}
    </form>
  </dialog>
}

export function MobileCustomers({manager = false}: {manager?: boolean}) {
  const [query] = useSearchParams()
  const selecting = query.get('nuevaVenta') === '1'
  const searchPath = selecting ? '/clientes?nuevaVenta=1' : '/clientes'
  const {pathname} = useLocation()
  if (pathname.replace(/\/$/, '') === '/clientes/nuevo') {
    return <NewCustomer selecting={selecting} searchPath={searchPath} />
  }
  return <CustomerSearch selecting={selecting} searchPath={searchPath} manager={manager} />
}
