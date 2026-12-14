export const MIGRATIONS: { id: number; name: string; statements: string[] }[] = [
  {
    id: 1,
    name: 'first version',
    statements: [
      `CREATE TABLE settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        store_name TEXT NOT NULL,
        hero_title TEXT NOT NULL,
        hero_text TEXT NOT NULL,
        story_title TEXT NOT NULL,
        story_text TEXT NOT NULL,
        qr_image_id TEXT,
        qr_is_sample INTEGER NOT NULL DEFAULT 0,
        account_name TEXT NOT NULL DEFAULT '',
        instructions TEXT NOT NULL DEFAULT '',
        delivery_enabled INTEGER NOT NULL DEFAULT 1,
        delivery_fee_centavos INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee_centavos >= 0),
        delivery_note TEXT NOT NULL DEFAULT '',
        pickup_enabled INTEGER NOT NULL DEFAULT 0,
        pickup_address TEXT NOT NULL DEFAULT '',
        storage_limit_mb INTEGER,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE TABLE social_links (
        position INTEGER PRIMARY KEY,
        label TEXT NOT NULL,
        url TEXT NOT NULL,
        is_sample INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE TABLE images (
        id TEXT PRIMARY KEY,
        purpose TEXT NOT NULL CHECK (purpose IN ('product', 'qr')),
        mime TEXT NOT NULL,
        bytes BLOB NOT NULL,
        width INTEGER NOT NULL,
        height INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE products (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        summary TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        price_centavos INTEGER NOT NULL CHECK (price_centavos > 0),
        unit TEXT NOT NULL,
        stock INTEGER NOT NULL CHECK (stock >= 0),
        hidden INTEGER NOT NULL DEFAULT 0,
        is_sample INTEGER NOT NULL DEFAULT 0,
        image_id TEXT,
        position INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE TABLE orders (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        token TEXT NOT NULL UNIQUE,
        token_hash TEXT NOT NULL UNIQUE,
        idempotency_key TEXT NOT NULL UNIQUE,
        request_hash TEXT NOT NULL,
        status TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        customer_name TEXT NOT NULL,
        mobile TEXT NOT NULL,
        method TEXT NOT NULL CHECK (method IN ('delivery', 'pickup')),
        address TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        host_note TEXT NOT NULL DEFAULT '',
        reason TEXT NOT NULL DEFAULT '',
        subtotal_centavos INTEGER NOT NULL CHECK (subtotal_centavos >= 0),
        delivery_fee_centavos INTEGER NOT NULL CHECK (delivery_fee_centavos >= 0),
        total_centavos INTEGER NOT NULL CHECK (total_centavos >= 0),
        stock_returned INTEGER NOT NULL DEFAULT 0,
        confirmed_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE INDEX orders_status ON orders (status, created_at)`,
      `CREATE INDEX orders_created ON orders (created_at)`,
      `CREATE TABLE order_items (
        order_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        product_id TEXT NOT NULL,
        name TEXT NOT NULL,
        unit TEXT NOT NULL,
        price_centavos INTEGER NOT NULL,
        qty INTEGER NOT NULL CHECK (qty > 0),
        line_total_centavos INTEGER NOT NULL,
        PRIMARY KEY (order_id, position)
      )`,
      `CREATE TABLE payment_submissions (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('gcash', 'reference')),
        value TEXT NOT NULL,
        result TEXT NOT NULL DEFAULT 'checking' CHECK (result IN ('checking', 'confirmed', 'not_found')),
        reason TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX payment_submissions_order ON payment_submissions (order_id, created_at)`,
      `CREATE INDEX payment_submissions_value ON payment_submissions (kind, value)`,
      `CREATE TABLE order_events (
        id INTEGER PRIMARY KEY,
        order_id TEXT NOT NULL,
        status TEXT NOT NULL,
        actor TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX order_events_order ON order_events (order_id, id)`,
      `CREATE TABLE admins (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY,
        admin_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      )`,
      `CREATE TABLE rate_limits (
        key TEXT PRIMARY KEY,
        count INTEGER NOT NULL,
        reset_at INTEGER NOT NULL
      )`,
      `CREATE TABLE export_batches (
        id TEXT PRIMARY KEY,
        from_day TEXT NOT NULL,
        to_day TEXT NOT NULL,
        order_count INTEGER NOT NULL,
        total_centavos INTEGER NOT NULL,
        file BLOB,
        downloaded_at INTEGER,
        cleared_at INTEGER,
        cleared_count INTEGER NOT NULL DEFAULT 0,
        cleared_centavos INTEGER NOT NULL DEFAULT 0,
        kept_count INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE export_batch_orders (
        batch_id TEXT NOT NULL,
        order_id TEXT NOT NULL,
        order_version INTEGER NOT NULL,
        PRIMARY KEY (batch_id, order_id)
      )`,
      `CREATE TABLE archived_orders (
        token_hash TEXT PRIMARY KEY,
        archived_at INTEGER NOT NULL
      )`,
      `INSERT INTO settings (id, store_name, hero_title, hero_text, story_title, story_text, updated_at)
       VALUES (1, 'The Principal Cynthia Collections', 'Straight from the source.',
        'All-natural products that come to you from the people who grow and make them. No middlemen in between.',
        'Fewer stops. Better for everyone.',
        'Most products change hands several times before they reach you, and every stop adds to the price. We go to the source ourselves, so you get top quality at a fairer price.',
        0)`,
    ],
  },
]
