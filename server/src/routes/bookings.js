import express from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import {
  cancelBookingTransaction,
  createBookingTransaction,
  releaseExpiredBookings,
} from '../services/bookingService.js';
import { generateQrDataUrl } from '../services/qrService.js';

const router = express.Router();

const createBookingSchema = z.object({
  slotId: z.string().min(1),
  items: z
    .array(
      z.object({
        ticketTypeId: z.string().min(1),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .min(1),
});

router.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = createBookingSchema.parse(req.body);
    const db = getDb();

    const result = createBookingTransaction(db, {
      userId: req.user.id,
      slotId: data.slotId,
      items: data.items,
    });

    res.status(201).json({
      booking: {
        id: result.bookingId,
        status: 'PENDING',
        total_amount: result.totalAmount,
        total_visitors: result.totalQuantity,
        slot: result.slot,
        items: result.items,
      },
    });
  })
);

router.get(
  '/mine',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    releaseExpiredBookings(db);

    const rows = db
      .prepare(
        `SELECT b.*, s.date AS slot_date, s.start_time, s.end_time,
                t.id AS ticket_id, t.qr_payload, t.used_at,
                p.status AS payment_status, p.provider AS payment_provider
         FROM bookings b
         JOIN slots s ON s.id = b.slot_id
         LEFT JOIN tickets t ON t.booking_id = b.id
         LEFT JOIN payments p ON p.booking_id = b.id
         WHERE b.user_id = ?
         ORDER BY b.created_at DESC`
      )
      .all(req.user.id);

    const bookings = await Promise.all(
      rows.map(async (row) => {
        const items = db
          .prepare(
            `SELECT bi.quantity, bi.unit_price, tt.name
             FROM booking_items bi
             JOIN ticket_types tt ON tt.id = bi.ticket_type_id
             WHERE bi.booking_id = ?`
          )
          .all(row.id);

        const qrDataUrl = row.qr_payload
          ? await generateQrDataUrl(row.qr_payload, { width: 260 })
          : null;

        return {
          ...row,
          items,
          qrDataUrl,
        };
      })
    );

    res.json({ bookings });
  })
);

router.post(
  '/:id/cancel',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const result = cancelBookingTransaction(db, {
      bookingId: req.params.id,
      userId: req.user.id,
      isAdmin: req.user.role === 'ADMIN',
    });
    res.json(result);
  })
);

export default router;
