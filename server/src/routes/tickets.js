import express from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { generateQrBuffer, generateQrDataUrl } from '../services/qrService.js';
import { validateTicketEntry } from '../services/ticketValidationService.js';

const router = express.Router();

router.get(
  '/recent-scans',
  requireAuth,
  requireRole('STAFF', 'ADMIN'),
  (_req, res) => {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT t.id AS ticket_id, t.booking_id, t.used_at,
                b.total_amount, u.name AS visitor_name,
                s.date AS slot_date, s.start_time, s.end_time,
                v.name AS validated_by_name,
                (SELECT COALESCE(SUM(quantity), 0) FROM booking_items WHERE booking_id = b.id) AS total_visitors
         FROM tickets t
         JOIN bookings b ON b.id = t.booking_id
         JOIN users u ON u.id = b.user_id
         JOIN slots s ON s.id = b.slot_id
         LEFT JOIN users v ON v.id = t.validated_by
         WHERE t.used_at IS NOT NULL
         ORDER BY t.used_at DESC
         LIMIT 25`
      )
      .all();

    res.json({ scans: rows });
  }
);

router.post(
  '/validate',
  requireAuth,
  requireRole('STAFF', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { code, strictTimeWindow } = z
      .object({
        code: z.string().trim().min(1),
        strictTimeWindow: z.boolean().optional().default(false),
      })
      .parse(req.body);

    const db = getDb();
    const result = validateTicketEntry(db, {
      code,
      staffUserId: req.user.id,
      strictTimeWindow,
    });

    res.status(result.valid ? 200 : 200).json(result);
  })
);

router.get(
  '/:bookingId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT b.*, s.date AS slot_date, s.start_time, s.end_time,
                u.name AS visitor_name, u.email AS visitor_email,
                t.id AS ticket_id, t.qr_payload, t.used_at
         FROM bookings b
         JOIN slots s ON s.id = b.slot_id
         JOIN users u ON u.id = b.user_id
         LEFT JOIN tickets t ON t.booking_id = b.id
         WHERE b.id = ?`
      )
      .get(req.params.bookingId);

    if (!row) {
      throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
    }
    if (req.user.role !== 'ADMIN' && req.user.role !== 'STAFF' && row.user_id !== req.user.id) {
      throw new AppError('Forbidden', 403, 'FORBIDDEN');
    }

    const items = db
      .prepare(
        `SELECT bi.quantity, bi.unit_price, tt.name
         FROM booking_items bi
         JOIN ticket_types tt ON tt.id = bi.ticket_type_id
         WHERE bi.booking_id = ?`
      )
      .all(row.id);

    const qrDataUrl = row.qr_payload
      ? await generateQrDataUrl(row.qr_payload, { width: 320 })
      : null;

    res.json({
      ticket: {
        ...row,
        items,
        qrDataUrl,
      },
    });
  })
);

router.get(
  '/:bookingId/download',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT b.user_id, t.qr_payload, t.id AS ticket_id
         FROM bookings b
         JOIN tickets t ON t.booking_id = b.id
         WHERE b.id = ?`
      )
      .get(req.params.bookingId);

    if (!row) {
      throw new AppError('E-ticket not found', 404, 'TICKET_NOT_FOUND');
    }
    if (req.user.role !== 'ADMIN' && row.user_id !== req.user.id) {
      throw new AppError('Forbidden', 403, 'FORBIDDEN');
    }

    const buf = await generateQrBuffer(row.qr_payload, { width: 500 });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="eticket-${req.params.bookingId}.png"`
    );
    res.send(buf);
  })
);

export default router;
