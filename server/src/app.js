import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { errorHandler } from './utils/errors.js';

import authRoutes from './routes/auth.js';
import exhibitRoutes from './routes/exhibits.js';
import favouriteRoutes from './routes/favourites.js';
import slotRoutes from './routes/slots.js';
import ticketTypeRoutes from './routes/ticketTypes.js';
import bookingRoutes from './routes/bookings.js';
import paymentRoutes from './routes/payments.js';
import ticketRoutes from './routes/tickets.js';
import reportRoutes from './routes/reports.js';
import staffRoutes from './routes/staff.js';

export function createApp() {
  const app = express();
  if (env.isVercel) {
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: env.isVercel ? true : env.clientUrl,
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));

  // Serve uploaded exhibit images and audio files
  app.use('/uploads', express.static(env.uploadsDir));

  const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: env.nodeEnv === 'test' ? 1000 : 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication requests, please try again shortly.', code: 'RATE_LIMITED' },
  });

  const paymentLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: env.nodeEnv === 'test' ? 1000 : 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many payment requests, please try again shortly.', code: 'RATE_LIMITED' },
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'smart-museum-guide-api' });
  });

  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/exhibits', exhibitRoutes);
  app.use('/api/favourites', favouriteRoutes);
  app.use('/api/slots', slotRoutes);
  app.use('/api/ticket-types', ticketTypeRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/payments', paymentLimiter, paymentRoutes);
  app.use('/api/tickets', ticketRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/staff', staffRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'API endpoint not found', code: 'NOT_FOUND' });
  });

  app.use(errorHandler);
  return app;
}
