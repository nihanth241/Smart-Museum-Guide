import { AppError } from '../utils/errors.js';
import { verifyTicketPayload } from './qrService.js';
import { getLocalDateStr, getLocalTimeStr } from '../utils/date.js';

/**
 * Validates an e-ticket QR payload (SMG1.<data>.<sig>) or manual booking/ticket ID.
 * Enforces: valid signature, confirmed booking, correct date, active/unended slot, and single-use.
 */
export function validateTicketEntry(
  db,
  { code, staffUserId, checkDate = null, checkTime = null, strictTimeWindow = false }
) {
  if (!code || typeof code !== 'string' || !code.trim()) {
    throw new AppError('Ticket code or QR payload is required', 400, 'MISSING_CODE');
  }

  const trimmed = code.trim();
  let ticket = null;
  let decodedPayload = null;

  if (trimmed.startsWith('SMG1.')) {
    decodedPayload = verifyTicketPayload(trimmed);
    if (!decodedPayload || !decodedPayload.ticketId) {
      return {
        valid: false,
        code: 'INVALID_SIGNATURE',
        message: 'Invalid or forged e-ticket QR signature.',
      };
    }
    ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(decodedPayload.ticketId);
  } else {
    // Manual fallback: lookup by booking ID (SMG-...) or ticket ID (TKT-...)
    ticket = db
      .prepare('SELECT * FROM tickets WHERE id = ? OR booking_id = ?')
      .get(trimmed, trimmed);
    if (ticket) {
      decodedPayload = verifyTicketPayload(ticket.qr_payload);
    }
  }

  if (!ticket) {
    return {
      valid: false,
      code: 'TICKET_NOT_FOUND',
      message: 'Ticket not found in system.',
    };
  }

  const booking = db
    .prepare(
      `SELECT b.*, u.name AS visitor_name, u.email AS visitor_email,
              s.date AS slot_date, s.start_time, s.end_time
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       JOIN slots s ON s.id = b.slot_id
       WHERE b.id = ?`
    )
    .get(ticket.booking_id);

  if (!booking) {
    return {
      valid: false,
      code: 'BOOKING_NOT_FOUND',
      message: 'Associated booking record not found.',
    };
  }

  if (booking.status !== 'CONFIRMED') {
    return {
      valid: false,
      code: 'BOOKING_NOT_CONFIRMED',
      message: `Booking is ${booking.status} and not valid for entry.`,
    };
  }

  // Check single-use BEFORE date/slot so a previously scanned ticket always reports ALREADY_USED
  if (ticket.used_at) {
    return {
      valid: false,
      code: 'ALREADY_USED',
      message: `Already used at ${ticket.used_at}`,
      usedAt: ticket.used_at,
      bookingId: booking.id,
      visitorName: booking.visitor_name,
    };
  }

  const now = new Date();
  const today = checkDate || getLocalDateStr(now);
  const currentTime = checkTime || getLocalTimeStr(now);

  if (booking.slot_date !== today) {
    return {
      valid: false,
      code: 'WRONG_DATE',
      message: `Wrong date: ticket is valid for ${booking.slot_date}, not ${today}.`,
      expectedDate: booking.slot_date,
      bookingId: booking.id,
    };
  }

  if (currentTime > booking.end_time) {
    return {
      valid: false,
      code: 'WRONG_SLOT',
      message: `Wrong slot: entry window (${booking.start_time}–${booking.end_time}) has ended.`,
      slotTime: `${booking.start_time}–${booking.end_time}`,
      bookingId: booking.id,
    };
  }

  if (strictTimeWindow && currentTime < booking.start_time) {
    return {
      valid: false,
      code: 'WRONG_SLOT',
      message: `Wrong slot: entry window opens at ${booking.start_time}.`,
      slotTime: `${booking.start_time}–${booking.end_time}`,
      bookingId: booking.id,
    };
  }

  const items = db
    .prepare(
      `SELECT bi.quantity, tt.name
       FROM booking_items bi
       JOIN ticket_types tt ON tt.id = bi.ticket_type_id
       WHERE bi.booking_id = ?`
    )
    .all(booking.id);

  const totalVisitors = items.reduce((sum, i) => sum + i.quantity, 0);

  // Atomically mark ticket as used (guarding against race conditions with WHERE used_at IS NULL)
  const usedAt = new Date().toISOString();
  const updateResult = db
    .prepare('UPDATE tickets SET used_at = ?, validated_by = ? WHERE id = ? AND used_at IS NULL')
    .run(usedAt, staffUserId || null, ticket.id);

  if (updateResult.changes === 0) {
    const refreshed = db.prepare('SELECT used_at FROM tickets WHERE id = ?').get(ticket.id);
    return {
      valid: false,
      code: 'ALREADY_USED',
      message: `Already used at ${refreshed?.used_at || usedAt}`,
      usedAt: refreshed?.used_at || usedAt,
    };
  }

  return {
    valid: true,
    code: 'VALID',
    message: `VALID — Admit ${totalVisitors} ${totalVisitors === 1 ? 'person' : 'people'}`,
    totalVisitors,
    visitorName: booking.visitor_name,
    bookingId: booking.id,
    ticketId: ticket.id,
    slotDate: booking.slot_date,
    slotTime: `${booking.start_time}–${booking.end_time}`,
    items,
    usedAt,
  };
}
