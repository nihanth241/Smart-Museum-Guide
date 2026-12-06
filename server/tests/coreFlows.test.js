import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../src/db/database.js';
import {
  createBookingTransaction,
  releaseExpiredBookings,
  verifyAndFinalizeBooking,
} from '../src/services/bookingService.js';
import { validateTicketEntry } from '../src/services/ticketValidationService.js';
import { verifyPaymentSignature } from '../src/services/paymentService.js';
import { env } from '../src/config/env.js';

function setupTestDb() {
  const db = getDb(':memory:');
  const visitorId = uuidv4();
  const staffId = uuidv4();
  const adultTypeId = uuidv4();
  const slotId = uuidv4();

  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, role) VALUES (?, 'Test Visitor', 'v@test.local', 'hash', 'VISITOR')`
  ).run(visitorId);
  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, role) VALUES (?, 'Test Staff', 's@test.local', 'hash', 'STAFF')`
  ).run(staffId);
  db.prepare(
    `INSERT INTO ticket_types (id, name, price, active) VALUES (?, 'Adult', 150, 1)`
  ).run(adultTypeId);

  const today = new Date().toISOString().slice(0, 10);
  db.prepare(
    `INSERT INTO slots (id, date, start_time, end_time, capacity, booked, is_closed)
     VALUES (?, ?, '10:00', '12:00', 3, 0, 0)`
  ).run(slotId, today);

  return { db, visitorId, staffId, adultTypeId, slotId, today };
}

describe('Smart Museum Guide Core Flows', () => {
  let ctx;

  beforeEach(() => {
    ctx = setupTestDb();
  });

  it('prevents overbooking and releases expired pending holds', () => {
    const { db, visitorId, adultTypeId, slotId } = ctx;

    // Book 2 of 3 seats
    const b1 = createBookingTransaction(db, {
      userId: visitorId,
      slotId,
      items: [{ ticketTypeId: adultTypeId, quantity: 2 }],
    });
    assert.equal(b1.totalAmount, 300);

    let slot = db.prepare('SELECT booked FROM slots WHERE id = ?').get(slotId);
    assert.equal(slot.booked, 2);

    // Attempt to book 2 more seats -> should fail with SLOT_FULL
    assert.throws(
      () =>
        createBookingTransaction(db, {
          userId: visitorId,
          slotId,
          items: [{ ticketTypeId: adultTypeId, quantity: 2 }],
        }),
      (err) => err.code === 'SLOT_FULL' && err.statusCode === 409
    );

    // Booking 1 remaining seat succeeds
    const b2 = createBookingTransaction(db, {
      userId: visitorId,
      slotId,
      items: [{ ticketTypeId: adultTypeId, quantity: 1 }],
    });
    assert.equal(b2.totalAmount, 150);

    slot = db.prepare('SELECT booked FROM slots WHERE id = ?').get(slotId);
    assert.equal(slot.booked, 3);

    // Simulate b1 expiring 15 minutes ago
    db.prepare(`UPDATE bookings SET expires_at = datetime('now', '-15 minutes') WHERE id = ?`).run(
      b1.bookingId
    );
    const releasedCount = releaseExpiredBookings(db);
    assert.equal(releasedCount, 1);

    slot = db.prepare('SELECT booked FROM slots WHERE id = ?').get(slotId);
    assert.equal(slot.booked, 1);
  });

  it('releases seats on failed payment and issues signed e-ticket on success', () => {
    const { db, visitorId, adultTypeId, slotId } = ctx;

    // 1. Failed payment releases seats
    const bFail = createBookingTransaction(db, {
      userId: visitorId,
      slotId,
      items: [{ ticketTypeId: adultTypeId, quantity: 2 }],
    });
    db.prepare(
      `INSERT INTO payments (id, booking_id, provider, order_id, status, amount)
       VALUES (?, ?, 'MOCK', 'ord_fail', 'CREATED', 300)`
    ).run(uuidv4(), bFail.bookingId);

    const failRes = verifyAndFinalizeBooking(db, {
      bookingId: bFail.bookingId,
      userId: visitorId,
      provider: 'MOCK',
      orderId: 'ord_fail',
      simulateStatus: 'failure',
      sendEmail: false,
    });
    assert.equal(failRes.verified, false);

    const slotAfterFail = db.prepare('SELECT booked FROM slots WHERE id = ?').get(slotId);
    assert.equal(slotAfterFail.booked, 0);

    // 2. Successful payment confirms booking and issues signed QR
    const bOk = createBookingTransaction(db, {
      userId: visitorId,
      slotId,
      items: [{ ticketTypeId: adultTypeId, quantity: 2 }],
    });
    db.prepare(
      `INSERT INTO payments (id, booking_id, provider, order_id, status, amount)
       VALUES (?, ?, 'MOCK', 'ord_ok', 'CREATED', 300)`
    ).run(uuidv4(), bOk.bookingId);

    const okRes = verifyAndFinalizeBooking(db, {
      bookingId: bOk.bookingId,
      userId: visitorId,
      provider: 'MOCK',
      orderId: 'ord_ok',
      simulateStatus: 'success',
      sendEmail: false,
    });
    assert.equal(okRes.verified, true);
    assert.equal(okRes.booking.status, 'CONFIRMED');
    assert.ok(okRes.ticket.qr_payload.startsWith('SMG1.'));
  });

  it('verifies Razorpay HMAC signature accurately', () => {
    const prevSecret = env.razorpayKeySecret;
    env.razorpayKeySecret = 'rzp_test_secret_123';
    try {
      const orderId = 'order_ABC';
      const paymentId = 'pay_XYZ';
      const validSig = crypto
        .createHmac('sha256', env.razorpayKeySecret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      assert.equal(
        verifyPaymentSignature({
          provider: 'RAZORPAY',
          orderId,
          paymentId,
          signature: validSig,
        }).verified,
        true
      );

      assert.equal(
        verifyPaymentSignature({
          provider: 'RAZORPAY',
          orderId,
          paymentId,
          signature: 'tampered_sig',
        }).verified,
        false
      );
    } finally {
      env.razorpayKeySecret = prevSecret;
    }
  });

  it('enforces single-use, date, slot, and signature validation on e-tickets', () => {
    const { db, visitorId, staffId, adultTypeId, slotId, today } = ctx;

    const booking = createBookingTransaction(db, {
      userId: visitorId,
      slotId,
      items: [{ ticketTypeId: adultTypeId, quantity: 2 }],
    });
    db.prepare(
      `INSERT INTO payments (id, booking_id, provider, order_id, status, amount)
       VALUES (?, ?, 'MOCK', 'ord_gate', 'CREATED', 300)`
    ).run(uuidv4(), booking.bookingId);

    const finalized = verifyAndFinalizeBooking(db, {
      bookingId: booking.bookingId,
      userId: visitorId,
      provider: 'MOCK',
      orderId: 'ord_gate',
      simulateStatus: 'success',
      sendEmail: false,
    });

    const payload = finalized.ticket.qr_payload;

    // 1. Tampered signature
    const badSig = validateTicketEntry(db, {
      code: `${payload}tampered`,
      staffUserId: staffId,
      checkDate: today,
      checkTime: '10:30',
    });
    assert.equal(badSig.valid, false);
    assert.equal(badSig.code, 'INVALID_SIGNATURE');

    // 2. Wrong date
    const wrongDate = validateTicketEntry(db, {
      code: payload,
      staffUserId: staffId,
      checkDate: '2099-01-01',
      checkTime: '10:30',
    });
    assert.equal(wrongDate.valid, false);
    assert.equal(wrongDate.code, 'WRONG_DATE');

    // 3. Wrong slot (ended)
    const wrongSlot = validateTicketEntry(db, {
      code: payload,
      staffUserId: staffId,
      checkDate: today,
      checkTime: '13:00',
    });
    assert.equal(wrongSlot.valid, false);
    assert.equal(wrongSlot.code, 'WRONG_SLOT');

    // 4. Valid first scan
    const firstScan = validateTicketEntry(db, {
      code: payload,
      staffUserId: staffId,
      checkDate: today,
      checkTime: '10:30',
    });
    assert.equal(firstScan.valid, true);
    assert.equal(firstScan.code, 'VALID');
    assert.equal(firstScan.totalVisitors, 2);

    // 5. Second scan -> ALREADY_USED
    const secondScan = validateTicketEntry(db, {
      code: payload,
      staffUserId: staffId,
      checkDate: today,
      checkTime: '10:35',
    });
    assert.equal(secondScan.valid, false);
    assert.equal(secondScan.code, 'ALREADY_USED');
    assert.ok(secondScan.usedAt);
  });
});
