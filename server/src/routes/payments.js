import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import {
  createPaymentOrder,
  isRazorpayConfigured,
} from '../services/paymentService.js';
import { verifyAndFinalizeBooking } from '../services/bookingService.js';
import { generateQrDataUrl } from '../services/qrService.js';

const router = express.Router();

router.get('/config', (_req, res) => {
  res.json({
    mode: isRazorpayConfigured() ? 'RAZORPAY' : 'MOCK',
  });
});

router.post(
  '/create-order',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { bookingId } = z.object({ bookingId: z.string().min(1) }).parse(req.body);
    const db = getDb();

    const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
    if (!booking) {
      throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
    }
    if (booking.user_id !== req.user.id) {
      throw new AppError('Forbidden', 403, 'FORBIDDEN');
    }
    if (booking.status !== 'PENDING') {
      throw new AppError(`Booking is already ${booking.status}`, 409, 'INVALID_BOOKING_STATE');
    }

    const order = await createPaymentOrder({
      amountInInr: booking.total_amount,
      bookingId: booking.id,
    });

    db.prepare(
      `INSERT INTO payments (id, booking_id, provider, order_id, status, amount)
       VALUES (?, ?, ?, ?, 'CREATED', ?)`
    ).run(uuidv4(), booking.id, order.provider, order.orderId, booking.total_amount);

    res.status(201).json({ order });
  })
);

router.post(
  '/verify',
  requireAuth,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      bookingId: z.string().min(1),
      provider: z.enum(['RAZORPAY', 'MOCK']),
      orderId: z.string().min(1),
      paymentId: z.string().optional().default(''),
      signature: z.string().optional().default(''),
      simulateStatus: z.enum(['success', 'failure']).optional().default('success'),
    });

    const data = schema.parse(req.body);
    const db = getDb();

    const result = verifyAndFinalizeBooking(db, {
      ...data,
      userId: req.user.id,
    });

    if (!result.verified) {
      return res.status(402).json({
        verified: false,
        error: result.reason || 'Payment verification failed',
        code: 'PAYMENT_FAILED',
      });
    }

    const qrDataUrl = await generateQrDataUrl(result.ticket.qr_payload, { width: 300 });
    return res.json({
      verified: true,
      booking: result.booking,
      ticket: {
        ...result.ticket,
        qrDataUrl,
      },
    });
  })
);

export default router;
