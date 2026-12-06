import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from './database.js';
import { SEED_EXHIBITS } from './seedData.js';
import { signTicketPayload } from '../services/qrService.js';
import { getLocalDateStr } from '../utils/date.js';

export async function runSeed() {
  const db = getDb();

  console.log('Seeding Smart Museum Guide database...');

  // 1. Seed Users (Visitor, Admin, Gate Staff)
  const users = [
    {
      name: 'Aarav Mehta',
      email: 'visitor@museum.local',
      pass: 'Visitor@123',
      role: 'VISITOR',
      language: 'en',
    },
    {
      name: 'Dr. Kavita Rao',
      email: 'admin@museum.local',
      pass: 'Admin@123',
      role: 'ADMIN',
      language: 'en',
    },
    {
      name: 'Rohan Deshmukh',
      email: 'staff@museum.local',
      pass: 'Staff@123',
      role: 'STAFF',
      language: 'en',
    },
  ];

  const userIds = {};
  for (const u of users) {
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(u.email);
    if (existing) {
      userIds[u.role] = existing.id;
    } else {
      const id = uuidv4();
      const hash = await bcrypt.hash(u.pass, 10);
      db.prepare(
        `INSERT INTO users (id, name, email, password_hash, role, language, active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`
      ).run(id, u.name, u.email, hash, u.role, u.language);
      userIds[u.role] = id;
    }
  }

  // 2. Seed Exhibits & Translations
  const exhibitIds = [];
  for (const item of SEED_EXHIBITS) {
    const existing = db.prepare('SELECT id FROM exhibits WHERE tag_id = ?').get(item.tag_id);
    let exhibitId;
    if (existing) {
      exhibitId = existing.id;
    } else {
      exhibitId = uuidv4();
      db.prepare(
        `INSERT INTO exhibits (id, tag_id, category, gallery, year, origin, image_urls, audio_url, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, '', 1)`
      ).run(
        exhibitId,
        item.tag_id,
        item.category,
        item.gallery,
        item.year,
        item.origin,
        JSON.stringify(item.image_urls)
      );

      const insertTrans = db.prepare(
        `INSERT OR REPLACE INTO exhibit_translations (exhibit_id, language, title, description)
         VALUES (?, ?, ?, ?)`
      );
      for (const [lang, t] of Object.entries(item.translations)) {
        insertTrans.run(exhibitId, lang, t.title, t.description);
      }
    }
    exhibitIds.push(exhibitId);
  }

  // 3. Seed Ticket Types
  const ticketTypes = [
    { name: 'Adult', description: 'Standard adult entry (18–59 yrs)', price: 150 },
    { name: 'Child', description: 'Ages 5–17 (under 5 free)', price: 75 },
    { name: 'Senior', description: 'Senior citizens (60+ yrs)', price: 90 },
    { name: 'Foreign Visitor', description: 'International guest pass with audio guide', price: 500 },
  ];

  const ticketTypeIds = {};
  for (const tt of ticketTypes) {
    const existing = db.prepare('SELECT id FROM ticket_types WHERE name = ?').get(tt.name);
    if (existing) {
      ticketTypeIds[tt.name] = existing.id;
    } else {
      const id = uuidv4();
      db.prepare(
        `INSERT INTO ticket_types (id, name, description, price, active)
         VALUES (?, ?, ?, ?, 1)`
      ).run(id, tt.name, tt.description, tt.price);
      ticketTypeIds[tt.name] = id;
    }
  }

  // 4. Seed Slots for past 4 days + next 14 days
  const windows = [
    { start_time: '09:30', end_time: '11:30' },
    { start_time: '11:30', end_time: '13:30' },
    { start_time: '14:00', end_time: '16:00' },
    { start_time: '16:00', end_time: '18:00' },
  ];

  const today = new Date();
  const createdSlots = [];
  for (let offset = -4; offset <= 14; offset++) {
    const d = new Date(today);
    d.setDate(today.getDate() + offset);
    const dateStr = getLocalDateStr(d);

    for (const w of windows) {
      let slot = db
        .prepare('SELECT * FROM slots WHERE date = ? AND start_time = ? AND end_time = ?')
        .get(dateStr, w.start_time, w.end_time);
      if (!slot) {
        const id = uuidv4();
        db.prepare(
          `INSERT INTO slots (id, date, start_time, end_time, capacity, booked, is_closed)
           VALUES (?, ?, ?, ?, 40, 0, 0)`
        ).run(id, dateStr, w.start_time, w.end_time);
        slot = db.prepare('SELECT * FROM slots WHERE id = ?').get(id);
      }
      createdSlots.push(slot);
    }
  }

  // 5. Seed Sample Bookings & Scan Logs if none exist
  const bookingCount = db.prepare('SELECT COUNT(*) AS c FROM bookings').get().c;
  if (bookingCount === 0 && createdSlots.length > 0) {
    const sampleBookings = [
      { slotIdx: 2, adult: 2, child: 1, used: true },
      { slotIdx: 6, adult: 3, child: 0, used: true },
      { slotIdx: 10, adult: 2, child: 2, used: true },
      { slotIdx: 16, adult: 2, child: 0, used: false }, // Today's upcoming sample ticket
      { slotIdx: 22, adult: 1, child: 1, used: false },
    ];

    for (const sb of sampleBookings) {
      const slot = createdSlots[Math.min(sb.slotIdx, createdSlots.length - 1)];
      const totalQty = sb.adult + sb.child;
      const totalAmount = sb.adult * 150 + sb.child * 75;
      const bookingId = `SMG-${uuidv4().slice(0, 8).toUpperCase()}`;

      db.prepare(
        `INSERT INTO bookings (id, user_id, slot_id, status, total_amount, expires_at, created_at)
         VALUES (?, ?, ?, 'CONFIRMED', ?, datetime('now', '+1 day'), datetime(? || ' 09:00:00'))`
      ).run(bookingId, userIds.VISITOR, slot.id, totalAmount, slot.date);

      if (sb.adult > 0) {
        db.prepare(
          `INSERT INTO booking_items (booking_id, ticket_type_id, quantity, unit_price)
           VALUES (?, ?, ?, 150)`
        ).run(bookingId, ticketTypeIds.Adult, sb.adult);
      }
      if (sb.child > 0) {
        db.prepare(
          `INSERT INTO booking_items (booking_id, ticket_type_id, quantity, unit_price)
           VALUES (?, ?, ?, 75)`
        ).run(bookingId, ticketTypeIds.Child, sb.child);
      }

      db.prepare('UPDATE slots SET booked = booked + ? WHERE id = ?').run(totalQty, slot.id);

      db.prepare(
        `INSERT INTO payments (id, booking_id, provider, order_id, payment_id, status, amount)
         VALUES (?, ?, 'MOCK', ?, ?, 'PAID', ?)`
      ).run(
        uuidv4(),
        bookingId,
        `seed_ord_${bookingId}`,
        `seed_pay_${bookingId}`,
        totalAmount
      );

      const ticketId = `TKT-${uuidv4().slice(0, 8).toUpperCase()}`;
      const qrPayload = signTicketPayload({
        ticketId,
        bookingId,
        slotId: slot.id,
        date: slot.date,
        startTime: slot.start_time,
        endTime: slot.end_time,
        totalVisitors: totalQty,
        visitorName: 'Aarav Mehta',
        iat: Math.floor(Date.now() / 1000),
      });

      db.prepare(
        `INSERT INTO tickets (id, booking_id, qr_payload, used_at, validated_by)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        ticketId,
        bookingId,
        qrPayload,
        sb.used ? `${slot.date}T10:15:00.000Z` : null,
        sb.used ? userIds.STAFF : null
      );
    }
  }

  const scanCount = db.prepare('SELECT COUNT(*) AS c FROM scan_logs').get().c;
  if (scanCount === 0 && exhibitIds.length > 0) {
    const sources = ['QR', 'QR', 'NFC', 'MANUAL'];
    for (let i = 0; i < 42; i++) {
      const exhibitId = exhibitIds[i % exhibitIds.length];
      const dayOffset = -(i % 6);
      const d = new Date();
      d.setDate(d.getDate() + dayOffset);
      const scannedAt = d.toISOString().replace('T', ' ').slice(0, 19);
      db.prepare(
        `INSERT INTO scan_logs (id, exhibit_id, user_id, source, scanned_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(uuidv4(), exhibitId, userIds.VISITOR, sources[i % sources.length], scannedAt);
    }
  }

  // Seed 2 favourites for demo visitor
  db.prepare('INSERT OR IGNORE INTO favourites (user_id, exhibit_id) VALUES (?, ?)').run(
    userIds.VISITOR,
    exhibitIds[0]
  );
  db.prepare('INSERT OR IGNORE INTO favourites (user_id, exhibit_id) VALUES (?, ?)').run(
    userIds.VISITOR,
    exhibitIds[1]
  );

  console.log('Seed completed successfully.');
}

// Allow running directly via `node src/db/seed.js`
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
