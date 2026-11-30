const { pool } = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/errorMiddleware');
const { parsePositiveInt } = require('../middleware/validateMiddleware');
const { removeUploadedFile } = require('../middleware/uploadMiddleware');

/**
 * Hydrates posts with their comments list in chronological order.
 */
async function attachCommentsToPosts(posts, currentUserId) {
  if (posts.length === 0) return [];

  const postIds = posts.map((p) => p.id);
  const [commentRows] = await pool.query(
    `SELECT
       c.id,
       c.post_id,
       c.user_id,
       c.content,
       c.created_at,
       u.username,
       u.full_name,
       u.profile_picture
     FROM comments c
     INNER JOIN users u ON u.id = c.user_id
     WHERE c.post_id IN (?)
     ORDER BY c.created_at ASC, c.id ASC`,
    [postIds]
  );

  const commentsByPost = new Map();
  for (const c of commentRows) {
    if (!commentsByPost.has(c.post_id)) {
      commentsByPost.set(c.post_id, []);
    }
    commentsByPost.get(c.post_id).push({
      ...c,
      is_owner: c.user_id === currentUserId,
    });
  }

  return posts.map((post) => ({
    ...post,
    is_liked: Boolean(post.is_liked),
    is_owner: post.user_id === currentUserId,
    comments: commentsByPost.get(post.id) || [],
  }));
}

const POST_SELECT_FIELDS = `
  p.id,
  p.user_id,
  p.content,
  p.image_url,
  p.created_at,
  p.updated_at,
  u.username,
  u.full_name,
  u.profile_picture,
  (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS likes_count,
  (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments_count,
  EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) AS is_liked
`;

/**
 * GET /api/posts/feed?filter=latest|following&limit=20&offset=0
 */
const getFeed = asyncHandler(async (req, res) => {
  const currentUserId = req.user.id;
  const filter = req.query.filter === 'following' ? 'following' : 'latest';
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  let sql;
  let params;

  if (filter === 'following') {
    sql = `
      SELECT ${POST_SELECT_FIELDS}
      FROM posts p
      INNER JOIN users u ON u.id = p.user_id
      INNER JOIN followers f ON f.following_id = p.user_id AND f.follower_id = ?
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT ? OFFSET ?
    `;
    params = [currentUserId, currentUserId, limit, offset];
  } else {
    sql = `
      SELECT ${POST_SELECT_FIELDS}
      FROM posts p
      INNER JOIN users u ON u.id = p.user_id
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT ? OFFSET ?
    `;
    params = [currentUserId, limit, offset];
  }

  const [rows] = await pool.query(sql, params);
  const posts = await attachCommentsToPosts(rows, currentUserId);

  res.status(200).json({
    success: true,
    filter,
    posts,
  });
});

/**
 * GET /api/posts/user/:userId
 */
const getUserPosts = asyncHandler(async (req, res, next) => {
  const targetUserId = parsePositiveInt(req.params.userId, 'user id');
  const currentUserId = req.user.id;

  const [userRows] = await pool.query('SELECT id FROM users WHERE id = ?', [targetUserId]);
  if (userRows.length === 0) {
    return next(new AppError('User not found.', 404));
  }

  const [rows] = await pool.query(
    `SELECT ${POST_SELECT_FIELDS}
     FROM posts p
     INNER JOIN users u ON u.id = p.user_id
     WHERE p.user_id = ?
     ORDER BY p.created_at DESC, p.id DESC`,
    [currentUserId, targetUserId]
  );

  const posts = await attachCommentsToPosts(rows, currentUserId);

  res.status(200).json({
    success: true,
    posts,
  });
});

/**
 * GET /api/posts/:id
 */
const getPostById = asyncHandler(async (req, res, next) => {
  const postId = parsePositiveInt(req.params.id, 'post id');
  const currentUserId = req.user.id;

  const [rows] = await pool.query(
    `SELECT ${POST_SELECT_FIELDS}
     FROM posts p
     INNER JOIN users u ON u.id = p.user_id
     WHERE p.id = ?
     LIMIT 1`,
    [currentUserId, postId]
  );

  if (rows.length === 0) {
    return next(new AppError('Post not found.', 404));
  }

  const [post] = await attachCommentsToPosts(rows, currentUserId);

  res.status(200).json({
    success: true,
    post,
  });
});

/**
 * POST /api/posts
 */
const createPost = asyncHandler(async (req, res, next) => {
  const currentUserId = req.user.id;
  const content = String(req.body.content || '').trim();
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : '';

  if (!content && !imageUrl) {
    return next(new AppError('A post must contain text content or an image.', 400));
  }
  if (content.length > 2200) {
    if (req.file) removeUploadedFile(imageUrl);
    return next(new AppError('Post content cannot exceed 2200 characters.', 400));
  }

  const [result] = await pool.query(
    'INSERT INTO posts (user_id, content, image_url) VALUES (?, ?, ?)',
    [currentUserId, content, imageUrl]
  );

  const [rows] = await pool.query(
    `SELECT ${POST_SELECT_FIELDS}
     FROM posts p
     INNER JOIN users u ON u.id = p.user_id
     WHERE p.id = ?`,
    [currentUserId, result.insertId]
  );

  const [post] = await attachCommentsToPosts(rows, currentUserId);

  res.status(201).json({
    success: true,
    message: 'Post created successfully.',
    post,
  });
});

/**
 * PUT /api/posts/:id
 */
const updatePost = asyncHandler(async (req, res, next) => {
  const postId = parsePositiveInt(req.params.id, 'post id');
  const currentUserId = req.user.id;

  const [existingRows] = await pool.query(
    'SELECT id, user_id, content, image_url FROM posts WHERE id = ?',
    [postId]
  );
  if (existingRows.length === 0) {
    if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
    return next(new AppError('Post not found.', 404));
  }

  const existingPost = existingRows[0];
  if (existingPost.user_id !== currentUserId) {
    if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
    return next(new AppError('You are not authorized to edit this post.', 403));
  }

  const nextContent =
    req.body.content !== undefined ? String(req.body.content).trim() : existingPost.content;

  let nextImageUrl = existingPost.image_url;
  let oldImageToDelete = null;

  if (req.file) {
    nextImageUrl = `/uploads/${req.file.filename}`;
    if (existingPost.image_url) {
      oldImageToDelete = existingPost.image_url;
    }
  } else if (req.body.remove_image === 'true' || req.body.remove_image === true) {
    nextImageUrl = '';
    if (existingPost.image_url) {
      oldImageToDelete = existingPost.image_url;
    }
  }

  if (!nextContent && !nextImageUrl) {
    if (req.file) removeUploadedFile(nextImageUrl);
    return next(new AppError('A post must contain text content or an image.', 400));
  }
  if (nextContent.length > 2200) {
    if (req.file) removeUploadedFile(nextImageUrl);
    return next(new AppError('Post content cannot exceed 2200 characters.', 400));
  }

  await pool.query('UPDATE posts SET content = ?, image_url = ? WHERE id = ?', [
    nextContent,
    nextImageUrl,
    postId,
  ]);

  if (oldImageToDelete) {
    removeUploadedFile(oldImageToDelete);
  }

  const [rows] = await pool.query(
    `SELECT ${POST_SELECT_FIELDS}
     FROM posts p
     INNER JOIN users u ON u.id = p.user_id
     WHERE p.id = ?`,
    [currentUserId, postId]
  );
  const [post] = await attachCommentsToPosts(rows, currentUserId);

  res.status(200).json({
    success: true,
    message: 'Post updated successfully.',
    post,
  });
});

/**
 * DELETE /api/posts/:id
 */
const deletePost = asyncHandler(async (req, res, next) => {
  const postId = parsePositiveInt(req.params.id, 'post id');
  const currentUserId = req.user.id;

  const [existingRows] = await pool.query(
    'SELECT id, user_id, image_url FROM posts WHERE id = ?',
    [postId]
  );
  if (existingRows.length === 0) {
    return next(new AppError('Post not found.', 404));
  }

  const post = existingRows[0];
  if (post.user_id !== currentUserId) {
    return next(new AppError('You are not authorized to delete this post.', 403));
  }

  await pool.query('DELETE FROM posts WHERE id = ?', [postId]);

  if (post.image_url) {
    removeUploadedFile(post.image_url);
  }

  res.status(200).json({
    success: true,
    message: 'Post deleted successfully.',
  });
});

/**
 * POST /api/posts/:id/like
 */
const likePost = asyncHandler(async (req, res, next) => {
  const postId = parsePositiveInt(req.params.id, 'post id');
  const currentUserId = req.user.id;

  const [postRows] = await pool.query('SELECT id, user_id FROM posts WHERE id = ?', [postId]);
  if (postRows.length === 0) {
    return next(new AppError('Post not found.', 404));
  }

  const [existingLike] = await pool.query(
    'SELECT id FROM likes WHERE post_id = ? AND user_id = ?',
    [postId, currentUserId]
  );
  if (existingLike.length > 0) {
    return next(new AppError('You have already liked this post.', 409));
  }

  await pool.query('INSERT INTO likes (post_id, user_id) VALUES (?, ?)', [postId, currentUserId]);

  const postOwnerId = postRows[0].user_id;
  if (postOwnerId !== currentUserId) {
    await pool.query(
      `INSERT INTO notifications (recipient_id, actor_id, type, post_id)
       VALUES (?, ?, 'like', ?)`,
      [postOwnerId, currentUserId, postId]
    );
  }

  const [[{ likes_count }]] = await pool.query(
    'SELECT COUNT(*) AS likes_count FROM likes WHERE post_id = ?',
    [postId]
  );

  res.status(201).json({
    success: true,
    message: 'Post liked.',
    likes_count,
    is_liked: true,
  });
});

/**
 * DELETE /api/posts/:id/like
 */
const unlikePost = asyncHandler(async (req, res, next) => {
  const postId = parsePositiveInt(req.params.id, 'post id');
  const currentUserId = req.user.id;

  const [postRows] = await pool.query('SELECT id FROM posts WHERE id = ?', [postId]);
  if (postRows.length === 0) {
    return next(new AppError('Post not found.', 404));
  }

  const [result] = await pool.query('DELETE FROM likes WHERE post_id = ? AND user_id = ?', [
    postId,
    currentUserId,
  ]);
  if (result.affectedRows === 0) {
    return next(new AppError('You have not liked this post.', 404));
  }

  const [[{ likes_count }]] = await pool.query(
    'SELECT COUNT(*) AS likes_count FROM likes WHERE post_id = ?',
    [postId]
  );

  res.status(200).json({
    success: true,
    message: 'Post unliked.',
    likes_count,
    is_liked: false,
  });
});

/**
 * GET /api/posts/:id/comments
 */
const getComments = asyncHandler(async (req, res, next) => {
  const postId = parsePositiveInt(req.params.id, 'post id');
  const currentUserId = req.user.id;

  const [postRows] = await pool.query('SELECT id FROM posts WHERE id = ?', [postId]);
  if (postRows.length === 0) {
    return next(new AppError('Post not found.', 404));
  }

  const [rows] = await pool.query(
    `SELECT
       c.id,
       c.post_id,
       c.user_id,
       c.content,
       c.created_at,
       u.username,
       u.full_name,
       u.profile_picture
     FROM comments c
     INNER JOIN users u ON u.id = c.user_id
     WHERE c.post_id = ?
     ORDER BY c.created_at ASC, c.id ASC`,
    [postId]
  );

  res.status(200).json({
    success: true,
    comments: rows.map((c) => ({
      ...c,
      is_owner: c.user_id === currentUserId,
    })),
  });
});

/**
 * POST /api/posts/:id/comments
 */
const addComment = asyncHandler(async (req, res, next) => {
  const postId = parsePositiveInt(req.params.id, 'post id');
  const currentUserId = req.user.id;
  const { content } = req.body;

  const [postRows] = await pool.query('SELECT id, user_id FROM posts WHERE id = ?', [postId]);
  if (postRows.length === 0) {
    return next(new AppError('Post not found.', 404));
  }

  const [result] = await pool.query(
    'INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)',
    [postId, currentUserId, content]
  );

  const postOwnerId = postRows[0].user_id;
  if (postOwnerId !== currentUserId) {
    await pool.query(
      `INSERT INTO notifications (recipient_id, actor_id, type, post_id, comment_id)
       VALUES (?, ?, 'comment', ?, ?)`,
      [postOwnerId, currentUserId, postId, result.insertId]
    );
  }

  const [rows] = await pool.query(
    `SELECT
       c.id,
       c.post_id,
       c.user_id,
       c.content,
       c.created_at,
       u.username,
       u.full_name,
       u.profile_picture
     FROM comments c
     INNER JOIN users u ON u.id = c.user_id
     WHERE c.id = ?`,
    [result.insertId]
  );

  const [[{ comments_count }]] = await pool.query(
    'SELECT COUNT(*) AS comments_count FROM comments WHERE post_id = ?',
    [postId]
  );

  res.status(201).json({
    success: true,
    message: 'Comment added.',
    comment: {
      ...rows[0],
      is_owner: true,
    },
    comments_count,
  });
});

/**
 * DELETE /api/comments/:id
 */
const deleteComment = asyncHandler(async (req, res, next) => {
  const commentId = parsePositiveInt(req.params.id, 'comment id');
  const currentUserId = req.user.id;

  const [rows] = await pool.query('SELECT id, post_id, user_id FROM comments WHERE id = ?', [
    commentId,
  ]);
  if (rows.length === 0) {
    return next(new AppError('Comment not found.', 404));
  }

  const comment = rows[0];
  if (comment.user_id !== currentUserId) {
    return next(new AppError('You are not authorized to delete this comment.', 403));
  }

  await pool.query('DELETE FROM comments WHERE id = ?', [commentId]);

  const [[{ comments_count }]] = await pool.query(
    'SELECT COUNT(*) AS comments_count FROM comments WHERE post_id = ?',
    [comment.post_id]
  );

  res.status(200).json({
    success: true,
    message: 'Comment deleted.',
    post_id: comment.post_id,
    comments_count,
  });
});

module.exports = {
  getFeed,
  getUserPosts,
  getPostById,
  createPost,
  updatePost,
  deletePost,
  likePost,
  unlikePost,
  getComments,
  addComment,
  deleteComment,
};
