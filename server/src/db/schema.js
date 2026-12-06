/**
 * Initializes the SQLite schema with foreign keys, constraints, and indexes.
 * Designed to be portable to MySQL or MongoDB.
 */
export function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('VISITOR', 'ADMIN', 'STAFF')) DEFAULT 'VISITOR',
      language TEXT NOT NULL DEFAULT 'en',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS exhibits (
      id TEXT PRIMARY KEY,
      tag_id TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      gallery TEXT NOT NULL,
      year TEXT NOT NULL,
      origin TEXT NOT NULL,
      image_urls TEXT NOT NULL DEFAULT '[]',
      audio_url TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS exhibit_translations (
      exhibit_id TEXT NOT NULL,
      language TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      PRIMARY KEY (exhibit_id, language),
      FOREIGN KEY (exhibit_id) REFERENCES exhibits(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS favourites (
      user_id TEXT NOT NULL,
      exhibit_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, exhibit_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (exhibit_id) REFERENCES exhibits(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS slots (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      capacity INTEGER NOT NULL CHECK(capacity >= 0),
      booked INTEGER NOT NULL DEFAULT 0 CHECK(booked >= 0),
      is_closed INTEGER NOT NULL DEFAULT 0,
      UNIQUE (date, start_time, end_time)
    );

    CREATE TABLE IF NOT EXISTS ticket_types (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL CHECK(price >= 0),
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      slot_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED')) DEFAULT 'PENDING',
      total_amount REAL NOT NULL CHECK(total_amount >= 0),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (slot_id) REFERENCES slots(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS booking_items (
      booking_id TEXT NOT NULL,
      ticket_type_id TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      unit_price REAL NOT NULL CHECK(unit_price >= 0),
      PRIMARY KEY (booking_id, ticket_type_id),
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
      FOREIGN KEY (ticket_type_id) REFERENCES ticket_types(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL,
      provider TEXT NOT NULL CHECK(provider IN ('RAZORPAY', 'MOCK')),
      order_id TEXT NOT NULL,
      payment_id TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('CREATED', 'PAID', 'FAILED', 'REFUNDED')) DEFAULT 'CREATED',
      amount REAL NOT NULL CHECK(amount >= 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      booking_id TEXT NOT NULL UNIQUE,
      qr_payload TEXT NOT NULL,
      used_at TEXT DEFAULT NULL,
      validated_by TEXT DEFAULT NULL,
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
      FOREIGN KEY (validated_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS scan_logs (
      id TEXT PRIMARY KEY,
      exhibit_id TEXT NOT NULL,
      user_id TEXT DEFAULT NULL,
      source TEXT NOT NULL CHECK(source IN ('QR', 'NFC', 'MANUAL')),
      scanned_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (exhibit_id) REFERENCES exhibits(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_exhibits_tag_id ON exhibits(tag_id);
    CREATE INDEX IF NOT EXISTS idx_exhibits_category ON exhibits(category);
    CREATE INDEX IF NOT EXISTS idx_slots_date ON slots(date);
    CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings(user_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_slot_id ON bookings(slot_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
    CREATE INDEX IF NOT EXISTS idx_payments_booking_id ON payments(booking_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_booking_id ON tickets(booking_id);
    CREATE INDEX IF NOT EXISTS idx_scan_logs_exhibit_id ON scan_logs(exhibit_id);
    CREATE INDEX IF NOT EXISTS idx_scan_logs_scanned_at ON scan_logs(scanned_at);
  `);
}
