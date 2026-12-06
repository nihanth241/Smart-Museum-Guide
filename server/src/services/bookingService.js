import { v4 as uuidv4 } from 'uuid';
import { AppError } from '../utils/errors.js';
import { signTicketPayload } from './qrService.js';
import { verifyPaymentSignature } from './paymentService.js';
import { sendTicketEmail } from './emailService.js';
import { getLocalDateStr } from '../utils/date.js';

/**
 * Releases seats for PENDING bookings whose 10-minute payment window has expired.
 */
export function releaseExpiredBookings(db) {
  const expireTx = db.transaction(() => {
    const expiredBookings = db
      .prepare(
        `SELECT id, slot_id FROM bookings
         WHERE status = 'PENDING' AND datetime(expires_at) <= datetime('now')`
      )
      .all();

    for (const booking of expiredBookings) {
      const qtyRow = db
        .prepare('SELECT COALESCE(SUM(quantity), 0) AS total FROM booking_items WHERE booking_id = ?')
        .get(booking.id);
      const qty = qtyRow?.total || 0;

      db.prepare(`UPDATE bookings SET status = 'EXPIRED' WHERE id = ?`).run(booking.id);
      if (qty > 0) {
        db.prepare(`UPDATE slots SET booked = MAX(0, booked - ?) WHERE id = ?`).run(
          qty,
          booking.slot_id
        );
      }
    }
    return expiredBookings.length;
  });

  return expireTx();
}

/**
 * Atomically checks slot availability, decrements remaining seats, and creates a PENDING booking.
 */
export function createBookingTransaction(db, { userId, slotId, items }) {
  if (!items || items.length === 0) {
    throw new AppError('At least one ticket is required', 400, 'EMPTY_ITEMS');
  }

  // Merge duplicate ticketTypeIds if any
  const merged = new Map();
  for (const item of items) {
    if (item.quantity <= 0) {
      throw new AppError('Ticket quantity must be at least 1', 400, 'INVALID_QUANTITY');
    }
    merged.set(item.ticketTypeId, (merged.get(item.ticketTypeId) || 0) + item.quantity);
  }

  const tx = db.transaction(() => {
    releaseExpiredBookings(db);

    const slot = db.prepare('SELECT * FROM slots WHERE id = ?').get(slotId);
    if (!slot) {
      throw new AppError('Selected time slot not found', 404, 'SLOT_NOT_FOUND');
    }
    if (slot.is_closed) {
      throw new AppError('This time slot is closed', 409, 'SLOT_CLOSED');
    }

    let totalQuantity = 0;
    let totalAmount = 0;
    const resolvedItems = [];

    for (const [ticketTypeId, quantity] of merged.entries()) {
      const tt = db
        .prepare('SELECT * FROM ticket_types WHERE id = ? AND active = 1')
        .get(ticketTypeId);
      if (!tt) {
        throw new AppError(`Ticket type ${ticketTypeId} is unavailable`, 400, 'INVALID_TICKET_TYPE');
      }
      totalQuantity += quantity;
      totalAmount += tt.price * quantity;
      resolvedItems.push({ ticketTypeId, quantity, unitPrice: tt.price, name: tt.name });
    }

    const remaining = slot.capacity - slot.booked;
    if (remaining < totalQuantity) {
      throw new AppError(
        remaining <= 0
          ? 'This slot is full. Please choose another time slot.'
          : `Only ${remaining} seat(s) remaining in this slot.`,
        409,
        'SLOT_FULL',
        { remaining }
      );
    }

    // Reserve seats atomically
    db.prepare('UPDATE slots SET booked = booked + ? WHERE id = ?').run(totalQuantity, slotId);

    const bookingId = `SMG-${uuidv4().slice(0, 8).toUpperCase()}`;
    db.prepare(
      `INSERT INTO bookings (id, user_id, slot_id, status, total_amount, expires_at)
       VALUES (?, ?, ?, 'PENDING', ?, datetime('now', '+10 minutes'))`
    ).run(bookingId, userId, slotId, totalAmount);

    const insertItem = db.prepare(
      `INSERT INTO booking_items (booking_id, ticket_type_id, quantity, unit_price)
       VALUES (?, ?, ?, ?)`
    );
    for (const item of resolvedItems) {
      insertItem.run(bookingId, item.ticketTypeId, item.quantity, item.unitPrice);
    }

    return {
      bookingId,
      slot,
      totalAmount,
      totalQuantity,
      items: resolvedItems,
    };
  });

  return tx();
}

/**
 * Verifies payment, confirms booking & issues signed e-ticket, or releases seats on failure.
 */
export function verifyAndFinalizeBooking(
  db,
  { bookingId, userId, provider, orderId, paymentId, signature, simulateStatus, sendEmail = true }
) {
  const verification = verifyPaymentSignature({
    provider,
    orderId,
    paymentId,
    signature,
    simulateStatus,
  });

  const tx = db.transaction(() => {
    const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
    if (!booking) {
      throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
    }
    if (userId && booking.user_id !== userId) {
      throw new AppError('Forbidden', 403, 'FORBIDDEN');
    }
    if (booking.status === 'CONFIRMED') {
      const existingTicket = db
        .prepare('SELECT * FROM tickets WHERE booking_id = ?')
        .get(bookingId);
      return { verified: true, booking, ticket: existingTicket, alreadyConfirmed: true };
    }
    if (booking.status !== 'PENDING') {
      throw new AppError(`Booking is ${booking.status} and cannot be paid`, 409, 'INVALID_BOOKING_STATE');
    }

    const qtyRow = db
      .prepare('SELECT COALESCE(SUM(quantity), 0) AS total FROM booking_items WHERE booking_id = ?')
      .get(bookingId);
    const totalVisitors = qtyRow?.total || 0;

    if (!verification.verified) {
      // Mark payment failed, cancel booking, release reserved seats
      db.prepare(
        `UPDATE payments SET status = 'FAILED', payment_id = ? WHERE booking_id = ? AND order_id = ?`
      ).run(paymentId || '', bookingId, orderId);

      db.prepare(`UPDATE bookings SET status = 'CANCELLED' WHERE id = ?`).run(bookingId);
      if (totalVisitors > 0) {
        db.prepare(`UPDATE slots SET booked = MAX(0, booked - ?) WHERE id = ?`).run(
          totalVisitors,
          booking.slot_id
        );
      }

      return { verified: false, reason: verification.reason, bookingId };
    }

    // Payment succeeded -> confirm booking and generate signed e-ticket
    db.prepare(
      `UPDATE payments SET status = 'PAID', payment_id = ? WHERE booking_id = ? AND order_id = ?`
    ).run(verification.paymentId, bookingId, orderId);

    db.prepare(`UPDATE bookings SET status = 'CONFIRMED' WHERE id = ?`).run(bookingId);

    const slot = db.prepare('SELECT * FROM slots WHERE id = ?').get(booking.slot_id);
    const user = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(booking.user_id);

    const ticketId = `TKT-${uuidv4().slice(0, 8).toUpperCase()}`;
    const qrPayload = signTicketPayload({
      ticketId,
      bookingId,
      slotId: slot.id,
      date: slot.date,
      startTime: slot.start_time,
      endTime: slot.end_time,
      totalVisitors,
      visitorName: user.name,
      iat: Math.floor(Date.now() / 1000),
    });

    db.prepare(
      `INSERT INTO tickets (id, booking_id, qr_payload) VALUES (?, ?, ?)`
    ).run(ticketId, bookingId, qrPayload);

    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId);
    const updatedBooking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);

    return { verified: true, booking: updatedBooking, ticket, slot, user };
  });

  const result = tx();

  if (result.verified && !result.alreadyConfirmed && sendEmail && result.user) {
    // Fire-and-forget email copy
    sendTicketEmail({
      to: result.user.email,
      visitorName: result.user.name,
      booking: result.booking,
      slot: result.slot,
      ticket: result.ticket,
    }).catch(() => {});
  }

  return result;
}

/**
 * Cancels a booking before its slot and releases seats.
 */
export function cancelBookingTransaction(db, { bookingId, userId, isAdmin = false }) {
  const tx = db.transaction(() => {
    const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
    if (!booking) {
      throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
    }
    if (!isAdmin && booking.user_id !== userId) {
      throw new AppError('Forbidden', 403, 'FORBIDDEN');
    }
    if (booking.status === 'CANCELLED') {
      throw new AppError('Booking is already cancelled', 409, 'ALREADY_CANCELLED');
    }

    const ticket = db.prepare('SELECT * FROM tickets WHERE booking_id = ?').get(bookingId);
    if (ticket && ticket.used_at) {
      throw new AppError('Cannot cancel a ticket that has already been used at entry', 409, 'TICKET_ALREADY_USED');
    }

    const slot = db.prepare('SELECT * FROM slots WHERE id = ?').get(booking.slot_id);
    const today = getLocalDateStr();
    if (slot && slot.date < today && !isAdmin) {
      throw new AppError('Cannot cancel a past booking', 400, 'PAST_BOOKING');
    }

    const qtyRow = db
      .prepare('SELECT COALESCE(SUM(quantity), 0) AS total FROM booking_items WHERE booking_id = ?')
      .get(bookingId);
    const qty = qtyRow?.total || 0;

    db.prepare(`UPDATE bookings SET status = 'CANCELLED' WHERE id = ?`).run(bookingId);
    if (booking.status === 'CONFIRMED' || booking.status === 'PENDING') {
      db.prepare(`UPDATE slots SET booked = MAX(0, booked - ?) WHERE id = ?`).run(
        qty,
        booking.slot_id
      );
    }

    // Mark any PAID payment as REFUNDED
    db.prepare(`UPDATE payments SET status = 'REFUNDED' WHERE booking_id = ? AND status = 'PAID'`).run(
      bookingId
    );

    return { bookingId, status: 'CANCELLED', refunded: booking.status === 'CONFIRMED' };
  });

  return tx();
}
