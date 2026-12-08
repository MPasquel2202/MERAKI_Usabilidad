import type { DatabaseSync } from 'node:sqlite'

export function commercialSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE customers (
      id INTEGER PRIMARY KEY,
      identification TEXT NOT NULL UNIQUE CHECK(length(identification) = 10 AND identification NOT GLOB '*[^0-9]*'),
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    ) STRICT;

    CREATE TABLE sales (
      id INTEGER PRIMARY KEY,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      user_id INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL CHECK(status IN ('completed', 'cancelled')),
      subtotal_cents INTEGER NOT NULL CHECK(subtotal_cents > 0),
      tax_cents INTEGER NOT NULL CHECK(tax_cents >= 0),
      total_cents INTEGER NOT NULL CHECK(total_cents = subtotal_cents + tax_cents),
      tax_rate_bps INTEGER NOT NULL CHECK(tax_rate_bps BETWEEN 0 AND 10000),
      payment_method TEXT NOT NULL CHECK(payment_method IN ('cash', 'card', 'transfer')),
      received_cents INTEGER,
      change_cents INTEGER,
      idempotency_key TEXT NOT NULL,
      request_fingerprint TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, idempotency_key),
      CHECK (
        (payment_method = 'cash' AND received_cents IS NOT NULL AND change_cents IS NOT NULL
          AND received_cents >= total_cents AND change_cents = received_cents - total_cents)
        OR (payment_method <> 'cash' AND received_cents IS NULL AND change_cents IS NULL)
      )
    ) STRICT;

    CREATE TABLE sale_items (
      id INTEGER PRIMARY KEY,
      sale_id INTEGER NOT NULL REFERENCES sales(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      product_code_snapshot TEXT NOT NULL,
      product_name_snapshot TEXT NOT NULL,
      category_name_snapshot TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      unit_price_cents INTEGER NOT NULL CHECK(unit_price_cents > 0),
      line_subtotal_cents INTEGER NOT NULL CHECK(line_subtotal_cents = unit_price_cents * quantity),
      UNIQUE(sale_id, product_id)
    ) STRICT;

    CREATE TABLE invoices (
      id INTEGER PRIMARY KEY,
      sale_id INTEGER NOT NULL UNIQUE REFERENCES sales(id),
      number TEXT NOT NULL UNIQUE,
      sequence INTEGER NOT NULL UNIQUE CHECK(sequence BETWEEN 1 AND 999999999),
      issuer_snapshot TEXT NOT NULL CHECK(json_valid(issuer_snapshot)),
      customer_snapshot TEXT NOT NULL CHECK(json_valid(customer_snapshot)),
      fiscal_status TEXT NOT NULL CHECK(fiscal_status = 'SIMULADO'),
      created_at TEXT NOT NULL
    ) STRICT;

    CREATE INDEX sales_date_idx ON sales(created_at DESC, id DESC);
    CREATE INDEX sales_user_date_idx ON sales(user_id, created_at DESC);
    CREATE INDEX sales_customer_idx ON sales(customer_id);
    CREATE INDEX sale_items_product_idx ON sale_items(product_id);
  `)
}
