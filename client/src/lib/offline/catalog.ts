import { z } from 'zod'
import type { Category, Product } from '../../features/catalog/model.js'
import { newOperationKey } from '../operation-key.js'
import { OfflineError, type OfflineRequest } from './protocol.js'

const maxStock = 999_999
const maxPrice = 9_999_999
const maxImageBytes = 2 * 1024 * 1024

export type CatalogAlert = {
  id: number
  productId: number
  type: 'low' | 'out'
  createdAt: string
  readBy: number[]
}

export interface CatalogState {
  categories: Category[]
  products: Product[]
  alerts: CatalogAlert[]
  nextAlertId: number
  images: Record<string, { type: string; bytes: Uint8Array<ArrayBuffer> }>
  inventoryKeys: Record<string, { fingerprint: string; product: Product }>
}

const sampleProducts = [
  ['BIS001', 'Aretes de corazón', 1, 1, 'Aretes con dije de corazón en acabado dorado.', 350, 25, 5],
  ['BIS002', 'Collar dorado', 1, 2, 'Cadena dorada fina de longitud regulable.', 750, 12, 5],
  ['BIS003', 'Pulsera de perlas', 1, 3, 'Pulsera de perlas sintéticas con broche regulable.', 500, 4, 5],
  ['MAQ001', 'Labial mate', 2, 4, 'Labial de color rosa con acabado mate.', 450, 18, 5],
  ['MAQ002', 'Paleta de sombras', 2, 5, 'Paleta con tonos neutros cálidos y brillantes.', 850, 8, 3],
  ['MAQ003', 'Máscara de pestañas', 2, 5, 'Máscara negra con cepillo para definir las pestañas.', 650, 0, 3],
] as const

const idQuery = z.string().regex(/^\d{1,15}$/).transform(Number).pipe(z.number().int().positive())
const priceQuery = z.string().regex(/^\d{1,15}$/).transform(Number).pipe(z.number().int().min(0).max(maxPrice))
const productQuery = z.object({
  q: z.string().trim().max(140).optional(),
  categoryId: idQuery.optional(),
  subcategoryId: idQuery.optional(),
  minPriceCents: priceQuery.optional(),
  maxPriceCents: priceQuery.optional(),
  status: z.enum(['available', 'low', 'out']).optional(),
  page: idQuery.optional(),
  pageSize: idQuery.pipe(z.number().int().max(100)).optional(),
})

const imageInput = z.string().max(Math.ceil(maxImageBytes / 3) * 4 + 32).nullable()
const stockInput = z.number().int().min(0).max(maxStock)
const metadata = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._-]{1,39}$/),
  name: z.string().trim().min(1).max(140),
  categoryId: z.number().int().positive(),
  subcategoryId: z.number().int().positive(),
  description: z.string().trim().max(1000).optional(),
  priceCents: z.number().int().positive().max(maxPrice),
  minStock: stockInput,
  image: imageInput.optional(),
})
const newProduct = metadata.extend({ stock: stockInput }).strict()
const productUpdate = metadata.partial().extend({ quantity: stockInput.optional() }).strict()
const movement = z.object({
  type: z.enum(['receipt', 'adjustment']).default('receipt'),
  quantity: z.number().int().min(-maxStock).max(maxStock),
  reason: z.string().trim().max(240).optional(),
}).strict()

function productStatus(product: Pick<Product, 'stock' | 'minStock'>): Product['status'] {
  if (product.stock === 0) return 'out'
  return product.stock <= product.minStock ? 'low' : 'available'
}

function categoryFields(state: CatalogState, categoryId: number, subcategoryId: number) {
  const category = state.categories.find((item) => item.id === categoryId)
  const subcategory = category?.subcategories.find((item) => item.id === subcategoryId)
  if (!category || !subcategory) {
    throw new OfflineError(400, 'CATEGORIA_INVALIDA', 'Elige una subcategoría de la categoría seleccionada.')
  }
  return { categoryId, category: category.name, subcategoryId, subcategory: subcategory.name }
}

export function seedCatalog(): CatalogState {
  const state: CatalogState = {
    categories: [
      { id: 1, name: 'Bisutería', subcategories: [
        { id: 1, name: 'Aretes' }, { id: 2, name: 'Collares' }, { id: 3, name: 'Pulseras' },
      ] },
      { id: 2, name: 'Maquillaje', subcategories: [{ id: 4, name: 'Labios' }, { id: 5, name: 'Ojos' }] },
    ],
    products: [],
    alerts: [],
    nextAlertId: 1,
    images: {},
    inventoryKeys: {},
  }
  for (const [code, name, categoryId, subcategoryId, description, priceCents, stock, minStock] of sampleProducts) {
    const product = {
      id: state.products.length + 1, code, name, description, priceCents, stock, minStock,
      imageUrl: `/products/${code.toLowerCase()}.webp`,
      status: productStatus({ stock, minStock }),
      ...categoryFields(state, categoryId, subcategoryId),
    }
    state.products.push(product)
    refreshCatalogAlert(state, product)
  }
  return state
}

export function refreshCatalogAlert(state: CatalogState, product: Product) {
  product.status = productStatus(product)
  const active = state.alerts.find((alert) => alert.productId === product.id)
  if (active?.type === product.status) return

  if (active) state.alerts.splice(state.alerts.indexOf(active), 1)
  if (product.status !== 'available') {
    state.alerts.push({
      id: state.nextAlertId++, productId: product.id, type: product.status,
      createdAt: new Date().toISOString(), readBy: [],
    })
  }
}

function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-EC')
}

function listProducts(state: CatalogState, search: URLSearchParams) {
  const { q, categoryId, subcategoryId, minPriceCents, maxPriceCents, pageSize = 12, page = 1, status } =
    productQuery.parse(Object.fromEntries(search))
  if (minPriceCents !== undefined && maxPriceCents !== undefined && minPriceCents > maxPriceCents) {
    throw new OfflineError(400, 'RANGO_INVALIDO', 'El precio mínimo debe ser menor o igual al máximo.')
  }

  const text = q ? normalize(q) : ''
  const all = state.products.filter((product) =>
    (!text || normalize(product.name).includes(text) || normalize(product.code).includes(text)) &&
    (categoryId === undefined || product.categoryId === categoryId) &&
    (subcategoryId === undefined || product.subcategoryId === subcategoryId) &&
    (minPriceCents === undefined || product.priceCents >= minPriceCents) &&
    (maxPriceCents === undefined || product.priceCents <= maxPriceCents) &&
    (status === undefined || product.status === status),
  ).sort((a, b) => a.code.localeCompare(b.code))
  const currentPage = Math.min(page, Math.max(1, Math.ceil(all.length / pageSize)))
  const offset = (currentPage - 1) * pageSize
  return { products: all.slice(offset, offset + pageSize), pageSize, page: currentPage, total: all.length }
}

function findProduct(state: CatalogState, rawId: string) {
  const id = idQuery.parse(rawId)
  const product = state.products.find((item) => item.id === id)
  if (!product) throw new OfflineError(404, 'PRODUCTO_NO_ENCONTRADO', 'No encontramos ese producto.')
  return product
}

function requireManager(request: OfflineRequest) {
  if (request.user.role !== 'manager') {
    throw new OfflineError(403, 'PERMISO_INSUFICIENTE', 'Esta acción requiere el rol de gerente.')
  }
}

function uniqueCode(state: CatalogState, code: string, except?: number) {
  if (state.products.some((product) => product.code === code && product.id !== except)) {
    throw new OfflineError(409, 'CODIGO_DUPLICADO', 'Ya existe un producto con ese código.')
  }
}

function decodeImage(image: string | null) {
  if (image === null) return null
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z\d+/]+={0,2})$/i.exec(image)
  const invalid = new OfflineError(400, 'IMAGEN_INVALIDA', 'Elige una imagen PNG, JPEG o WebP de hasta 2 MB.')
  if (!match || match[2].length % 4 !== 0) throw invalid
  const bytes = Uint8Array.from(atob(match[2]), (character) => character.charCodeAt(0))
  const type = match[1].toLowerCase()
  if (bytes.length < 12 || bytes.length > maxImageBytes) throw invalid

  const valid = (
    (type === 'image/png' && [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) ||
    (type === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes.at(-2) === 255 && bytes.at(-1) === 217) ||
    (type === 'image/webp' && String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP')
  )
  if (!valid) throw invalid
  return { type, bytes }
}

const imagePath = '/api/product-images/'

function saveImage(state: CatalogState, product: Product, data: ReturnType<typeof decodeImage>) {
  if (product.imageUrl?.startsWith(imagePath)) delete state.images[product.imageUrl.slice(imagePath.length)]
  product.imageUrl = null
  if (data) {
    const key = newOperationKey()
    state.images[key] = data
    product.imageUrl = `${imagePath}${key}`
  }
}

function withInventoryKey(state: CatalogState, request: OfflineRequest, parsed: unknown, apply: () => Product) {
  const key = request.headers.get('Idempotency-Key')
  if (!key) return apply()
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(key)) {
    throw new OfflineError(400, 'CLAVE_INVALIDA', 'La clave de guardado no es válida.')
  }
  const userKey = `${request.user.id}:${key}`
  const fingerprint = JSON.stringify([request.method, request.path, parsed])
  const previous = state.inventoryKeys[userKey]
  if (previous) {
    if (previous.fingerprint !== fingerprint) {
      throw new OfflineError(409, 'CLAVE_REUTILIZADA', 'Esta clave ya se usó para guardar otros datos.')
    }
    return previous.product
  }
  const product = apply()
  state.inventoryKeys[userKey] = { fingerprint, product: { ...product } }
  return product
}

function createProduct(state: CatalogState, request: OfflineRequest) {
  const { image, ...data } = newProduct.parse(request.body)
  return withInventoryKey(state, request, { ...data, image }, () => {
    const classification = categoryFields(state, data.categoryId, data.subcategoryId)
    uniqueCode(state, data.code)
    const product: Product = {
      ...data, ...classification, id: state.products.length + 1, description: data.description ?? '',
      imageUrl: null, status: productStatus(data),
    }
    if (image != null) saveImage(state, product, decodeImage(image))
    state.products.push(product)
    refreshCatalogAlert(state, product)
    return product
  })
}

function addStock(product: Product, quantity: number) {
  const total = product.stock + quantity
  if (total < 0 || total > maxStock) {
    throw new OfflineError(400, 'STOCK_INVALIDO', 'Las existencias resultantes deben estar entre 0 y 999.999 unidades.')
  }
  product.stock = total
}

function updateProduct(state: CatalogState, request: OfflineRequest, id: string) {
  const { image, quantity, ...data } = productUpdate.parse(request.body)
  return withInventoryKey(state, request, { ...data, image, quantity }, () => {
    const product = findProduct(state, id)
    const classification = categoryFields(state, data.categoryId ?? product.categoryId, data.subcategoryId ?? product.subcategoryId)
    if (data.code !== undefined) uniqueCode(state, data.code, product.id)
    const decodedImage = image === undefined ? undefined : decodeImage(image)
    if (quantity !== undefined) addStock(product, quantity)
    Object.assign(product, data, classification)
    if (decodedImage !== undefined) saveImage(state, product, decodedImage)
    refreshCatalogAlert(state, product)
    return product
  })
}

function receiveProduct(state: CatalogState, request: OfflineRequest, id: string) {
  const data = movement.parse(request.body)
  if (data.quantity === 0 || (data.type === 'receipt' && data.quantity < 0)) {
    throw new OfflineError(400, 'CANTIDAD_INVALIDA', 'Indica una cantidad entera válida para el movimiento.')
  }
  if (data.type === 'adjustment' && !data.reason) {
    throw new OfflineError(400, 'MOTIVO_REQUERIDO', 'Indica el motivo del ajuste.')
  }

  return withInventoryKey(state, request, data, () => {
    const product = findProduct(state, id)
    addStock(product, data.quantity)
    refreshCatalogAlert(state, product)
    return product
  })
}

function listAlerts(state: CatalogState, request: OfflineRequest) {
  const filter = z.enum(['all', 'unread', 'low', 'out']).default('all').parse(request.query.get('filter') ?? undefined)
  const counts = { unread: 0, low: 0, out: 0 }
  const byId = new Map(state.products.map((product) => [product.id, product]))
  const sorted = state.alerts.slice().sort((left, right) =>
    Number(right.type === 'out') - Number(left.type === 'out') || right.id - left.id,
  )
  const alerts = sorted.flatMap((alert) => {
    const product = byId.get(alert.productId)
    if (!product) return []
    const read = alert.readBy.includes(request.user.id)
    counts[alert.type]++
    if (!read) counts.unread++
    if (filter !== 'all' && filter !== alert.type && !(filter === 'unread' && !read)) return []

    return [{ product, id: alert.id, type: alert.type, createdAt: alert.createdAt, read }]
  })
  return { alerts, counts }
}

export function catalogRoute(state: CatalogState, request: OfflineRequest): Response | undefined {
  const { path, method } = request
  if (method === 'GET') {
    if (path === '/api/categories') return Response.json({ categories: state.categories })
    if (path === '/api/products') return Response.json(listProducts(state, request.query))
    if (path === '/api/alerts') return Response.json(listAlerts(state, request))
    if (path.startsWith(imagePath)) {
      const key = path.slice(imagePath.length)
      if (!Object.hasOwn(state.images, key)) {
        throw new OfflineError(404, 'IMAGEN_NO_ENCONTRADA', 'La imagen ya no está disponible.')
      }
      const { type, bytes } = state.images[key]
      return new Response(bytes, { headers: { 'Content-Type': type } })
    }
  }
  if (method === 'POST' && path === '/api/products') {
    requireManager(request)
    return Response.json({ product: createProduct(state, request) }, { status: 201 })
  }

  const productRoute = /^\/api\/products\/([^/]+)(?:\/(movements|image))?$/.exec(path)
  if (productRoute) {
    const [, id, operation] = productRoute
    if (method === 'GET' && !operation) return Response.json({ product: findProduct(state, id) })
    if (method === 'PATCH' && !operation) {
      requireManager(request)
      return Response.json({ product: updateProduct(state, request, id) })
    }
    if (method === 'POST' && operation === 'movements') {
      requireManager(request)
      return Response.json({ product: receiveProduct(state, request, id) }, { status: 201 })
    }
    if (method === 'POST' && operation === 'image') {
      requireManager(request)
      const { image } = z.object({ image: imageInput }).parse(request.body)
      const product = withInventoryKey(state, request, image, () => {
        const existing = findProduct(state, id)
        saveImage(state, existing, decodeImage(image))
        return existing
      })
      return Response.json({ product })
    }
  }

  const readAlert = /^\/api\/alerts\/([^/]+)\/read$/.exec(path)
  if (method === 'POST' && readAlert) {
    const id = idQuery.parse(readAlert[1])
    const alert = state.alerts.find((item) => item.id === id)
    if (!alert) throw new OfflineError(404, 'ALERTA_NO_ENCONTRADA', 'La notificación ya no está disponible.')
    if (!alert.readBy.includes(request.user.id)) alert.readBy.push(request.user.id)
    return new Response(null, { status: 204 })
  }
}
