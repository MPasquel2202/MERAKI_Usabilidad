import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.ts';
import { commercialSchema } from './commercial-schema.ts';
import { seedCommercial } from './commercial-sales.ts';
import { addDays, commercialDate, commercialDayStart } from './commercial-time.ts';
import { refreshAlert } from './inventory.ts';

export const demoPassword = 'MerakiDemo2026!';

export const databasePath = () => resolve(process.env.MERAKI_DB || 'server/data/meraki.sqlite');

const timestamp = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

export function transaction<T>(db: DatabaseSync, write: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = write();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function createDb(filename = databasePath()): DatabaseSync {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(filename, { enableForeignKeyConstraints: true, timeout: 5000 });
  try {
    db.exec('PRAGMA journal_mode = WAL');
    db.function('normalize', { deterministic: true }, (value) =>
      String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-EC'),
    );
    transaction(db, () => {
      const version = Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0);
      if (version > 2) throw new Error('La base de datos requiere una versión más reciente de MERAKI.');
      if (version === 0) migrateTo1(db);
      if (version < 2) {
        db.exec(`
          CREATE TABLE inventory_mutation_keys (
            user_id INTEGER NOT NULL REFERENCES users(id),
            request_key TEXT NOT NULL,
            fingerprint TEXT NOT NULL,
            product_snapshot TEXT NOT NULL CHECK (json_valid(product_snapshot)),
            PRIMARY KEY (user_id, request_key)
          ) STRICT;
          PRAGMA user_version = 2;
        `);
      }
    });
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

function migrateTo1(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    ) STRICT;
    CREATE TABLE users (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('manager', 'seller', 'cashier')),
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT ${timestamp}
    ) STRICT;
    CREATE TABLE sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX sessions_expiry ON sessions(expires_at);
    CREATE TABLE categories (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE
    ) STRICT;
    CREATE TABLE subcategories (
      id INTEGER PRIMARY KEY,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      name TEXT NOT NULL,
      UNIQUE(category_id, name)
    ) STRICT;
    CREATE TABLE products (
      id INTEGER PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      subcategory_id INTEGER NOT NULL REFERENCES subcategories(id),
      description TEXT NOT NULL DEFAULT '',
      image_path TEXT,
      price_cents INTEGER NOT NULL CHECK (price_cents BETWEEN 1 AND 9999999),
      stock INTEGER NOT NULL CHECK (stock BETWEEN 0 AND 999999),
      min_stock INTEGER NOT NULL CHECK (min_stock BETWEEN 0 AND 999999),
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT ${timestamp},
      updated_at TEXT NOT NULL DEFAULT ${timestamp}
    ) STRICT;
    CREATE INDEX products_subcategory ON products(subcategory_id, name);
    CREATE TABLE product_images (
      id TEXT PRIMARY KEY,
      product_id INTEGER NOT NULL UNIQUE REFERENCES products(id),
      content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
      bytes BLOB NOT NULL CHECK (length(bytes) BETWEEN 1 AND 2097152)
    ) STRICT;
  `);
  commercialSchema(db);
  db.exec(`
    CREATE TABLE inventory_movements (
      id INTEGER PRIMARY KEY,
      product_id INTEGER NOT NULL REFERENCES products(id),
      type TEXT NOT NULL CHECK (type IN ('initial', 'receipt', 'adjustment', 'sale')),
      signed_quantity INTEGER NOT NULL,
      previous_stock INTEGER NOT NULL CHECK (previous_stock BETWEEN 0 AND 999999),
      resulting_stock INTEGER NOT NULL CHECK (resulting_stock BETWEEN 0 AND 999999),
      user_id INTEGER NOT NULL REFERENCES users(id),
      sale_id INTEGER REFERENCES sales(id),
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT ${timestamp},
      CHECK (resulting_stock = previous_stock + signed_quantity),
      CHECK ((type = 'sale') = (sale_id IS NOT NULL))
    ) STRICT;
    CREATE INDEX stock_movements_product ON inventory_movements(product_id, created_at);
    CREATE TABLE alerts (
      id INTEGER PRIMARY KEY,
      product_id INTEGER NOT NULL REFERENCES products(id),
      type TEXT NOT NULL CHECK (type IN ('low', 'out')),
      created_at TEXT NOT NULL DEFAULT ${timestamp},
      resolved_at TEXT
    ) STRICT;
    CREATE UNIQUE INDEX alert_per_product ON alerts(product_id) WHERE resolved_at IS NULL;
    CREATE TABLE alert_reads (
      alert_id INTEGER NOT NULL REFERENCES alerts(id),
      user_id INTEGER NOT NULL REFERENCES users(id),
      read_at TEXT NOT NULL DEFAULT ${timestamp},
      PRIMARY KEY(alert_id, user_id)
    ) STRICT;
    PRAGMA user_version = 1;
  `);
}

const sampleProducts = [
  ['BIS001', 'Aretes de corazón', 'Bisutería', 'Aretes', 'Aretes con dije de corazón en acabado dorado.', 350, 25, 5],
  ['BIS002', 'Collar dorado', 'Bisutería', 'Collares', 'Cadena dorada fina de longitud regulable.', 750, 12, 5],
  ['BIS003', 'Pulsera de perlas', 'Bisutería', 'Pulseras', 'Pulsera de perlas sintéticas con broche regulable.', 500, 4, 5],
  ['MAQ001', 'Labial mate', 'Maquillaje', 'Labios', 'Labial de color rosa con acabado mate.', 450, 18, 5],
  ['MAQ002', 'Paleta de sombras', 'Maquillaje', 'Ojos', 'Paleta con tonos neutros cálidos y brillantes.', 850, 8, 3],
  ['MAQ003', 'Máscara de pestañas', 'Maquillaje', 'Ojos', 'Máscara negra con cepillo para definir las pestañas.', 650, 0, 3],
] as const;

export function isDemoDatabase(db: DatabaseSync): boolean {
  return Boolean(db.prepare("SELECT 1 FROM app_settings WHERE key = 'demo_seed_v1'").get());
}

export function seedDemo(db: DatabaseSync): boolean {
  return transaction(db, () => {
    if (isDemoDatabase(db)) return false;
    if (db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
      throw new Error('Usa una base de datos vacía para preparar los datos de demostración.');
    }
    const seededAt = commercialDayStart(addDays(commercialDate(), -14)).toISOString();
    const insertUser = db.prepare('INSERT INTO users(name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)');
    const manager = insertUser.run('Jordy Rivera', 'gerente@meraki.test', hashPassword(demoPassword), 'manager', seededAt).lastInsertRowid;
    insertUser.run('Sofía Ríos', 'vendedor@meraki.test', hashPassword(demoPassword), 'seller', seededAt);
    insertUser.run('Ana Ruiz', 'cajero@meraki.test', hashPassword(demoPassword), 'cashier', seededAt);
    for (const [code, name, category, subcategory, description, price, stock, minimum] of sampleProducts) {
      db.prepare('INSERT OR IGNORE INTO categories(name) VALUES (?)').run(category);
      const categoryId = Number(db.prepare('SELECT id FROM categories WHERE name = ?').get(category)?.id);
      db.prepare('INSERT OR IGNORE INTO subcategories(category_id, name) VALUES (?, ?)').run(categoryId, subcategory);
      const subcategoryId = Number(db.prepare('SELECT id FROM subcategories WHERE category_id = ? AND name = ?')
        .get(categoryId, subcategory)?.id);
      const inserted = db.prepare(`
        INSERT INTO products(code, name, subcategory_id, description, image_path, price_cents, stock, min_stock, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(code, name, subcategoryId, description, `/products/${code.toLowerCase()}.webp`, price, stock, minimum, seededAt, seededAt);

      db.prepare(`
        INSERT INTO inventory_movements(product_id, type, signed_quantity, previous_stock, resulting_stock, user_id, reason, created_at)
        VALUES (?, 'initial', ?, 0, ?, ?, 'Existencias iniciales de demostración', ?)
      `).run(inserted.lastInsertRowid, stock, stock, manager, seededAt);
    }
    seedCommercial(db);
    for (const { id } of db.prepare('SELECT id FROM products').all()) refreshAlert(db, Number(id));
    db.prepare("INSERT INTO app_settings(key, value) VALUES ('demo_seed_v1', '1')").run();
    return true;
  });
}
