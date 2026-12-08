import { createHash, randomUUID } from 'node:crypto';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { managerOnly, userFrom } from './auth.ts';
import { transaction } from './db.ts';
import { HttpError, positiveId } from './http.ts';

const maxStock = 999_999;
const maxPrice = 9_999_999;
const maxImageBytes = 2 * 1024 * 1024;

type Product = {
  id: number;
  code: string;
  name: string;
  categoryId: number;
  category: string;
  subcategoryId: number;
  subcategory: string;
  description: string;
  imageUrl: string | null;
  priceCents: number;
  stock: number;
  minStock: number;
  status: 'available' | 'low' | 'out';
};

const status = "CASE WHEN p.stock = 0 THEN 'out' WHEN p.stock <= p.min_stock THEN 'low' ELSE 'available' END";
const productFields = `
  p.id, p.code, p.name, c.id AS categoryId, c.name AS category, s.id AS subcategoryId, s.name AS subcategory,
  p.description, p.image_path AS imageUrl, p.price_cents AS priceCents, p.stock, p.min_stock AS minStock,
  ${status} AS status
`;
const categoryJoins = 'JOIN subcategories s ON s.id = p.subcategory_id JOIN categories c ON c.id = s.category_id';

function findProduct(db: DatabaseSync, id: number): Product {
  const product = db.prepare(`
    SELECT ${productFields} FROM products p ${categoryJoins} WHERE p.id = ? AND p.active = 1
  `).get(id) as Product | undefined;
  if (!product) throw new HttpError(404, 'PRODUCTO_NO_ENCONTRADO', 'No encontramos ese producto.');
  return product;
}

function mutateInventory(db: DatabaseSync, req: Request, data: unknown, change: () => Product): Product {
  const key = req.get('Idempotency-Key');
  if (!key) return transaction(db, change);
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(key)) {
    throw new HttpError(400, 'CLAVE_INVALIDA', 'La clave de guardado no es válida.');
  }
  const userId = userFrom(req).id;
  const fingerprint = createHash('sha256').update(JSON.stringify([req.method, req.path, data])).digest('hex');
  return transaction(db, () => {
    const prior = db.prepare('SELECT fingerprint, product_snapshot FROM inventory_mutation_keys WHERE user_id = ? AND request_key = ?')
      .get(userId, key) as { fingerprint: string; product_snapshot: string } | undefined;
    if (prior) {
      if (prior.fingerprint !== fingerprint) {
        throw new HttpError(409, 'CLAVE_REUTILIZADA', 'Esta clave ya se usó para guardar otros datos.');
      }
      return JSON.parse(prior.product_snapshot) as Product;
    }
    const product = change();
    db.prepare('INSERT INTO inventory_mutation_keys VALUES (?, ?, ?, ?)')
      .run(userId, key, fingerprint, JSON.stringify(product));
    return product;
  });
}

export function refreshAlert(db: DatabaseSync, productId: number, createdAt = new Date().toISOString()): void {
  const product = db.prepare('SELECT stock, min_stock, active FROM products WHERE id = ?').get(productId) as
    { stock: number; min_stock: number; active: number } | undefined;
  if (!product) throw new Error('No se puede actualizar la alerta de un producto inexistente.');
  const type = !product.active || product.stock > product.min_stock ? null : product.stock === 0 ? 'out' : 'low';
  const currentAlert = db.prepare('SELECT id, type FROM alerts WHERE product_id = ? AND resolved_at IS NULL')
    .get(productId) as { id: number; type: 'low' | 'out' } | undefined;
  if (currentAlert?.type === type) return;
  if (currentAlert) db.prepare('UPDATE alerts SET resolved_at = ? WHERE id = ?').run(createdAt, currentAlert.id);
  if (type) db.prepare('INSERT INTO alerts(product_id, type, created_at) VALUES (?, ?, ?)').run(productId, type, createdAt);
}

const idQuery = z.string().regex(/^\d{1,15}$/).transform(Number).pipe(z.number().int().positive());
const priceQuery = z.string().regex(/^\d{1,15}$/).transform(Number).pipe(z.number().int().min(0).max(maxPrice));
const productQuery = z.object({
  q: z.string().trim().max(140).optional(),
  categoryId: idQuery.optional(),
  subcategoryId: idQuery.optional(),
  minPriceCents: priceQuery.optional(),
  maxPriceCents: priceQuery.optional(),
  status: z.enum(['available', 'low', 'out']).optional(),
  page: idQuery.optional(),
  pageSize: idQuery.pipe(z.number().int().max(100)).optional(),
});

const metadata = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._-]{1,39}$/),
  name: z.string().trim().min(1).max(140),
  categoryId: z.number().int().positive(),
  subcategoryId: z.number().int().positive(),
  description: z.string().trim().max(1000).optional(),
  priceCents: z.number().int().positive().max(maxPrice),
  minStock: z.number().int().min(0).max(maxStock),
  image: z.string().max(Math.ceil(maxImageBytes / 3) * 4 + 32).nullable().optional(),
});
const newProduct = metadata.extend({ stock: z.number().int().min(0).max(maxStock) }).strict();
const productUpdate = metadata.partial().extend({ quantity: z.number().int().min(0).max(maxStock).optional() }).strict();

function searchTerm(text: string): string {
  return '%' + text.replace(/[\\%_]/g, '\\$&') + '%';
}

function verifyCategory(db: DatabaseSync, categoryId: number, subcategoryId: number) {
  if (!db.prepare('SELECT 1 FROM subcategories WHERE id = ? AND category_id = ?').get(subcategoryId, categoryId)) {
    throw new HttpError(400, 'CATEGORIA_INVALIDA', 'Elige una subcategoría de la categoría seleccionada.', {
      subcategoryId: 'La subcategoría no corresponde a la categoría.',
    });
  }
}

function verifyCode(db: DatabaseSync, code: string, currentId = 0) {
  if (db.prepare('SELECT 1 FROM products WHERE code = ? AND id <> ?').get(code, currentId)) {
    throw new HttpError(409, 'CODIGO_DUPLICADO', 'Ya existe un producto con ese código.', { code: 'Usa un código único.' });
  }
}

function decodeImage(image: string | null | undefined) {
  if (image == null) return null;
  const data = /^data:(image\/(?:jpeg|png|webp));base64,([a-z\d+/]+={0,2})$/i.exec(image);
  const invalidImage = new HttpError(400, 'IMAGEN_INVALIDA', 'Elige una imagen PNG, JPEG o WebP de hasta 2 MB.', {
    image: 'El archivo no es una imagen válida de hasta 2 MB.',
  });
  if (!data || data[2].length % 4 !== 0) throw invalidImage;
  const bytes = Buffer.from(data[2], 'base64');
  if (bytes.length < 12 || bytes.length > maxImageBytes) throw invalidImage;

  const contentType = data[1].toLowerCase();
  const valid = (
    (contentType === 'image/png' && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
    (contentType === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes.at(-2) === 255 && bytes.at(-1) === 217) ||
    (contentType === 'image/webp' && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')
  );
  if (!valid) throw invalidImage;
  return { bytes, contentType };
}

function saveImage(db: DatabaseSync, productId: number, image: ReturnType<typeof decodeImage>) {
  db.prepare('DELETE FROM product_images WHERE product_id = ?').run(productId);
  const imageId = image ? randomUUID() : null;
  if (image) {
    db.prepare('INSERT INTO product_images(id, product_id, content_type, bytes) VALUES (?, ?, ?, ?)')
      .run(imageId, productId, image.contentType, image.bytes);
  }
  db.prepare('UPDATE products SET image_path = ? WHERE id = ?')
    .run(imageId ? `/api/product-images/${imageId}` : null, productId);
}

function receive(
  db: DatabaseSync,
  product: Product,
  quantity: number,
  userId: number,
  type: 'receipt' | 'adjustment',
  reason: string,
) {
  const stock = product.stock + quantity;
  if (stock < 0 || stock > maxStock) {
    throw new HttpError(400, 'STOCK_INVALIDO', 'Las existencias resultantes deben estar entre 0 y 999.999 unidades.', {
      quantity: 'Revisa la cantidad antes de guardar.',
    });
  }
  db.prepare('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?')
    .run(stock, new Date().toISOString(), product.id);
  db.prepare(`
    INSERT INTO inventory_movements(product_id, type, signed_quantity, previous_stock, resulting_stock, user_id, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(product.id, type, quantity, product.stock, stock, userId, reason);
}

export function inventoryRouter(db: DatabaseSync) {
  const router = Router();

  router.get('/categories', (_req, res) => {
    const categories = db.prepare('SELECT id, name FROM categories ORDER BY name').all();
    const children = db.prepare('SELECT id, name FROM subcategories WHERE category_id = ? ORDER BY name');
    res.json({ categories: categories.map(category => ({ ...category, subcategories: children.all(category.id) })) });
  });

  router.get('/products', (req, res) => {
    const filters = productQuery.parse(req.query);
    const { q, categoryId, subcategoryId, minPriceCents, maxPriceCents, pageSize = 12, page = 1 } = filters;
    if (minPriceCents !== undefined && maxPriceCents !== undefined && minPriceCents > maxPriceCents) {
      throw new HttpError(400, 'RANGO_INVALIDO', 'El precio mínimo debe ser menor o igual al máximo.');
    }
    const criteria = ['p.active = 1'];
    const values: SQLInputValue[] = [];
    if (q) {
      criteria.push("(normalize(p.name) LIKE normalize(?) ESCAPE '\\' OR normalize(p.code) LIKE normalize(?) ESCAPE '\\')");
      values.push(searchTerm(q), searchTerm(q));
    }
    if (categoryId !== undefined) { criteria.push('c.id = ?'); values.push(categoryId); }
    if (subcategoryId !== undefined) { criteria.push('s.id = ?'); values.push(subcategoryId); }
    if (minPriceCents !== undefined) { criteria.push('p.price_cents >= ?'); values.push(minPriceCents); }
    if (maxPriceCents !== undefined) { criteria.push('p.price_cents <= ?'); values.push(maxPriceCents); }
    if (filters.status) { criteria.push(`(${status}) = ?`); values.push(filters.status); }

    const from = `FROM products p ${categoryJoins} WHERE ${criteria.join(' AND ')}`;
    const total = Number(db.prepare(`SELECT COUNT(*) AS total ${from}`).get(...values)?.total ?? 0);
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, pageCount);
    const products = db.prepare(`SELECT ${productFields} ${from} ORDER BY p.code LIMIT ? OFFSET ?`)
      .all(...values, pageSize, (currentPage - 1) * pageSize);
    res.json({ products, total, page: currentPage, pageSize });
  });

  router.get('/products/:id', (req, res) => {
    res.json({ product: findProduct(db, positiveId(req.params.id)) });
  });

  router.post('/products', managerOnly, (req, res) => {
    const data = newProduct.parse(req.body);
    const image = decodeImage(data.image);
    const userId = userFrom(req).id;
    const product = mutateInventory(db, req, data, () => {
      verifyCategory(db, data.categoryId, data.subcategoryId);
      verifyCode(db, data.code);
      const result = db.prepare(`
        INSERT INTO products(code, name, subcategory_id, description, price_cents, stock, min_stock)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(data.code, data.name, data.subcategoryId, data.description ?? '', data.priceCents, data.stock, data.minStock);
      const productId = Number(result.lastInsertRowid);
      db.prepare(`
        INSERT INTO inventory_movements(product_id, type, signed_quantity, previous_stock, resulting_stock, user_id, reason)
        VALUES (?, 'initial', ?, 0, ?, ?, 'Alta de producto')
      `).run(productId, data.stock, data.stock, userId);
      if (image) saveImage(db, productId, image);
      refreshAlert(db, productId);
      return findProduct(db, productId);
    });
    res.status(201).json({ product });
  });

  router.patch('/products/:id', managerOnly, (req, res) => {
    const id = positiveId(req.params.id);
    const data = productUpdate.parse(req.body);
    const image = decodeImage(data.image);
    const userId = userFrom(req).id;
    const product = mutateInventory(db, req, data, () => {
      const current = findProduct(db, id);
      const categoryId = data.categoryId ?? current.categoryId;
      const subcategoryId = data.subcategoryId ?? current.subcategoryId;
      const code = data.code ?? current.code;
      verifyCategory(db, categoryId, subcategoryId);
      verifyCode(db, code, id);
      db.prepare(`
        UPDATE products SET code = ?, name = ?, subcategory_id = ?, description = ?, price_cents = ?, min_stock = ?,
          updated_at = ? WHERE id = ?
      `).run(code, data.name ?? current.name, subcategoryId, data.description ?? current.description,
        data.priceCents ?? current.priceCents, data.minStock ?? current.minStock, new Date().toISOString(), id);
      if (data.image !== undefined) saveImage(db, id, image);
      if (data.quantity) receive(db, current, data.quantity, userId, 'receipt', 'Recepción de mercadería');
      refreshAlert(db, id);
      return findProduct(db, id);
    });
    res.json({ product });
  });

  router.post('/products/:id/movements', managerOnly, (req, res) => {
    const id = positiveId(req.params.id);
    const data = z.object({
      type: z.enum(['receipt', 'adjustment']).default('receipt'),
      quantity: z.number().int().min(-maxStock).max(maxStock),
      reason: z.string().trim().max(240).optional(),
    }).strict().parse(req.body);
    if (data.quantity === 0 || (data.type === 'receipt' && data.quantity < 0)) {
      throw new HttpError(400, 'CANTIDAD_INVALIDA', 'Indica una cantidad entera válida para el movimiento.');
    }
    if (data.type === 'adjustment' && !data.reason) {
      throw new HttpError(400, 'MOTIVO_REQUERIDO', 'Indica el motivo del ajuste.');
    }
    const userId = userFrom(req).id;
    const product = mutateInventory(db, req, data, () => {
      const existing = findProduct(db, id);
      receive(db, existing, data.quantity, userId, data.type, data.reason || 'Recepción de mercadería');
      refreshAlert(db, id);
      return findProduct(db, id);
    });
    res.status(201).json({ product });
  });

  router.post('/products/:id/image', managerOnly, (req, res) => {
    const id = positiveId(req.params.id);
    const { image: data } = z.object({ image: metadata.shape.image.unwrap() }).parse(req.body);
    const image = decodeImage(data);
    const product = mutateInventory(db, req, data, () => {
      findProduct(db, id);
      saveImage(db, id, image);
      return findProduct(db, id);
    });
    res.json({ product });
  });

  router.get('/product-images/:key', (req, res) => {
    const image = db.prepare(`
      SELECT i.content_type, i.bytes FROM product_images i JOIN products p ON p.id = i.product_id
      WHERE i.id = ? AND p.active = 1
    `).get(req.params.key) as { content_type: string; bytes: Uint8Array } | undefined;
    if (!image) throw new HttpError(404, 'IMAGEN_NO_ENCONTRADA', 'La imagen ya no está disponible.');
    res.set('Content-Type', image.content_type).send(Buffer.from(image.bytes));
  });

  router.get('/alerts', (req, res) => {
    const { filter } = z.object({ filter: z.enum(['all', 'unread', 'low', 'out']).default('all') }).parse(req.query);
    const rows = db.prepare(`
      SELECT a.id AS alertId, a.type, a.created_at AS createdAt, r.alert_id IS NOT NULL AS isRead, ${productFields}
      FROM alerts a JOIN products p ON a.product_id = p.id ${categoryJoins}
      LEFT JOIN alert_reads r ON r.alert_id = a.id AND r.user_id = ?
      WHERE a.resolved_at IS NULL AND p.active = 1
      ORDER BY a.type = 'out' DESC, a.created_at DESC, a.id DESC
    `).all(userFrom(req).id) as unknown as (Product & { alertId: number; type: 'low' | 'out'; createdAt: string; isRead: number })[];
    const counts = { unread: 0, low: 0, out: 0 };
    const alerts = rows.flatMap(({ alertId, type, createdAt, isRead, ...product }) => {
      counts[type]++;
      if (!isRead) counts.unread++;
      if (filter === 'all' || filter === type || (filter === 'unread' && !isRead)) {
        return [{ id: alertId, type, createdAt, read: Boolean(isRead), product }];
      }
      return [];
    });
    res.json({ counts, alerts });
  });

  router.post('/alerts/:id/read', (req, res) => {
    const id = positiveId(req.params.id);
    if (!db.prepare('SELECT id FROM alerts WHERE id = ?').get(id)) {
      throw new HttpError(404, 'ALERTA_NO_ENCONTRADA', 'La notificación ya no está disponible.');
    }
    db.prepare('INSERT OR IGNORE INTO alert_reads(alert_id, user_id) VALUES (?, ?)').run(id, userFrom(req).id);
    res.sendStatus(204);
  });

  return router;
}
