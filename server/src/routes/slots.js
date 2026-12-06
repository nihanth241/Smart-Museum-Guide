import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { releaseExpiredBookings } from '../services/bookingService.js';
import { getLocalDateStr } from '../utils/date.js';

const router = express.Router();

function enrichSlot(slot) {
  const remaining = Math.max(0, slot.capacity - slot.booked);
  let availability = 'OPEN';
  if (slot.is_closed) {
    availability = 'CLOSED';
  } else if (remaining === 0) {
    availability = 'SOLD_OUT';
  } else if (remaining <= Math.max(5, Math.ceil(slot.capacity * 0.25))) {
    availability = 'FILLING_FAST';
  }

  return {
    ...slot,
    is_closed: Boolean(slot.is_closed),
    remaining,
    availability,
  };
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    releaseExpiredBookings(db);

    const { date, from, to } = req.query;
    let sql = 'SELECT * FROM slots WHERE 1=1';
    const params = [];

    if (date) {
      sql += ' AND date = ?';
      params.push(date);
    } else if (from && to) {
      sql += ' AND date >= ? AND date <= ?';
      params.push(from, to);
    } else {
      const today = getLocalDateStr();
      sql += ' AND date >= ?';
      params.push(today);
    }

    sql += ' ORDER BY date ASC, start_time ASC';
    const rows = db.prepare(sql).all(...params);
    res.json({ slots: rows.map(enrichSlot) });
  })
);

router.post(
  '/bulk',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      windows: z
        .array(
          z.object({
            start_time: z.string().regex(/^\d{2}:\d{2}$/),
            end_time: z.string().regex(/^\d{2}:\d{2}$/),
          })
        )
        .min(1),
      capacity: z.number().int().min(1).max(2000),
    });

    const data = schema.parse(req.body);
    if (data.endDate < data.startDate) {
      throw new AppError('End date must be on or after start date', 400, 'INVALID_DATE_RANGE');
    }

    const db = getDb();
    const insert = db.prepare(
      `INSERT OR IGNORE INTO slots (id, date, start_time, end_time, capacity, booked, is_closed)
       VALUES (?, ?, ?, ?, ?, 0, 0)`
    );

    let created = 0;
    const tx = db.transaction(() => {
      const cur = new Date(`${data.startDate}T00:00:00Z`);
      const end = new Date(`${data.endDate}T00:00:00Z`);
      while (cur <= end) {
        const dateStr = cur.toISOString().slice(0, 10);
        for (const w of data.windows) {
          const info = insert.run(uuidv4(), dateStr, w.start_time, w.end_time, data.capacity);
          created += info.changes;
        }
        cur.setUTCDate(cur.getUTCDate() + 1);
      }
    });

    tx();
    res.status(201).json({ ok: true, created });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      capacity: z.number().int().min(0).optional(),
      is_closed: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    const db = getDb();

    const slot = db.prepare('SELECT * FROM slots WHERE id = ?').get(req.params.id);
    if (!slot) {
      throw new AppError('Slot not found', 404, 'SLOT_NOT_FOUND');
    }

    const newCapacity = data.capacity !== undefined ? data.capacity : slot.capacity;
    if (newCapacity < slot.booked) {
      throw new AppError(
        `Capacity cannot be less than already booked seats (${slot.booked})`,
        400,
        'CAPACITY_BELOW_BOOKED'
      );
    }

    const newClosed = data.is_closed !== undefined ? (data.is_closed ? 1 : 0) : slot.is_closed;

    db.prepare('UPDATE slots SET capacity = ?, is_closed = ? WHERE id = ?').run(
      newCapacity,
      newClosed,
      req.params.id
    );

    const updated = db.prepare('SELECT * FROM slots WHERE id = ?').get(req.params.id);
    res.json({ slot: enrichSlot(updated) });
  })
);

router.post(
  '/close-date',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const { date, closed } = z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        closed: z.boolean().default(true),
      })
      .parse(req.body);

    const db = getDb();
    const info = db
      .prepare('UPDATE slots SET is_closed = ? WHERE date = ?')
      .run(closed ? 1 : 0, date);

    res.json({ ok: true, updated: info.changes, date, closed });
  })
);

export default router;
