import { ArrowLeft, ChevronLeft, ChevronRight, PackagePlus, Search, SlidersHorizontal } from 'lucide-react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { money } from '../../lib/format.js'
import { CatalogEmpty, CatalogState, ProductImage, StockBadge } from './components.js'
import { type CatalogProps, type Category, type Product, type ProductList, useCatalogResource, priceToCents } from './model.js'

export function Inventory({ role }: CatalogProps) {
  const [params, setParams] = useSearchParams()
  const categories = useCatalogResource<{ categories: Category[] }>('/categories')
  const categoryId = params.get('categoryId') || ''
  const subcategories = categories.data?.categories.find(category => String(category.id) === categoryId)?.subcategories || []
  const rawQuery = params.get('q') || ''
  const minCents = priceToCents(params.get('desde') || '')
  const maxCents = priceToCents(params.get('hasta') || '')
  const priceError = (params.get('desde') && minCents === undefined) || (params.get('hasta') && maxCents === undefined)
    ? 'Ingresa un precio válido con hasta dos decimales.'
    : minCents !== undefined && maxCents !== undefined && minCents > maxCents
      ? 'El precio máximo debe ser igual o mayor al mínimo.'
      : undefined
  const query = new URLSearchParams()
  for (const key of ['q', 'categoryId', 'subcategoryId', 'status', 'page']) {
    const value = params.get(key)
    if (value) query.set(key, value)
  }
  if (minCents !== undefined) query.set('minPriceCents', String(minCents))
  if (maxCents !== undefined) query.set('maxPriceCents', String(maxCents))
  const products = useCatalogResource<ProductList>(priceError ? null : `/products?${query}`, true)
  const inventorySearch = params.toString()
  const pageCount = products.data ? Math.max(1, Math.ceil(products.data.total / products.data.pageSize)) : 1

  function filter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    if (key === 'categoryId') next.delete('subcategoryId')
    setParams(next, { replace: true })
  }

  return <div className="catalog-page">
    <header className="catalog-heading">
      <h1>Inventario de productos</h1>
      {role === 'manager' && <Link className="btn catalog-button primary inventory-action" to="/inventario/mercaderia"><PackagePlus size={18} /> Registrar mercadería</Link>}
    </header>
    <section className="card catalog-panel" aria-labelledby="filters-heading">
      <div className="catalog-panel-header">
        <h2 id="filters-heading"><SlidersHorizontal size={18} /> Búsqueda y filtros</h2>
        {params.toString() && <button className="btn catalog-button text-button" onClick={() => setParams({}, { replace: true })}>Limpiar filtros</button>}
      </div>
      <label className="field catalog-field">
        <span>Buscar productos</span>
        <span className="catalog-search"><Search size={18} aria-hidden="true" /><input type="search" maxLength={100} placeholder="Buscar por nombre o código" value={rawQuery} onChange={event => filter('q', event.target.value)} /></span>
      </label>
      {categories.error && <p className="catalog-error" role="alert">{categories.error} <button className="btn catalog-button text-button" onClick={categories.reload}>Reintentar</button></p>}
      <div className="catalog-filters">
        <label className="field catalog-field">
          <span id="inventory-category-label">Categoría</span>
          <select aria-labelledby="inventory-category-label" value={categoryId} onChange={event => filter('categoryId', event.target.value)}>
            <option value="">Todas</option>
            {categories.data?.categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <label className="field catalog-field">
          <span id="inventory-subcategory-label">Subcategoría</span>
          <select aria-labelledby="inventory-subcategory-label" value={params.get('subcategoryId') || ''} onChange={event => filter('subcategoryId', event.target.value)} disabled={!categoryId}>
            <option value="">Todas</option>
            {subcategories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <fieldset className="catalog-price">
          <legend>Precio base</legend>
          <input aria-label="Precio mínimo" aria-invalid={Boolean(priceError)} placeholder="Mínimo" inputMode="decimal" value={params.get('desde') || ''} onChange={event => filter('desde', event.target.value)} />
          <input aria-label="Precio máximo" aria-invalid={Boolean(priceError)} placeholder="Máximo" inputMode="decimal" value={params.get('hasta') || ''} onChange={event => filter('hasta', event.target.value)} />
        </fieldset>
        <label className="field catalog-field">
          <span id="inventory-availability-label">Disponibilidad</span>
          <select aria-labelledby="inventory-availability-label" value={params.get('status') || ''} onChange={event => filter('status', event.target.value)}>
            <option value="">Todos</option>
            <option value="available">Disponible</option>
            <option value="low">Stock bajo</option>
            <option value="out">Agotado</option>
          </select>
        </label>
      </div>
      {priceError && <p className="catalog-error" role="alert">{priceError}</p>}
    </section>
    <section className="card catalog-panel inventory-results" aria-label="Resultados del inventario">
      <CatalogState loading={products.loading} error={products.error} retry={products.reload}>
        {products.data && <>
          <div className="catalog-panel-header">
            <h2 aria-live="polite">{products.data.total} {products.data.total === 1 ? 'producto' : 'productos'}</h2>
            <span className="catalog-muted">Precios sin IVA</span>
          </div>
          {products.data.products.length
            ? <>
                <div className="catalog-table-wrap">
                  <table className="catalog-table">
                    <thead><tr><th scope="col">Producto</th><th scope="col">Código</th><th scope="col">Categoría</th><th scope="col">Precio</th><th scope="col">Existencias</th><th scope="col">Disponibilidad</th><th scope="col">Acción</th></tr></thead>
                    <tbody>{products.data.products.map(product => <tr key={product.id}>
                      <td><div className="catalog-product-name"><ProductImage product={product} /><div><strong>{product.name}</strong><small>{product.subcategory}</small></div></div></td>
                      <td className="catalog-code">{product.code}</td>
                      <td>{product.category}</td>
                      <td><strong>{money(product.priceCents)}</strong></td>
                      <td>{product.stock}</td>
                      <td><StockBadge status={product.status} /></td>
                      <td><Link className="btn catalog-button small" to={String(product.id)} state={{ inventorySearch }} aria-label={`Ver detalle de ${product.name}`}>Ver detalle <ChevronRight size={15} /></Link></td>
                    </tr>)}</tbody>
                  </table>
                </div>
                <ul className="catalog-cards">
                  {products.data.products.map(product => <li key={product.id}>
                    <Link to={String(product.id)} state={{ inventorySearch }} className="catalog-product-card" aria-label={`Ver detalle de ${product.name}`}>
                      <ProductImage product={product} />
                      <span className="catalog-product-summary"><strong>{product.name}</strong><small>{product.code} · {product.category}</small><small>{product.stock} unidades</small></span>
                      <span className="catalog-product-price"><strong>{money(product.priceCents)}</strong><StockBadge status={product.status} /></span>
                      <ChevronRight className="catalog-card-arrow" size={16} aria-hidden="true" />
                    </Link>
                  </li>)}
                </ul>
              </>
            : <CatalogEmpty title="No hay productos con estos filtros."><button className="btn catalog-button" onClick={() => setParams({}, { replace: true })}>Limpiar filtros</button></CatalogEmpty>}
          {pageCount > 1 && <nav className="catalog-pagination" aria-label="Páginas del inventario">
            <button className="btn catalog-button" disabled={products.data.page <= 1} onClick={() => filter('page', String(products.data!.page - 1))}><ChevronLeft size={16} /> Anterior</button>
            <span>Página {products.data.page} de {pageCount}</span>
            <button className="btn catalog-button" disabled={products.data.page >= pageCount} onClick={() => filter('page', String(products.data!.page + 1))}>Siguiente <ChevronRight size={16} /></button>
          </nav>}
        </>}
      </CatalogState>
    </section>
  </div>
}

export function ProductDetail({ role }: CatalogProps) {
  const { id } = useParams()
  const { state } = useLocation()
  const inventoryPath = state?.inventorySearch ? `/inventario?${state.inventorySearch}` : '/inventario'
  const result = useCatalogResource<{ product: Product }>(id ? `/products/${encodeURIComponent(id)}` : null, true)
  const product = result.data?.product
  return <div className="catalog-page">
    <Link className="catalog-back" to={inventoryPath}><ArrowLeft size={17} /> Inventario de productos</Link>
    <CatalogState loading={result.loading} error={result.error} retry={result.reload}>
      {product && <section className="card catalog-panel catalog-detail">
        <ProductImage product={product} />
        <div>
          <span className="catalog-code">{product.code}</span>
          <h1>{product.name}</h1>
          <p className="catalog-muted">{product.category} / {product.subcategory}</p>
          <StockBadge status={product.status} />
          <p>{product.description || 'Este producto aún no tiene descripción.'}</p>
          <dl>
            <div><dt>Precio unitario sin IVA</dt><dd>{money(product.priceCents)}</dd></div>
            <div><dt>Existencias actuales</dt><dd>{product.stock} unidades</dd></div>
            <div><dt>Existencias mínimas</dt><dd>{product.minStock} unidades</dd></div>
          </dl>
          {role === 'manager' && <Link className="btn catalog-button primary" to={`/inventario/mercaderia?product=${product.id}`}><PackagePlus size={18} /> Actualizar existencias</Link>}
        </div>
      </section>}
    </CatalogState>
  </div>
}
