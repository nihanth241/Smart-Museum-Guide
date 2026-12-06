import express from 'express';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();

function buildDateFilter(from, to, column) {
  const clauses = [];
  const params = [];
  if (from) {
    clauses.push(`date(${column}) >= date(?)`);
    params.push(from);
  }
  if (to) {
    clauses.push(`date(${column}) <= date(?)`);
    params.push(to);
  }
  return {
    sql: clauses.length ? ` AND ${clauses.join(' AND ')}` : '',
    params,
  };
}

router.get('/summary', requireAuth, requireRole('ADMIN'), (req, res) => {
  const db = getDb();
  const { from, to } = req.query;
  const bFilter = buildDateFilter(from, to, 'b.created_at');
  const sFilter = buildDateFilter(from, to, 'sl.scanned_at');

  const bookingStats = db
    .prepare(
      `SELECT
         COUNT(DISTINCT b.id) AS totalBookings,
         COALESCE(SUM(CASE WHEN b.status = 'CONFIRMED' THEN b.total_amount ELSE 0 END), 0) AS totalRevenue,
         COALESCE(SUM(CASE WHEN b.status = 'CONFIRMED' THEN (SELECT SUM(quantity) FROM booking_items WHERE booking_id = b.id) ELSE 0 END), 0) AS totalVisitors
       FROM bookings b
       WHERE 1=1 ${bFilter.sql}`
    )
    .get(...bFilter.params);

  const scanStats = db
    .prepare(
      `SELECT COUNT(*) AS totalScans FROM scan_logs sl WHERE 1=1 ${sFilter.sql}`
    )
    .get(...sFilter.params);

  const activeExhibits = db
    .prepare('SELECT COUNT(*) AS count FROM exhibits WHERE active = 1')
    .get().count;

  const slotOccupancy = db
    .prepare(
      `SELECT
         COALESCE(SUM(capacity), 0) AS totalCapacity,
         COALESCE(SUM(booked), 0) AS totalBooked
       FROM slots
       WHERE date >= date('now', '-7 days')`
    )
    .get();

  const occupancyRate =
    slotOccupancy.totalCapacity > 0
      ? Math.round((slotOccupancy.totalBooked / slotOccupancy.totalCapacity) * 100)
      : 0;

  res.json({
    summary: {
      totalBookings: bookingStats.totalBookings || 0,
      totalRevenue: bookingStats.totalRevenue || 0,
      totalVisitors: bookingStats.totalVisitors || 0,
      totalScans: scanStats.totalScans || 0,
      activeExhibits,
      occupancyRate,
    },
  });
});

router.get('/sales', requireAuth, requireRole('ADMIN'), (req, res) => {
  const db = getDb();
  const { from, to } = req.query;
  const filter = buildDateFilter(from, to, 's.date');

  const rows = db
    .prepare(
      `SELECT s.date,
              COUNT(DISTINCT b.id) AS bookings,
              COALESCE(SUM(b.total_amount), 0) AS revenue,
              COALESCE(SUM(bi.quantity), 0) AS visitors
       FROM slots s
       LEFT JOIN bookings b ON b.slot_id = s.id AND b.status = 'CONFIRMED'
       LEFT JOIN booking_items bi ON bi.booking_id = b.id
       WHERE 1=1 ${filter.sql}
       GROUP BY s.date
       ORDER BY s.date ASC
       LIMIT 30`
    )
    .all(...filter.params);

  res.json({ sales: rows });
});

router.get('/visitors', requireAuth, requireRole('ADMIN'), (req, res) => {
  const db = getDb();
  const { from, to } = req.query;
  const filter = buildDateFilter(from, to, 's.date');

  const slotOccupancy = db
    .prepare(
      `SELECT s.date, s.start_time || '-' || s.end_time AS window,
              SUM(s.capacity) AS capacity, SUM(s.booked) AS booked
       FROM slots s
       WHERE 1=1 ${filter.sql}
       GROUP BY s.date, s.start_time, s.end_time
       ORDER BY s.date ASC, s.start_time ASC
       LIMIT 40`
    )
    .all(...filter.params);

  const scansPerDay = db
    .prepare(
      `SELECT date(scanned_at) AS date, COUNT(*) AS scans
       FROM scan_logs
       GROUP BY date(scanned_at)
       ORDER BY date ASC
       LIMIT 30`
    )
    .all();

  res.json({ slotOccupancy, scansPerDay });
});

router.get('/popular-exhibits', requireAuth, requireRole('ADMIN'), (req, res) => {
  const db = getDb();
  const { from, to } = req.query;
  const filter = buildDateFilter(from, to, 'sl.scanned_at');

  const rows = db
    .prepare(
      `SELECT e.id, e.tag_id, e.category, e.gallery, et.title,
              COUNT(sl.id) AS scans,
              SUM(CASE WHEN sl.source = 'QR' THEN 1 ELSE 0 END) AS qr_scans,
              SUM(CASE WHEN sl.source = 'NFC' THEN 1 ELSE 0 END) AS nfc_scans,
              SUM(CASE WHEN sl.source = 'MANUAL' THEN 1 ELSE 0 END) AS manual_scans
       FROM exhibits e
       LEFT JOIN exhibit_translations et ON et.exhibit_id = e.id AND et.language = 'en'
       LEFT JOIN scan_logs sl ON sl.exhibit_id = e.id ${filter.sql}
       GROUP BY e.id
       ORDER BY scans DESC
       LIMIT 10`
    )
    .all(...filter.params);

  res.json({ exhibits: rows });
});

router.get('/export', requireAuth, requireRole('ADMIN'), (req, res) => {
  const db = getDb();
  const { from, to } = req.query;
  const filter = buildDateFilter(from, to, 's.date');

  const rows = db
    .prepare(
      `SELECT b.id AS booking_id, u.name AS visitor_name, u.email AS visitor_email,
              s.date AS slot_date, s.start_time, s.end_time,
              b.status, b.total_amount, b.created_at,
              COALESCE((SELECT SUM(quantity) FROM booking_items WHERE booking_id = b.id), 0) AS visitors
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       JOIN slots s ON s.id = b.slot_id
       WHERE 1=1 ${filter.sql}
       ORDER BY b.created_at DESC`
    )
    .all(...filter.params);

  const header = 'Booking ID,Visitor Name,Email,Slot Date,Start Time,End Time,Status,Visitors,Total Amount (INR),Created At';
  const lines = rows.map((r) =>
    [
      r.booking_id,
      `"${String(r.visitor_name).replace(/"/g, '""')}"`,
      r.visitor_email,
      r.slot_date,
      r.start_time,
      r.end_time,
      r.status,
      r.visitors,
      r.total_amount,
      r.created_at,
    ].join(',')
  );

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="museum-bookings-report.csv"');
  res.send([header, ...lines].join('\n'));
});

export default router;
