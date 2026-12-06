import express from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import {
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth,
} from '../middleware/auth.js';

const router = express.Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6).max(100),
  language: z.enum(['en', 'hi', 'ta', 'te']).optional().default('en'),
});

const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const data = registerSchema.parse(req.body);
    const db = getDb();

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(data.email);
    if (existing) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const id = uuidv4();

    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, role, language)
       VALUES (?, ?, ?, ?, 'VISITOR', ?)`
    ).run(id, data.name, data.email, passwordHash, data.language);

    const user = db
      .prepare('SELECT id, name, email, role, language, created_at FROM users WHERE id = ?')
      .get(id);

    const token = signAuthToken(user);
    setAuthCookie(res, token);

    res.status(201).json({ user, token });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const data = loginSchema.parse(req.body);
    const db = getDb();

    const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(data.email);
    if (!userRow) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }
    if (userRow.active !== 1) {
      throw new AppError('This account has been disabled. Contact an administrator.', 403, 'ACCOUNT_DISABLED');
    }

    const valid = await bcrypt.compare(data.password, userRow.password_hash);
    if (!valid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const user = {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      role: userRow.role,
      language: userRow.language,
      created_at: userRow.created_at,
    };

    const token = signAuthToken(user);
    setAuthCookie(res, token);

    res.json({ user, token });
  })
);

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.patch(
  '/language',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { language } = z
      .object({ language: z.enum(['en', 'hi', 'ta', 'te']) })
      .parse(req.body);
    const db = getDb();
    db.prepare('UPDATE users SET language = ? WHERE id = ?').run(language, req.user.id);
    res.json({ ok: true, language });
  })
);

export default router;
