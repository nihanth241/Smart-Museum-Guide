import crypto from 'crypto';
import QRCode from 'qrcode';
import { env } from '../config/env.js';

/**
 * Generates an HMAC-SHA256 signed e-ticket QR payload.
 * Format: SMG1.<base64url(json)>.<hmac_hex>
 */
export function signTicketPayload(payloadObj) {
  const data = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', env.qrHmacSecret)
    .update(data)
    .digest('base64url');
  return `SMG1.${data}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 signed e-ticket QR payload.
 * Returns decoded payload if valid, or null if tampered/invalid.
 */
export function verifyTicketPayload(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'SMG1') return null;

  const [, data, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', env.qrHmacSecret)
    .update(data)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export async function generateQrDataUrl(text, options = {}) {
  return QRCode.toDataURL(text, {
    width: options.width || 320,
    margin: 2,
    color: {
      dark: '#141B2D',
      light: '#FFFFFF',
    },
  });
}

export async function generateQrSvg(text, options = {}) {
  return QRCode.toString(text, {
    type: 'svg',
    width: options.width || 320,
    margin: 2,
    color: {
      dark: '#141B2D',
      light: '#FFFFFF',
    },
  });
}

export async function generateQrBuffer(text, options = {}) {
  return QRCode.toBuffer(text, {
    width: options.width || 400,
    margin: 2,
    color: {
      dark: '#141B2D',
      light: '#FFFFFF',
    },
  });
}
