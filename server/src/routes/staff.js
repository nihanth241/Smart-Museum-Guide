import express from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.get('/', requireAuth, requireRole('ADMIN'), (_req, res) => {
  const db = getDb();
  const staff = db
    .prepare(
      `SELECT id, name, email, role, active, created_at
       FROM users
       WHERE role IN ('STAFF', 'ADMIN')
       ORDER BY created_at DESC`
    )
    .all()
    .map((u) => ({ ...u, active: Boolean(u.active) }));

  res.json({ staff });
});

router.post(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = z
      .object({
        name: z.string().trim().min(2).max(80),
        email: z.string().trim().email().toLowerCase(),
        password: z.string().min(6).max(100),
        role: z.enum(['STAFF', 'ADMIN']).optional().default('STAFF'),
      })
      .parse(req.body);

    const db = getDb();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(data.email);
    if (existing) {
      throw new AppError('Email already in use', 409, 'EMAIL_EXISTS');
    }

    const id = uuidv4();
    const hash = await bcrypt.hash(data.password, 10);
    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, role, language, active)
       VALUES (?, ?, ?, ?, ?, 'en', 1)`
    ).run(id, data.name, data.email, hash, data.role);

    const created = db
      .prepare('SELECT id, name, email, role, active, created_at FROM users WHERE id = ?')
      .get(id);

    res.status(201).json({ staff: { ...created, active: Boolean(created.active) } });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const { active } = z.object({ active: z.boolean() }).parse(req.body);
    const db = getDb();

    if (req.params.id === req.user.id && !active) {
      throw new AppError('You cannot disable your own admin account', 400, 'SELF_DISABLE');
    }

    const user = db.prepare('SELECT id, role FROM users WHERE id = ?').get(req.params.id);
    if (!user) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    db.prepare('UPDATE users SET active = ? WHERE id = ?').run(active ? 1 : 0, req.params.id);
    const updated = db
      .prepare('SELECT id, name, email, role, active, created_at FROM users WHERE id = ?')
      .get(req.params.id);

    res.json({ staff: { ...updated, active: Boolean(updated.active) } });
  })
);

export default router;
