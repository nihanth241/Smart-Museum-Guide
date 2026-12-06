import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.get('/', (req, res) => {
  const db = getDb();
  const includeInactive = req.query.includeInactive === 'true';
  const rows = includeInactive
    ? db.prepare('SELECT * FROM ticket_types ORDER BY price ASC').all()
    : db.prepare('SELECT * FROM ticket_types WHERE active = 1 ORDER BY price ASC').all();
  res.json({
    ticketTypes: rows.map((r) => ({ ...r, active: Boolean(r.active) })),
  });
});

router.post(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = z
      .object({
        name: z.string().trim().min(2).max(60),
        description: z.string().trim().max(200).optional().default(''),
        price: z.number().min(0).max(100000),
        active: z.boolean().optional().default(true),
      })
      .parse(req.body);

    const db = getDb();
    const existing = db
      .prepare('SELECT id FROM ticket_types WHERE LOWER(name) = LOWER(?)')
      .get(data.name);
    if (existing) {
      throw new AppError('Ticket type already exists', 409, 'TICKET_TYPE_EXISTS');
    }

    const id = uuidv4();
    db.prepare(
      'INSERT INTO ticket_types (id, name, description, price, active) VALUES (?, ?, ?, ?, ?)'
    ).run(id, data.name, data.description, data.price, data.active ? 1 : 0);

    const created = db.prepare('SELECT * FROM ticket_types WHERE id = ?').get(id);
    res.status(201).json({ ticketType: { ...created, active: Boolean(created.active) } });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = z
      .object({
        name: z.string().trim().min(2).max(60).optional(),
        description: z.string().trim().max(200).optional(),
        price: z.number().min(0).max(100000).optional(),
        active: z.boolean().optional(),
      })
      .parse(req.body);

    const db = getDb();
    const existing = db.prepare('SELECT * FROM ticket_types WHERE id = ?').get(req.params.id);
    if (!existing) {
      throw new AppError('Ticket type not found', 404, 'NOT_FOUND');
    }

    db.prepare(
      'UPDATE ticket_types SET name = ?, description = ?, price = ?, active = ? WHERE id = ?'
    ).run(
      data.name ?? existing.name,
      data.description ?? existing.description,
      data.price ?? existing.price,
      data.active !== undefined ? (data.active ? 1 : 0) : existing.active,
      req.params.id
    );

    const updated = db.prepare('SELECT * FROM ticket_types WHERE id = ?').get(req.params.id);
    res.json({ ticketType: { ...updated, active: Boolean(updated.active) } });
  })
);

export default router;
