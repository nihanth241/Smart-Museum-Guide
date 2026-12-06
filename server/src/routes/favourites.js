import express from 'express';
import { getDb } from '../db/database.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const lang = req.query.lang || req.user.language || 'en';

    const rows = db
      .prepare(
        `SELECT e.*, f.created_at AS favourited_at
         FROM favourites f
         JOIN exhibits e ON e.id = f.exhibit_id
         WHERE f.user_id = ? AND e.active = 1
         ORDER BY f.created_at DESC`
      )
      .all(req.user.id);

    const favourites = rows.map((row) => {
      const t =
        db
          .prepare(
            'SELECT title, description FROM exhibit_translations WHERE exhibit_id = ? AND language = ?'
          )
          .get(row.id, lang) ||
        db
          .prepare(
            'SELECT title, description FROM exhibit_translations WHERE exhibit_id = ? AND language = ?'
          )
          .get(row.id, 'en');

      let imageUrls = [];
      try {
        imageUrls = JSON.parse(row.image_urls || '[]');
      } catch {
        imageUrls = [];
      }

      return {
        ...row,
        image_urls: imageUrls,
        title: t?.title || row.tag_id,
        description: t?.description || '',
      };
    });

    res.json({ favourites });
  })
);

router.post(
  '/:exhibitId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const exhibit = db.prepare('SELECT id FROM exhibits WHERE id = ?').get(req.params.exhibitId);
    if (!exhibit) {
      throw new AppError('Exhibit not found', 404, 'EXHIBIT_NOT_FOUND');
    }

    db.prepare('INSERT OR IGNORE INTO favourites (user_id, exhibit_id) VALUES (?, ?)').run(
      req.user.id,
      req.params.exhibitId
    );
    res.status(201).json({ ok: true });
  })
);

router.delete(
  '/:exhibitId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    db.prepare('DELETE FROM favourites WHERE user_id = ? AND exhibit_id = ?').run(
      req.user.id,
      req.params.exhibitId
    );
    res.json({ ok: true });
  })
);

export default router;
