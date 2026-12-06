import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const isVercel = Boolean(process.env.VERCEL);

const defaultClientUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}`
  : 'http://localhost:5173';

export const env = {
  isVercel,
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || defaultClientUrl,
  jwtSecret: process.env.JWT_SECRET || 'dev-smart-museum-jwt-secret-change-me',
  qrHmacSecret: process.env.QR_HMAC_SECRET || 'dev-smart-museum-qr-hmac-secret-change-me',
  databasePath:
    process.env.DATABASE_PATH === ':memory:'
      ? ':memory:'
      : process.env.DATABASE_PATH
      ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
      : isVercel
      ? '/tmp/museum.db'
      : path.resolve(__dirname, '../../data/museum.db'),
  uploadsDir: isVercel
    ? '/tmp/uploads'
    : path.resolve(__dirname, '../../uploads'),
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'Smart Museum Guide <no-reply@smartmuseum.local>',
  },
};
