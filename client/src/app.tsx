import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Bell, ChartNoAxesCombined, ChevronDown, CircleHelp, ClipboardList, Eye, EyeOff, Gem, House, LogOut, Menu, Package, PackagePlus, ReceiptText, ShoppingCart, Users, X } from 'lucide-react'
import { api, ApiError, errorText, json } from './lib/api.js'
import { useResource } from './lib/useResource.js'
import { roleNames, type User } from './types.js'
import { Inventory, ProductDetail, Merchandise, Alerts } from './features/catalog/index.js'
import { SaleFlow, InvoiceView, clearPendingSale } from './features/sales/index.js'
import { Dashboard, History, Reports } from './overview.js'

function Brand({ compact = false }: { compact?: boolean }) {
  return <div className={`brand ${compact ? 'brand-compact' : ''}`}>
    <span className="brand-symbol"><Gem size={22} strokeWidth={1.65} /></span>
    <span><strong>MERAKI</strong><small>COMERCIAL</small></span>
  </div>
}

function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [visible, setVisible] = useState(false)
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [help, setHelp] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setProblem('')
    setBusy(true)
    try {
      const { user } = await api<{ user: User }>('/auth/login', json('POST', {
        email: fields.get('email'), password: fields.get('password'), remember,
      }))
      onLogin(user)
    } catch (error) {
      setProblem(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  return <main className="login-screen">
    <section className="login-brand-panel" aria-label="MERAKI Comercial">
      <Brand />
      <div className="login-welcome"><h2>Le damos<br />la bienvenida</h2><p>Sistema de inventario y ventas</p></div>
      <div className="login-art" aria-hidden="true"><div className="login-art-inner"><Gem strokeWidth={0.65} /></div></div>
    </section>
    <div className="login-form-area">
      <section className="login-form">
        <h1>Iniciar sesión</h1>
        <p className="muted">Usa el correo asociado a tu cuenta.</p>
        <form onSubmit={submit}>
          <label className="field">Correo electrónico
            <input type="email" name="email" autoComplete="username" placeholder="nombre@meraki.test" required />
          </label>
          <div className="field"><label htmlFor="login-password">Contraseña</label>
            <span className="password-control">
              <input id="login-password" type={visible ? 'text' : 'password'} name="password" autoComplete="current-password" placeholder="Ingresa tu contraseña" required />
              <button type="button" className="icon-button" aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={19} /> : <Eye size={19} />}</button>
            </span>
          </div>
          <label className="remember"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /> Recordar sesión</label>
          {problem && <p className="notice error" role="alert">{problem}</p>}
          <button className="btn primary login-submit" disabled={busy}>{busy ? 'Validando…' : 'Iniciar sesión'} {!busy && <ArrowRight size={17} />}</button>
        </form>
        <button className="login-help" type="button" aria-expanded={help} onClick={() => setHelp(!help)}><CircleHelp size={16} /> Recuperar contraseña</button>
        {help && <p className="notice">La recuperación por correo está pendiente de configuración. Solicita ayuda a la persona responsable del sistema.</p>}
      </section>
    </div>
  </main>
}

const navigation = [
  { label: 'Inicio', mobile: 'Inicio', path: '/', Icon: House, main: true },
  { label: 'Inventario', mobile: 'Inventario', path: '/inventario', Icon: Package, main: true },
  { label: 'Mercadería', path: '/inventario/mercaderia', Icon: PackagePlus, manager: true },
  { label: 'Nueva venta', mobile: 'Ventas', path: '/ventas/nueva', Icon: ShoppingCart, main: true },
  { label: 'Clientes', path: '/ventas/nueva/cliente', Icon: Users },
  { label: 'Notificaciones', path: '/notificaciones', Icon: Bell },
  { label: 'Historial', path: '/historial', Icon: ClipboardList, manager: true },
  { label: 'Reportes', path: '/reportes', Icon: ChartNoAxesCombined, manager: true },
]

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
}

function Shell({ user, logout }: { user: User; logout: () => Promise<void> }) {
  const [menu, setMenu] = useState(false)
  const [profile, setProfile] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const [ending, setEnding] = useState(false)
  const location = useLocation()
  const links = navigation.filter(({ manager }) => !manager || user.role === 'manager')
  const counts = useResource<{ counts: { unread: number } }>('/alerts')
  const unread = counts.data?.counts.unread ?? 0
  const manager = user.role === 'manager'
  const isSection = (path: string) => location.pathname === path
    || (path === '/ventas/nueva' && location.pathname.startsWith('/ventas/nueva/') && !location.pathname.endsWith('/cliente'))
    || (path === '/inventario' && location.pathname.startsWith('/inventario/') && !location.pathname.endsWith('/mercaderia'))

  useEffect(() => { setMenu(false); setProfile(false) }, [location.pathname])

  useEffect(() => {
    const refresh = () => counts.refresh()
    window.addEventListener('focus', refresh)
    window.addEventListener('meraki:inventory-changed', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('meraki:inventory-changed', refresh)
    }
  }, [])

  useEffect(() => {
    if (!menu && !profile) return
    function close(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenu(false)
        setProfile(false)
      }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [menu, profile])

  async function endSession() {
    setEnding(true)
    setLogoutError('')
    try {
      await logout()
    } catch (error) {
      setLogoutError(errorText(error))
    } finally {
      setEnding(false)
    }
  }

  const logoutButton = <button className="shell-logout" type="button" onClick={endSession} disabled={ending}><LogOut size={18} />{ending ? 'Cerrando sesión…' : 'Cerrar sesión'}</button>

  return <div className="app-shell">
    <a className="skip-link" href="#contenido">Ir al contenido</a>
    <aside className="sidebar">
      <Link className="sidebar-brand" to="/" aria-label="MERAKI Comercial, inicio"><Brand /></Link>
      <nav className="side-nav" aria-label="Navegación principal">
        {links.map(({ label, path, Icon }) => <Link to={path} key={path} className={isSection(path) ? 'active' : undefined} aria-current={isSection(path) ? 'page' : undefined}><Icon size={19} strokeWidth={1.8} /><span>{label}</span>{path === '/notificaciones' && unread > 0 && <span className="side-count">{unread}</span>}</Link>)}
      </nav>
      <div className="sidebar-bottom">{logoutButton}</div>
    </aside>
    <div className="app-body">
      <header className="topbar">
        <Link to="/" className="mobile-brand" aria-label="MERAKI Comercial, inicio"><Brand compact /></Link>
        <span className="topbar-context">MERAKI Comercial</span>
        <div className="topbar-actions">
          <Link className="topbar-bell icon-button" to="/notificaciones" aria-label={unread ? `Notificaciones (${unread} sin leer)` : 'Notificaciones'}><Bell size={20} />{unread > 0 && <span className="bell-dot" />}</Link>
          <div className="profile-wrap">
            <button type="button" className="profile-button" aria-expanded={profile} aria-label={`Perfil de ${user.name}, ${roleNames[user.role]}`} onClick={() => setProfile(!profile)}>
              <span className="avatar">{initials(user.name)}</span>
              <span className="profile-name"><strong>{user.name}</strong><small>{roleNames[user.role]}</small></span>
              <ChevronDown size={16} className="profile-chevron" />
            </button>
            {profile && <div className="profile-popover card"><strong>{user.name}</strong><small>{roleNames[user.role]}</small>{logoutButton}</div>}
          </div>
        </div>
      </header>
      <main className="app-content" id="contenido" tabIndex={-1}>
        {logoutError && <p role="alert" className="notice error">{logoutError}</p>}
        <Routes>
          <Route index element={<Dashboard user={user} />} />
          <Route path="/inventario" element={<Inventory role={user.role} onChange={counts.refresh} />} />
          <Route path="/inventario/mercaderia" element={manager ? <Merchandise role={user.role} onChange={counts.refresh} /> : <Denied />} />
          <Route path="/inventario/:id" element={<ProductDetail role={user.role} onChange={counts.refresh} />} />
          <Route path="/notificaciones" element={<Alerts role={user.role} onChange={counts.refresh} />} />
          <Route path="/ventas/nueva/*" element={<SaleFlow userId={user.id} />} />
          <Route path="/facturas/:id" element={<InvoiceView />} />
          <Route path="/historial" element={manager ? <History /> : <Denied />} />
          <Route path="/reportes" element={manager ? <Reports /> : <Denied />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="*" element={<div className="card empty"><h1>Página no encontrada</h1><Link className="btn secondary" to="/">Volver al inicio</Link></div>} />
        </Routes>
      </main>
    </div>
    {menu && <div className="mobile-sheet-overlay" onClick={() => setMenu(false)}>
      <div className="mobile-sheet card" onClick={(event) => event.stopPropagation()}>
        <div className="sheet-heading"><h2>Más opciones</h2><button type="button" className="icon-button" aria-label="Cerrar opciones" onClick={() => setMenu(false)}><X size={20} /></button></div>
        <nav aria-label="Más opciones">
          {links.filter((item) => !item.main).map(({ path, label, Icon }) => <NavLink key={path} to={path}><Icon size={19} />{label}</NavLink>)}
        </nav>
        {logoutButton}
      </div>
    </div>}
    <nav className="bottom-nav" aria-label="Navegación móvil">
      {links.filter((item) => item.main).map(({ label, mobile, path, Icon }) => <Link to={path} aria-label={label} key={path} className={isSection(path) ? 'active' : undefined} aria-current={isSection(path) ? 'page' : undefined}><Icon size={21} strokeWidth={1.8} /><span>{mobile}</span></Link>)}
      <button type="button" className={menu ? 'active' : undefined} aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu size={21} /><span>Más</span></button>
    </nav>
  </div>
}

function Denied() {
  return <div className="card empty"><ReceiptText aria-hidden="true" /><h1>Acceso restringido</h1><p>Tu rol no tiene permiso para abrir esta página.</p><Link className="btn secondary" to="/">Volver al inicio</Link></div>
}

export function App() {
  const [identityOverride, setUser] = useState<User | null | undefined>(undefined)
  const location = useLocation()
  const navigate = useNavigate()
  const session = useResource<{ user: User }>('/auth/me')

  const user = identityOverride === undefined ? session.data?.user : identityOverride

  useEffect(() => {
    function expired() {
      setUser(null)
    }
    window.addEventListener('meraki:session-expired', expired)
    return () => window.removeEventListener('meraki:session-expired', expired)
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = 'MERAKI Comercial'
  }, [location.pathname])

  if (session.loading) return <main className="app-loading" role="status"><Brand /><span>Comprobando sesión…</span></main>

  if (!user) {
    if (location.pathname !== '/login') return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
    return <Login onLogin={(identity) => {
      setUser(identity)
      const from = location.state?.from
      navigate(typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/', { replace: true })
    }} />
  }

  return <Shell key={user.id} user={user} logout={async () => {
    try {
      await api('/auth/logout', json('POST'))
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error
    }
    clearPendingSale(user.id)
    setUser(null)
    navigate('/login', { replace: true, state: null })
  }} />
}
