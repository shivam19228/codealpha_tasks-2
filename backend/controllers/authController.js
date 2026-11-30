const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/errorMiddleware');

const SALT_ROUNDS = 10;

function signAuthToken(userId) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET is not configured on the server.', 500);
  }
  return jwt.sign({ userId }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function sanitizeUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    full_name: user.full_name,
    bio: user.bio || '',
    location: user.location || '',
    profile_picture: user.profile_picture || '',
    created_at: user.created_at,
  };
}

/**
 * POST /api/auth/register
 */
const register = asyncHandler(async (req, res, next) => {
  const { username, email, password, full_name, bio = '', location = '' } = req.body;

  const [existingEmail] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  if (existingEmail.length > 0) {
    return next(new AppError('An account with this email already exists.', 409));
  }

  const [existingUsername] = await pool.query('SELECT id FROM users WHERE username = ?', [username]);
  if (existingUsername.length > 0) {
    return next(new AppError('This username is already taken.', 409));
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  const [result] = await pool.query(
    `INSERT INTO users (username, email, password_hash, full_name, bio, location)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [username, email, passwordHash, full_name, String(bio).trim().slice(0, 300), String(location).trim().slice(0, 100)]
  );

  const [rows] = await pool.query(
    'SELECT id, username, email, full_name, bio, location, profile_picture, created_at FROM users WHERE id = ?',
    [result.insertId]
  );

  const user = sanitizeUser(rows[0]);
  const token = signAuthToken(user.id);

  res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    token,
    user: {
      ...user,
      posts_count: 0,
      followers_count: 0,
      following_count: 0,
      unread_notifications_count: 0,
    },
  });
});

/**
 * POST /api/auth/login
 */
const login = asyncHandler(async (req, res, next) => {
  const { loginId, password } = req.body;

  const [rows] = await pool.query(
    `SELECT id, username, email, password_hash, full_name, bio, location, profile_picture, created_at
     FROM users
     WHERE email = ? OR username = ?
     LIMIT 1`,
    [loginId.toLowerCase(), loginId]
  );

  if (rows.length === 0) {
    return next(new AppError('Invalid email/username or password.', 401));
  }

  const userRecord = rows[0];
  const isMatch = await bcrypt.compare(password, userRecord.password_hash);
  if (!isMatch) {
    return next(new AppError('Invalid email/username or password.', 401));
  }

  const token = signAuthToken(userRecord.id);

  const [[counts]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM posts WHERE user_id = ?) AS posts_count,
       (SELECT COUNT(*) FROM followers WHERE following_id = ?) AS followers_count,
       (SELECT COUNT(*) FROM followers WHERE follower_id = ?) AS following_count,
       (SELECT COUNT(*) FROM notifications WHERE recipient_id = ? AND is_read = 0) AS unread_notifications_count`,
    [userRecord.id, userRecord.id, userRecord.id, userRecord.id]
  );

  res.status(200).json({
    success: true,
    message: 'Logged in successfully.',
    token,
    user: {
      ...sanitizeUser(userRecord),
      ...counts,
    },
  });
});

/**
 * GET /api/auth/me
 */
const getMe = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const [[counts]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM posts WHERE user_id = ?) AS posts_count,
       (SELECT COUNT(*) FROM followers WHERE following_id = ?) AS followers_count,
       (SELECT COUNT(*) FROM followers WHERE follower_id = ?) AS following_count,
       (SELECT COUNT(*) FROM notifications WHERE recipient_id = ? AND is_read = 0) AS unread_notifications_count`,
    [userId, userId, userId, userId]
  );

  res.status(200).json({
    success: true,
    user: {
      ...sanitizeUser(req.user),
      ...counts,
    },
  });
});

/**
 * POST /api/auth/logout
 */
const logout = asyncHandler(async (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
});

module.exports = {
  register,
  login,
  getMe,
  logout,
};
