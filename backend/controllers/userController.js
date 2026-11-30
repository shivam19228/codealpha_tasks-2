const { pool } = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/errorMiddleware');
const { parsePositiveInt } = require('../middleware/validateMiddleware');
const { removeUploadedFile } = require('../middleware/uploadMiddleware');

/**
 * GET /api/users/search?q=term
 */
const searchUsers = asyncHandler(async (req, res) => {
  const query = String(req.query.q || '').trim();
  const currentUserId = req.user.id;

  let sql;
  let params;

  if (query) {
    const likeTerm = `%${query}%`;
    sql = `
      SELECT
        u.id,
        u.username,
        u.full_name,
        u.bio,
        u.location,
        u.profile_picture,
        u.created_at,
        (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count,
        (SELECT COUNT(*) FROM followers f WHERE f.following_id = u.id) AS followers_count,
        (SELECT COUNT(*) FROM followers f WHERE f.follower_id = u.id) AS following_count,
        EXISTS(
          SELECT 1 FROM followers f
          WHERE f.follower_id = ? AND f.following_id = u.id
        ) AS is_following
      FROM users u
      WHERE u.username LIKE ? OR u.full_name LIKE ?
      ORDER BY (u.username LIKE ?) DESC, followers_count DESC, u.username ASC
      LIMIT 40
    `;
    params = [currentUserId, likeTerm, likeTerm, `${query}%`];
  } else {
    sql = `
      SELECT
        u.id,
        u.username,
        u.full_name,
        u.bio,
        u.location,
        u.profile_picture,
        u.created_at,
        (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count,
        (SELECT COUNT(*) FROM followers f WHERE f.following_id = u.id) AS followers_count,
        (SELECT COUNT(*) FROM followers f WHERE f.follower_id = u.id) AS following_count,
        EXISTS(
          SELECT 1 FROM followers f
          WHERE f.follower_id = ? AND f.following_id = u.id
        ) AS is_following
      FROM users u
      ORDER BY followers_count DESC, u.created_at DESC
      LIMIT 25
    `;
    params = [currentUserId];
  }

  const [rows] = await pool.query(sql, params);
  const users = rows.map((u) => ({
    ...u,
    is_following: Boolean(u.is_following),
    is_own_profile: u.id === currentUserId,
  }));

  res.status(200).json({
    success: true,
    users,
  });
});

/**
 * GET /api/users/suggestions
 */
const getSuggestions = asyncHandler(async (req, res) => {
  const currentUserId = req.user.id;
  const [rows] = await pool.query(
    `SELECT
       u.id,
       u.username,
       u.full_name,
       u.bio,
       u.location,
       u.profile_picture,
       (SELECT COUNT(*) FROM followers f WHERE f.following_id = u.id) AS followers_count
     FROM users u
     WHERE u.id <> ?
       AND NOT EXISTS (
         SELECT 1 FROM followers f
         WHERE f.follower_id = ? AND f.following_id = u.id
       )
     ORDER BY followers_count DESC, u.created_at DESC
     LIMIT 5`,
    [currentUserId, currentUserId]
  );

  res.status(200).json({
    success: true,
    users: rows.map((u) => ({ ...u, is_following: false })),
  });
});

/**
 * GET /api/users/:id
 */
const getUserProfile = asyncHandler(async (req, res, next) => {
  const targetUserId = parsePositiveInt(req.params.id, 'user id');
  const currentUserId = req.user.id;

  const [rows] = await pool.query(
    `SELECT
       u.id,
       u.username,
       u.email,
       u.full_name,
       u.bio,
       u.location,
       u.profile_picture,
       u.created_at,
       (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count,
       (SELECT COUNT(*) FROM followers f WHERE f.following_id = u.id) AS followers_count,
       (SELECT COUNT(*) FROM followers f WHERE f.follower_id = u.id) AS following_count,
       EXISTS(
         SELECT 1 FROM followers f
         WHERE f.follower_id = ? AND f.following_id = u.id
       ) AS is_following
     FROM users u
     WHERE u.id = ?
     LIMIT 1`,
    [currentUserId, targetUserId]
  );

  if (rows.length === 0) {
    return next(new AppError('User not found.', 404));
  }

  const user = rows[0];
  const isOwnProfile = user.id === currentUserId;
  if (!isOwnProfile) {
    delete user.email;
  }

  res.status(200).json({
    success: true,
    user: {
      ...user,
      is_following: Boolean(user.is_following),
      is_own_profile: isOwnProfile,
    },
  });
});

/**
 * PUT /api/users/profile
 */
const updateProfile = asyncHandler(async (req, res, next) => {
  const currentUserId = req.user.id;
  const { username, full_name, bio, location, remove_avatar } = req.body;

  const updates = [];
  const params = [];

  if (username !== undefined && username !== req.user.username) {
    const [existing] = await pool.query(
      'SELECT id FROM users WHERE username = ? AND id <> ?',
      [username, currentUserId]
    );
    if (existing.length > 0) {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return next(new AppError('This username is already taken.', 409));
    }
    updates.push('username = ?');
    params.push(username);
  }

  if (full_name !== undefined) {
    updates.push('full_name = ?');
    params.push(full_name);
  }
  if (bio !== undefined) {
    updates.push('bio = ?');
    params.push(String(bio).trim());
  }
  if (location !== undefined) {
    updates.push('location = ?');
    params.push(String(location).trim());
  }

  let oldPictureToRemove = null;
  if (req.file) {
    const newPath = `/uploads/${req.file.filename}`;
    updates.push('profile_picture = ?');
    params.push(newPath);
    if (req.user.profile_picture) {
      oldPictureToRemove = req.user.profile_picture;
    }
  } else if (remove_avatar === 'true' || remove_avatar === true) {
    updates.push('profile_picture = ?');
    params.push('');
    if (req.user.profile_picture) {
      oldPictureToRemove = req.user.profile_picture;
    }
  }

  if (updates.length === 0) {
    return next(new AppError('No profile changes provided.', 400));
  }

  params.push(currentUserId);
  await pool.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

  if (oldPictureToRemove) {
    removeUploadedFile(oldPictureToRemove);
  }

  const [rows] = await pool.query(
    `SELECT
       u.id, u.username, u.email, u.full_name, u.bio, u.location, u.profile_picture, u.created_at,
       (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count,
       (SELECT COUNT(*) FROM followers f WHERE f.following_id = u.id) AS followers_count,
       (SELECT COUNT(*) FROM followers f WHERE f.follower_id = u.id) AS following_count
     FROM users u
     WHERE u.id = ?`,
    [currentUserId]
  );

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully.',
    user: {
      ...rows[0],
      is_own_profile: true,
    },
  });
});

/**
 * POST /api/users/:id/follow
 */
const followUser = asyncHandler(async (req, res, next) => {
  const targetUserId = parsePositiveInt(req.params.id, 'user id');
  const currentUserId = req.user.id;

  if (targetUserId === currentUserId) {
    return next(new AppError('You cannot follow yourself.', 400));
  }

  const [targetRows] = await pool.query('SELECT id FROM users WHERE id = ?', [targetUserId]);
  if (targetRows.length === 0) {
    return next(new AppError('User not found.', 404));
  }

  const [existingFollow] = await pool.query(
    'SELECT id FROM followers WHERE follower_id = ? AND following_id = ?',
    [currentUserId, targetUserId]
  );
  if (existingFollow.length > 0) {
    return next(new AppError('You are already following this user.', 409));
  }

  await pool.query(
    'INSERT INTO followers (follower_id, following_id) VALUES (?, ?)',
    [currentUserId, targetUserId]
  );

  await pool.query(
    `INSERT INTO notifications (recipient_id, actor_id, type)
     VALUES (?, ?, 'follow')`,
    [targetUserId, currentUserId]
  );

  const [[counts]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM followers WHERE following_id = ?) AS followers_count,
       (SELECT COUNT(*) FROM followers WHERE follower_id = ?) AS following_count`,
    [targetUserId, targetUserId]
  );

  res.status(201).json({
    success: true,
    message: 'User followed successfully.',
    is_following: true,
    ...counts,
  });
});

/**
 * DELETE /api/users/:id/follow
 */
const unfollowUser = asyncHandler(async (req, res, next) => {
  const targetUserId = parsePositiveInt(req.params.id, 'user id');
  const currentUserId = req.user.id;

  if (targetUserId === currentUserId) {
    return next(new AppError('You cannot unfollow yourself.', 400));
  }

  const [result] = await pool.query(
    'DELETE FROM followers WHERE follower_id = ? AND following_id = ?',
    [currentUserId, targetUserId]
  );

  if (result.affectedRows === 0) {
    return next(new AppError('You are not following this user.', 404));
  }

  const [[counts]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM followers WHERE following_id = ?) AS followers_count,
       (SELECT COUNT(*) FROM followers WHERE follower_id = ?) AS following_count`,
    [targetUserId, targetUserId]
  );

  res.status(200).json({
    success: true,
    message: 'User unfollowed successfully.',
    is_following: false,
    ...counts,
  });
});

/**
 * GET /api/users/:id/followers
 */
const getFollowers = asyncHandler(async (req, res, next) => {
  const targetUserId = parsePositiveInt(req.params.id, 'user id');
  const currentUserId = req.user.id;

  const [exists] = await pool.query('SELECT id FROM users WHERE id = ?', [targetUserId]);
  if (exists.length === 0) {
    return next(new AppError('User not found.', 404));
  }

  const [rows] = await pool.query(
    `SELECT
       u.id,
       u.username,
       u.full_name,
       u.bio,
       u.profile_picture,
       EXISTS(
         SELECT 1 FROM followers f2
         WHERE f2.follower_id = ? AND f2.following_id = u.id
       ) AS is_following
     FROM followers f
     INNER JOIN users u ON u.id = f.follower_id
     WHERE f.following_id = ?
     ORDER BY f.created_at DESC`,
    [currentUserId, targetUserId]
  );

  res.status(200).json({
    success: true,
    users: rows.map((u) => ({
      ...u,
      is_following: Boolean(u.is_following),
      is_own_profile: u.id === currentUserId,
    })),
  });
});

/**
 * GET /api/users/:id/following
 */
const getFollowing = asyncHandler(async (req, res, next) => {
  const targetUserId = parsePositiveInt(req.params.id, 'user id');
  const currentUserId = req.user.id;

  const [exists] = await pool.query('SELECT id FROM users WHERE id = ?', [targetUserId]);
  if (exists.length === 0) {
    return next(new AppError('User not found.', 404));
  }

  const [rows] = await pool.query(
    `SELECT
       u.id,
       u.username,
       u.full_name,
       u.bio,
       u.profile_picture,
       EXISTS(
         SELECT 1 FROM followers f2
         WHERE f2.follower_id = ? AND f2.following_id = u.id
       ) AS is_following
     FROM followers f
     INNER JOIN users u ON u.id = f.following_id
     WHERE f.follower_id = ?
     ORDER BY f.created_at DESC`,
    [currentUserId, targetUserId]
  );

  res.status(200).json({
    success: true,
    users: rows.map((u) => ({
      ...u,
      is_following: Boolean(u.is_following),
      is_own_profile: u.id === currentUserId,
    })),
  });
});

module.exports = {
  searchUsers,
  getSuggestions,
  getUserProfile,
  updateProfile,
  followUser,
  unfollowUser,
  getFollowers,
  getFollowing,
};
