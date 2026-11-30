const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { AppError } = require('./errorMiddleware');

/**
 * Extracts and verifies a Bearer JWT token from the Authorization header.
 */
async function verifyToken(token) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET is not configured on the server', 500);
  }
  const decoded = jwt.verify(token, secret);
  const [rows] = await pool.query(
    'SELECT id, username, email, full_name, bio, location, profile_picture, created_at FROM users WHERE id = ?',
    [decoded.userId]
  );
  if (rows.length === 0) {
    throw new AppError('User belonging to this token no longer exists', 401);
  }
  return rows[0];
}

/**
 * Protects private routes; rejects missing or invalid tokens with 401.
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new AppError('Authentication token is missing.', 401));
    }

    req.user = await verifyToken(token);
    return next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return next(new AppError('Invalid or expired authentication token.', 401));
    }
    return next(err);
  }
}

/**
 * Attaches req.user when a valid token is present, without failing anonymous requests.
 */
async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        req.user = await verifyToken(token);
      }
    }
  } catch (_) {
    req.user = null;
  }
  return next();
}

module.exports = {
  authenticate,
  optionalAuth,
};
