import { ArrowLeft, CircleCheck, ImagePlus, Plus, Save, Search, Trash2 } from 'lucide-react'
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, errorText, json } from '../../lib/api.js'
import { newOperationKey } from '../../lib/operation-key.js'
import { isAndroidApp } from '../../lib/platform.js'
import { CatalogState, ProductImage, StockBadge } from './components.js'
import { type CatalogProps, type Category, type Product, type ProductList, priceToCents, useCatalogResource } from './model.js'

const stockLimit = 999_999
const priceLimit = 9_999_999
const imageLimit = 2_000_000
const imageTypes = ['image/jpeg', 'image/png', 'image/webp']

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'))
    reader.readAsDataURL(file)
  })
}

export function Merchandise({ onChange }: CatalogProps) {
  const [params, setParams] = useSearchParams()
  const selected = params.get('product')
  const product = useCatalogResource<{ product: Product }>(selected ? `/products/${encodeURIComponent(selected)}` : null)
  const categories = useCatalogResource<{ categories: Category[] }>('/categories')
  return <div className="catalog-page">
    {!isAndroidApp && <>
      <Link className="catalog-back" to="/inventario"><ArrowLeft size={17} /> Inventario de productos</Link>
      <header className="catalog-heading"><div><h1>Registro de mercadería</h1><p>Registra un producto o actualiza los datos y las existencias del catálogo.</p></div></header>
    </>}
    <CatalogState loading={product.loading || categories.loading} error={product.error || categories.error} retry={() => { product.reload(); categories.reload() }}>
      {categories.data && (!selected || product.data) && <MerchandiseForm
        key={selected || 'new'}
        initial={selected ? product.data?.product : undefined}
        categories={categories.data.categories}
        onSelect={id => setParams(id ? { product: String(id) } : {})}
        onChange={onChange}
      />}
    </CatalogState>
  </div>
}

type MerchandiseValues = {
  code: string
  name: string
  categoryId: string
  subcategoryId: string
  price: string
  quantity: string
  minStock: string
  description: string
}

function fieldsFor(product?: Product): MerchandiseValues {
  return {
    code: product?.code ?? '',
    name: product?.name ?? '',
    categoryId: product ? String(product.categoryId) : '',
    subcategoryId: product ? String(product.subcategoryId) : '',
    price: product ? (product.priceCents / 100).toFixed(2).replace('.', ',') : '',
    quantity: product ? '' : '0',
    minStock: String(product?.minStock ?? 0),
    description: product?.description ?? '',
  }
}

function MerchandiseForm({ initial, categories, onSelect, onChange }: {
  initial?: Product
  categories: Category[]
  onSelect: (id?: number) => void
  onChange?: () => void
}) {
  const navigate = useNavigate()
  const [current, setCurrent] = useState(initial)
  const [values, setValues] = useState(() => fieldsFor(initial))
  const [searched, setSearched] = useState('')
  const [searchValue, setSearchValue] = useState('')
  const search = useCatalogResource<ProductList>(searched
    ? `/products?q=${encodeURIComponent(searched)}&pageSize=6`
    : null)
  const [image, setImage] = useState<string | null>()
  const [imageBusy, setImageBusy] = useState(false)
  const [imageError, setImageError] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)
  const savingLock = useRef(false)
  const pendingSave = useRef<{ signature: string; key: string } | undefined>(undefined)
  const fileInput = useRef<HTMLInputElement>(null)
  const selectedCategory = categories.find(category => String(category.id) === values.categoryId)
  const quantity = Number(values.quantity)
  const currentStock = current?.stock ?? 0
  const targetStock = currentStock + quantity
  const dirty = JSON.stringify(values) !== JSON.stringify(fieldsFor(current)) || image !== undefined
  const isTargetValid = Number.isInteger(quantity) && quantity >= 0 && targetStock <= stockLimit

  useEffect(() => {
    if (!isAndroidApp) return
    function beforeBack(event: Event) {
      if (savingLock.current || (dirty && !window.confirm('¿Descartar los cambios del registro?'))) event.preventDefault()
    }
    window.addEventListener('meraki:android-back', beforeBack)
    return () => window.removeEventListener('meraki:android-back', beforeBack)
  }, [dirty])

  function change(key: keyof MerchandiseValues, value: string) {
    setValues(previous => ({ ...previous, [key]: value, ...(key === 'categoryId' && { subcategoryId: '' }) }))
    setError('')
    setSuccess('')
  }

  function discardAllowed() {
    return !savingLock.current && (!dirty || window.confirm('¿Descartar los cambios del registro?'))
  }

  function selectProduct(id?: number) {
    if (!discardAllowed()) return
    setSearched('')
    setSearchValue('')
    if (!id && !initial) {
      setCurrent(undefined)
      setValues(fieldsFor())
      setImage(undefined)
      setError('')
      setSuccess('')
      return
    }
    if (id === current?.id) return
    onSelect(id)
  }

  async function loadImage(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setImageError('')
    setSuccess('')
    if (!imageTypes.includes(file.type) || file.size > imageLimit) {
      setImageError('Selecciona una imagen JPG, PNG o WebP de hasta 2 MB.')
      return
    }
    setImageBusy(true)
    try {
      setImage(await readImage(file))
    } catch {
      setImageError('No se pudo leer la imagen seleccionada.')
    } finally {
      setImageBusy(false)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingLock.current || imageBusy) return
    const priceCents = priceToCents(values.price)
    if (priceCents === undefined || priceCents < 1 || priceCents > priceLimit) {
      setError('Ingresa un precio entre USD 0,01 y USD 99.999,99, con hasta dos decimales.')
      return
    }
    if (!isTargetValid || !Number.isInteger(Number(values.minStock)) || Number(values.minStock) < 0 || Number(values.minStock) > stockLimit) {
      setError('Ingresa cantidades enteras entre 0 y 999.999. Verifica las existencias previstas.')
      return
    }
    const code = values.code.trim().toUpperCase()
    if (!/^[A-Z0-9][A-Z0-9._-]{1,39}$/.test(code)) {
      setError('El código debe tener de 2 a 40 caracteres. Usa letras, números, puntos, guiones o guiones bajos.')
      return
    }
    if (!values.name.trim() || !selectedCategory?.subcategories.some(item => String(item.id) === values.subcategoryId)) {
      setError('Completa el nombre y selecciona una categoría y su subcategoría.')
      return
    }
    savingLock.current = true
    setSaving(true)
    setError('')
    setSuccess('')
    const body = {
      code,
      name: values.name.trim(),
      categoryId: Number(values.categoryId),
      subcategoryId: Number(values.subcategoryId),
      description: values.description.trim(),
      priceCents,
      minStock: Number(values.minStock),
      ...(image !== undefined && (image !== null || current) ? { image } : {}),
      ...(current ? { quantity } : { stock: quantity }),
    }
    try {
      const endpoint = current ? `/products/${current.id}` : '/products'
      const options = json(current ? 'PATCH' : 'POST', body)
      const signature = `${endpoint}:${options.body}`
      if (pendingSave.current?.signature !== signature) {
        pendingSave.current = { signature, key: newOperationKey() }
      }
      const headers = new Headers(options.headers)
      headers.set('Idempotency-Key', pendingSave.current.key)
      const result = await api<{ product: Product }>(endpoint, { ...options, headers })
      pendingSave.current = undefined
      setCurrent(result.product)
      setValues(fieldsFor(result.product))
      setImage(undefined)
      setImageError('')
      setSuccess(`Registro guardado. Existencias: ${result.product.stock} unidades.`)
      onChange?.()
    } catch (problem) {
      setError(errorText(problem))
    } finally {
      setSaving(false)
      savingLock.current = false
    }
  }

  const previewImage = image === undefined ? current?.imageUrl : image
  const codeField = <label className="field catalog-field"><span>{isAndroidApp ? 'Código' : 'Código del producto'}</span><input required maxLength={40} name="code" autoComplete="off" value={values.code} onChange={event => change('code', event.target.value)} placeholder="Ej. BIS004" /></label>
  const nameField = <label className="field catalog-field"><span>Nombre del producto</span><input required maxLength={120} name="name" value={values.name} onChange={event => change('name', event.target.value)} placeholder="Ej. Aretes de plata" /></label>
  const categoryField = isAndroidApp
    ? <fieldset className="android-merch-category">
      <legend>Categoría</legend>
      <div className="android-catalog-options">
        {categories.map(category => <button type="button" key={category.id} className={`btn catalog-button ${values.categoryId === String(category.id) ? 'primary' : ''}`}
          aria-pressed={values.categoryId === String(category.id)} onClick={() => {
            if (values.categoryId !== String(category.id)) change('categoryId', String(category.id))
          }}>{category.name}</button>)}
      </div>
    </fieldset>
    : <label className="field catalog-field">
      <span id="merchandise-category-label">Categoría</span>
      <select aria-labelledby="merchandise-category-label" required value={values.categoryId} onChange={event => change('categoryId', event.target.value)}>
        <option value="">Selecciona una categoría</option>
        {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
      </select>
    </label>
  const subcategoryField = <label className="field catalog-field">
    <span id="merchandise-subcategory-label">Subcategoría</span>
    <select aria-labelledby="merchandise-subcategory-label" required value={values.subcategoryId} disabled={!selectedCategory} onChange={event => change('subcategoryId', event.target.value)}>
      <option value="">Selecciona una subcategoría</option>
      {selectedCategory?.subcategories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
    </select>
  </label>
  const descriptionField = <label className="field catalog-field merchandise-description"><span>Descripción <small>(opcional)</small></span><textarea rows={3} maxLength={500} value={values.description} onChange={event => change('description', event.target.value)} placeholder="Características del producto" /></label>
  const priceField = <label className="field catalog-field"><span>{isAndroidApp ? 'Precio (USD)' : 'Precio unitario sin IVA'}</span><span className="catalog-price-field"><span aria-hidden="true">$</span><input required inputMode="decimal" name="price" placeholder="0,00" value={values.price} onChange={event => change('price', event.target.value)} /></span></label>
  const quantityField = <label className="field catalog-field"><span>{current ? 'Cantidad recibida' : 'Cantidad inicial'}</span><input type="number" inputMode="numeric" min={0} max={stockLimit} step={1} value={values.quantity} onChange={event => change('quantity', event.target.value)} placeholder="0" /></label>
  const minimumField = <label className="field catalog-field"><span>{isAndroidApp ? 'Stock mínimo' : 'Existencias mínimas'}</span><input required type="number" inputMode="numeric" min={0} max={stockLimit} step={1} value={values.minStock} onChange={event => change('minStock', event.target.value)} /></label>
  const searchPanel = <section className="card catalog-panel merchandise-search" aria-labelledby="merchandise-search-heading">
      <h2 id="merchandise-search-heading">Datos del producto</h2>
      <form onSubmit={event => {
        event.preventDefault()
        const query = searchValue.trim()
        if (query === searched) search.reload()
        else setSearched(query)
      }} className="catalog-search-existing">
        <label className="field catalog-field">
          <span>Buscar producto existente</span>
          <span className="catalog-search"><Search size={18} aria-hidden="true" /><input type="search" maxLength={100} placeholder="Nombre o código del producto" value={searchValue} onChange={event => { setSearchValue(event.target.value); if (!event.target.value.trim()) setSearched('') }} /></span>
        </label>
        <button className="btn catalog-button" disabled={!searchValue.trim() || saving || imageBusy}>Buscar</button>
        <button className="btn catalog-button tinted" disabled={saving || imageBusy} type="button" onClick={() => selectProduct()}><Plus size={17} /> Nuevo producto</button>
      </form>
      {searched && <CatalogState loading={search.loading} error={search.error} retry={search.reload}>
        {search.data?.products.length
          ? <ul className="catalog-search-results">{search.data.products.map(product => <li key={product.id}>
            <button type="button" className="btn catalog-button" disabled={saving || imageBusy} onClick={() => selectProduct(product.id)}>
              <ProductImage product={product} /><span><strong>{product.name}</strong><small>{product.code} · {product.stock} unidades</small></span>
            </button>
          </li>)}</ul>
          : <p className="catalog-muted" role="status">No se encontraron productos para «{searched}».</p>}
      </CatalogState>}
    </section>
  return <div className="catalog-merchandise">
    {isAndroidApp ? <>
      <header className="android-catalog-heading">
        <button type="button" className="btn catalog-button tinted" onClick={() => { if (discardAllowed()) navigate('/inventario') }}><ArrowLeft size={17} aria-hidden="true" /> Volver</button>
        <h1>Mercadería</h1>
      </header>
      <details className="android-merch-search">
        <summary><Search size={18} aria-hidden="true" /> Buscar o cambiar producto</summary>
        {searchPanel}
      </details>
    </> : searchPanel}
    <form className="catalog-merch-grid" onSubmit={save}>
      <section className="card catalog-panel catalog-merch-fields" aria-label="Datos y cantidades">
        <div className="catalog-panel-header">
          <span className={`catalog-tag ${current ? 'existing' : ''}`}>{current ? 'Producto existente' : 'Nuevo producto'}</span>
          {current && <StockBadge status={current.status} />}
        </div>
        {isAndroidApp ? <div className="android-merch-fields">
          <div className="catalog-form-grid two">{codeField}{priceField}</div>
          {nameField}{categoryField}{subcategoryField}
          <div className="catalog-form-grid two">{quantityField}{minimumField}</div>
          <details className="android-merch-description">
            <summary>Descripción (opcional)</summary>
            {descriptionField}
          </details>
        </div> : <>
          <div className="catalog-form-grid two">{codeField}{nameField}{categoryField}{subcategoryField}</div>
          {descriptionField}
          <div className="catalog-form-grid three">{priceField}{quantityField}{minimumField}</div>
        </>}
        <p className="catalog-muted">Ingresa cantidades enteras. Si solo vas a editar los datos, deja la cantidad en cero.</p>
      </section>
      <aside className="catalog-merch-aside">
        <section className="card catalog-panel catalog-merch-image" aria-labelledby="merchandise-image-heading">
          <h2 id="merchandise-image-heading">Imagen del producto</h2>
          <ProductImage className="catalog-image-preview" product={{ code: values.code, name: values.name || 'Vista previa del producto', imageUrl: previewImage }} />
          <input ref={fileInput} type="file" accept={imageTypes.join(',')} hidden onChange={loadImage} />
          <button type="button" className="btn catalog-button" disabled={imageBusy || saving} onClick={() => fileInput.current?.click()}><ImagePlus size={17} /> {imageBusy ? 'Preparando imagen…' : 'Cargar imagen'}</button>
          {previewImage && <button type="button" className="btn catalog-button text-button" disabled={saving || imageBusy} onClick={() => { setImage(null); setImageError(''); setSuccess('') }}><Trash2 size={15} /> Quitar imagen</button>}
          <p className="catalog-muted">JPG, PNG o WebP · Máximo 2 MB</p>
          {imageError && <p className="catalog-error" role="alert">{imageError}</p>}
        </section>
        <section className="card catalog-panel catalog-stock-summary" aria-labelledby="stock-summary-heading">
          <h2 id="stock-summary-heading">{isAndroidApp ? 'Stock final' : 'Resumen de existencias'}</h2>
          {isAndroidApp ? <div className="android-stock-final">
            <output aria-label="Existencias previstas">{isTargetValid ? `${targetStock} unidades` : '—'}</output>
            <small>Stock actual: {currentStock}</small>
          </div> : <dl>
            <div><dt>Existencias actuales</dt><dd>{currentStock} unidades</dd></div>
            <div><dt>{current ? 'Cantidad recibida' : 'Cantidad inicial'}</dt><dd>{isTargetValid ? `${quantity} unidades` : '—'}</dd></div>
            <div><dt>Existencias previstas</dt><dd>{isTargetValid ? `${targetStock} unidades` : '—'}</dd></div>
          </dl>}
        </section>
      </aside>
      <div className="catalog-form-feedback">
        {error && <p className="catalog-error" role="alert">{error}</p>}
        {success && <p className="catalog-success" role="status"><CircleCheck size={18} /> {success}</p>}
        <div className="catalog-form-actions">
          <button type="button" className="btn catalog-button" disabled={saving} onClick={() => { if (discardAllowed()) navigate('/inventario') }}>Cancelar</button>
          <button className="btn catalog-button primary" disabled={saving || imageBusy}><Save size={17} /> {saving ? 'Guardando…' : isAndroidApp ? 'Guardar' : 'Guardar registro'}</button>
        </div>
      </div>
    </form>
  </div>
}
