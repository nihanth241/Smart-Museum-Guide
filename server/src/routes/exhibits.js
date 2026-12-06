import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { env } from '../config/env.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { generateQrBuffer, generateQrDataUrl, generateQrSvg } from '../services/qrService.js';

const uploadsDir = env.uploadsDir;
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${uuidv4().slice(0, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/svg+xml',
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/ogg',
      'audio/webm',
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError(`Unsupported file type: ${file.mimetype}`, 400, 'UNSUPPORTED_FILE'));
    }
  },
});

const router = express.Router();

const translationSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
});

const exhibitSchema = z.object({
  tag_id: z.string().trim().min(2).max(40),
  category: z.string().trim().min(2).max(60),
  gallery: z.string().trim().min(2).max(80),
  year: z.string().trim().min(1).max(40),
  origin: z.string().trim().min(1).max(80),
  image_urls: z.array(z.string().trim()).optional().default([]),
  audio_url: z.string().trim().optional().default(''),
  active: z.boolean().optional().default(true),
  translations: z.object({
    en: translationSchema,
    hi: translationSchema.optional(),
    ta: translationSchema.optional(),
    te: translationSchema.optional(),
  }),
});

function formatExhibit(db, row, lang = 'en', includeAllTranslations = false) {
  const translations = db
    .prepare('SELECT language, title, description FROM exhibit_translations WHERE exhibit_id = ?')
    .all(row.id);

  const byLang = {};
  for (const t of translations) {
    byLang[t.language] = { title: t.title, description: t.description };
  }

  const chosen = byLang[lang] || byLang.en || translations[0] || { title: '', description: '' };

  let images = [];
  try {
    images = JSON.parse(row.image_urls || '[]');
  } catch {
    images = [];
  }

  return {
    id: row.id,
    tag_id: row.tag_id,
    category: row.category,
    gallery: row.gallery,
    year: row.year,
    origin: row.origin,
    image_urls: images,
    audio_url: row.audio_url || '',
    active: Boolean(row.active),
    created_at: row.created_at,
    title: chosen.title,
    description: chosen.description,
    language_used: byLang[lang] ? lang : 'en',
    ...(includeAllTranslations ? { translations: byLang } : {}),
  };
}

router.get('/filters', (_req, res) => {
  const db = getDb();
  const categories = db
    .prepare('SELECT DISTINCT category FROM exhibits WHERE active = 1 ORDER BY category')
    .all()
    .map((r) => r.category);
  const galleries = db
    .prepare('SELECT DISTINCT gallery FROM exhibits WHERE active = 1 ORDER BY gallery')
    .all()
    .map((r) => r.gallery);
  res.json({ categories, galleries });
});

router.get(
  '/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { search = '', category = '', gallery = '', lang = 'en', includeInactive = 'false' } =
      req.query;

    const isAdmin = req.user?.role === 'ADMIN';
    const showAll = isAdmin && includeInactive === 'true';

    let sql = `
      SELECT DISTINCT e.*
      FROM exhibits e
      LEFT JOIN exhibit_translations et ON et.exhibit_id = e.id
      WHERE 1=1
    `;
    const params = [];

    if (!showAll) {
      sql += ' AND e.active = 1';
    }
    if (category) {
      sql += ' AND e.category = ?';
      params.push(category);
    }
    if (gallery) {
      sql += ' AND e.gallery = ?';
      params.push(gallery);
    }
    if (search) {
      sql += ' AND (et.title LIKE ? OR et.description LIKE ? OR e.tag_id LIKE ? OR e.origin LIKE ?)';
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    sql += ' ORDER BY e.created_at DESC';

    const rows = db.prepare(sql).all(...params);
    const exhibits = rows.map((row) => formatExhibit(db, row, lang, isAdmin));
    res.json({ exhibits });
  })
);

router.get(
  '/tag/:tagId',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { tagId } = req.params;
    const { lang = 'en', source = 'MANUAL', noLog = '0' } = req.query;

    const row = db
      .prepare('SELECT * FROM exhibits WHERE LOWER(tag_id) = LOWER(?) AND active = 1')
      .get(tagId.trim());

    if (!row) {
      throw new AppError(`No exhibit found for tag "${tagId}"`, 404, 'EXHIBIT_NOT_FOUND');
    }

    if (noLog !== '1') {
      const validSource = ['QR', 'NFC', 'MANUAL'].includes(String(source).toUpperCase())
        ? String(source).toUpperCase()
        : 'MANUAL';
      db.prepare(
        'INSERT INTO scan_logs (id, exhibit_id, user_id, source) VALUES (?, ?, ?, ?)'
      ).run(uuidv4(), row.id, req.user?.id || null, validSource);
    }

    const exhibit = formatExhibit(db, row, lang, true);
    res.json({ exhibit });
  })
);

router.get(
  '/:id/qr',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const row = db
      .prepare('SELECT * FROM exhibits WHERE id = ? OR LOWER(tag_id) = LOWER(?)')
      .get(req.params.id, req.params.id);

    if (!row) {
      throw new AppError('Exhibit not found', 404, 'EXHIBIT_NOT_FOUND');
    }

    const url = `${env.clientUrl}/e/${row.tag_id}`;
    const format = req.query.format || 'json';

    if (format === 'png') {
      const buf = await generateQrBuffer(url, { width: 420 });
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Content-Disposition', `attachment; filename="${row.tag_id}-qr.png"`);
      return res.send(buf);
    }

    if (format === 'svg') {
      const svg = await generateQrSvg(url, { width: 420 });
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Content-Disposition', `attachment; filename="${row.tag_id}-qr.svg"`);
      return res.send(svg);
    }

    const dataUrl = await generateQrDataUrl(url, { width: 320 });
    return res.json({ tagId: row.tag_id, url, dataUrl });
  })
);

router.post(
  '/upload',
  requireAuth,
  requireRole('ADMIN'),
  upload.single('file'),
  (req, res) => {
    if (!req.file) {
      throw new AppError('No file uploaded', 400, 'NO_FILE');
    }
    res.status(201).json({
      url: `/uploads/${req.file.filename}`,
      filename: req.file.filename,
      mimetype: req.file.mimetype,
    });
  }
);

router.post(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = exhibitSchema.parse(req.body);
    const db = getDb();

    const existing = db
      .prepare('SELECT id FROM exhibits WHERE LOWER(tag_id) = LOWER(?)')
      .get(data.tag_id);
    if (existing) {
      throw new AppError(`Tag ID "${data.tag_id}" already exists`, 409, 'TAG_EXISTS');
    }

    const id = uuidv4();
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO exhibits (id, tag_id, category, gallery, year, origin, image_urls, audio_url, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        data.tag_id.toUpperCase(),
        data.category,
        data.gallery,
        data.year,
        data.origin,
        JSON.stringify(data.image_urls),
        data.audio_url,
        data.active ? 1 : 0
      );

      const insertTrans = db.prepare(
        `INSERT INTO exhibit_translations (exhibit_id, language, title, description)
         VALUES (?, ?, ?, ?)`
      );
      for (const [lang, t] of Object.entries(data.translations)) {
        if (t && t.title && t.description) {
          insertTrans.run(id, lang, t.title, t.description);
        }
      }
    });

    tx();
    const row = db.prepare('SELECT * FROM exhibits WHERE id = ?').get(id);
    res.status(201).json({ exhibit: formatExhibit(db, row, 'en', true) });
  })
);

router.put(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = exhibitSchema.parse(req.body);
    const db = getDb();

    const existing = db.prepare('SELECT * FROM exhibits WHERE id = ?').get(req.params.id);
    if (!existing) {
      throw new AppError('Exhibit not found', 404, 'EXHIBIT_NOT_FOUND');
    }

    const conflict = db
      .prepare('SELECT id FROM exhibits WHERE LOWER(tag_id) = LOWER(?) AND id != ?')
      .get(data.tag_id, req.params.id);
    if (conflict) {
      throw new AppError(`Tag ID "${data.tag_id}" is already in use`, 409, 'TAG_EXISTS');
    }

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE exhibits
         SET tag_id = ?, category = ?, gallery = ?, year = ?, origin = ?, image_urls = ?, audio_url = ?, active = ?
         WHERE id = ?`
      ).run(
        data.tag_id.toUpperCase(),
        data.category,
        data.gallery,
        data.year,
        data.origin,
        JSON.stringify(data.image_urls),
        data.audio_url,
        data.active ? 1 : 0,
        req.params.id
      );

      db.prepare('DELETE FROM exhibit_translations WHERE exhibit_id = ?').run(req.params.id);
      const insertTrans = db.prepare(
        `INSERT INTO exhibit_translations (exhibit_id, language, title, description)
         VALUES (?, ?, ?, ?)`
      );
      for (const [lang, t] of Object.entries(data.translations)) {
        if (t && t.title && t.description) {
          insertTrans.run(req.params.id, lang, t.title, t.description);
        }
      }
    });

    tx();
    const updated = db.prepare('SELECT * FROM exhibits WHERE id = ?').get(req.params.id);
    res.json({ exhibit: formatExhibit(db, updated, 'en', true) });
  })
);

router.delete(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const result = db.prepare('DELETE FROM exhibits WHERE id = ?').run(req.params.id);
    if (result.changes === 0) {
      throw new AppError('Exhibit not found', 404, 'EXHIBIT_NOT_FOUND');
    }
    res.json({ ok: true });
  })
);

export default router;
