import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getDb } from '../db/database.js';
import { AppError } from '../utils/errors.js';

export const COOKIE_NAME = 'smg_token';

export function signAuthToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email },
    env.jwtSecret,
    { expiresIn: '7d' }
  );
}

export function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
  });
}

function extractToken(req) {
  if (req.cookies && req.cookies[COOKIE_NAME]) {
    return req.cookies[COOKIE_NAME];
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }
  return null;
}

/**
 * Attaches req.user if a valid JWT is present, without failing if absent.
 */
export function optionalAuth(req, _res, next) {
  const token = extractToken(req);
  if (!token) return next();

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const db = getDb();
    const user = db
      .prepare('SELECT id, name, email, role, language, active, created_at FROM users WHERE id = ?')
      .get(payload.sub);
    if (user && user.active === 1) {
      req.user = user;
    }
  } catch {
    // Ignore invalid optional tokens
  }
  return next();
}

/**
 * Requires an authenticated, active user.
 */
export function requireAuth(req, _res, next) {
  const token = extractToken(req);
  if (!token) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const db = getDb();
    const user = db
      .prepare('SELECT id, name, email, role, language, active, created_at FROM users WHERE id = ?')
      .get(payload.sub);
    if (!user || user.active !== 1) {
      return next(new AppError('Account not found or disabled', 401, 'UNAUTHORIZED'));
    }
    req.user = user;
    return next();
  } catch {
    return next(new AppError('Invalid or expired session', 401, 'UNAUTHORIZED'));
  }
}

/**
 * Requires the authenticated user to hold one of the specified roles.
 */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new AppError('Insufficient permissions', 403, 'FORBIDDEN'));
    }
    return next();
  };
}
