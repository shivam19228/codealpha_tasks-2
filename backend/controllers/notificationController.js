const { pool } = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/errorMiddleware');
const { parsePositiveInt } = require('../middleware/validateMiddleware');

/**
 * GET /api/notifications
 */
const getNotifications = asyncHandler(async (req, res) => {
  const currentUserId = req.user.id;

  const [rows] = await pool.query(
    `SELECT
       n.id,
       n.type,
       n.post_id,
       n.comment_id,
       n.is_read,
       n.created_at,
       actor.id AS actor_id,
       actor.username AS actor_username,
       actor.full_name AS actor_full_name,
       actor.profile_picture AS actor_profile_picture,
       p.content AS post_content,
       p.image_url AS post_image_url,
       c.content AS comment_content
     FROM notifications n
     INNER JOIN users actor ON actor.id = n.actor_id
     LEFT JOIN posts p ON p.id = n.post_id
     LEFT JOIN comments c ON c.id = n.comment_id
     WHERE n.recipient_id = ?
     ORDER BY n.created_at DESC, n.id DESC
     LIMIT 60`,
    [currentUserId]
  );

  const [[{ unread_count }]] = await pool.query(
    'SELECT COUNT(*) AS unread_count FROM notifications WHERE recipient_id = ? AND is_read = 0',
    [currentUserId]
  );

  res.status(200).json({
    success: true,
    unread_count,
    notifications: rows.map((n) => ({
      ...n,
      is_read: Boolean(n.is_read),
    })),
  });
});

/**
 * GET /api/notifications/unread-count
 */
const getUnreadCount = asyncHandler(async (req, res) => {
  const [[{ unread_count }]] = await pool.query(
    'SELECT COUNT(*) AS unread_count FROM notifications WHERE recipient_id = ? AND is_read = 0',
    [req.user.id]
  );

  res.status(200).json({
    success: true,
    unread_count,
  });
});

/**
 * PATCH /api/notifications/:id/read
 */
const markAsRead = asyncHandler(async (req, res, next) => {
  const notificationId = parsePositiveInt(req.params.id, 'notification id');
  const currentUserId = req.user.id;

  const [result] = await pool.query(
    'UPDATE notifications SET is_read = 1 WHERE id = ? AND recipient_id = ?',
    [notificationId, currentUserId]
  );

  if (result.affectedRows === 0) {
    return next(new AppError('Notification not found.', 404));
  }

  const [[{ unread_count }]] = await pool.query(
    'SELECT COUNT(*) AS unread_count FROM notifications WHERE recipient_id = ? AND is_read = 0',
    [currentUserId]
  );

  res.status(200).json({
    success: true,
    message: 'Notification marked as read.',
    unread_count,
  });
});

/**
 * PATCH /api/notifications/read-all
 */
const markAllAsRead = asyncHandler(async (req, res) => {
  const currentUserId = req.user.id;

  await pool.query('UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND is_read = 0', [
    currentUserId,
  ]);

  res.status(200).json({
    success: true,
    message: 'All notifications marked as read.',
    unread_count: 0,
  });
});

module.exports = {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
};
