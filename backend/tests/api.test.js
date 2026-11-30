const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const { app } = require('../server');
const { pool } = require('../config/db');
const { initDatabase } = require('../config/initDb');
const { removeUploadedFile } = require('../middleware/uploadMiddleware');

// Minimal valid 1x1 PNG buffer for image upload tests
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function requestJson(baseUrl, route, options = {}) {
  const res = await fetch(`${baseUrl}${route}`, options);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function runTests() {
  await initDatabase();

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  const suffix = Date.now();
  const userA = {
    username: `alice_${suffix}`,
    email: `alice_${suffix}@linkup.test`,
    full_name: 'Alice Tester',
    password: 'password123',
    location: 'Austin, TX',
  };
  const userB = {
    username: `bob_${suffix}`,
    email: `bob_${suffix}@linkup.test`,
    full_name: 'Bob Builder',
    password: 'password456',
    location: 'Seattle, WA',
  };

  const createdUserIds = [];
  const uploadedFilesToClean = [];

  try {
    console.log('1. Testing health check & unauthorized access...');
    const health = await requestJson(baseUrl, '/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.database, 'connected');

    const unauthFeed = await requestJson(baseUrl, '/posts/feed');
    assert.equal(unauthFeed.status, 401);

    const badToken = await requestJson(baseUrl, '/auth/me', {
      headers: { Authorization: 'Bearer invalid.token.here' },
    });
    assert.equal(badToken.status, 401);

    console.log('2. Testing registration, duplicate email, and login...');
    const regA = await requestJson(baseUrl, '/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userA),
    });
    assert.equal(regA.status, 201);
    assert.ok(regA.data.token);
    createdUserIds.push(regA.data.user.id);

    const dupEmail = await requestJson(baseUrl, '/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...userA, username: `alice_dup_${suffix}` }),
    });
    assert.equal(dupEmail.status, 409);

    const regB = await requestJson(baseUrl, '/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userB),
    });
    assert.equal(regB.status, 201);
    createdUserIds.push(regB.data.user.id);

    const invalidLogin = await requestJson(baseUrl, '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: userA.email, password: 'wrongpassword' }),
    });
    assert.equal(invalidLogin.status, 401);

    const validLogin = await requestJson(baseUrl, '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: userA.email, password: userA.password }),
    });
    assert.equal(validLogin.status, 200);
    const tokenA = validLogin.data.token;
    const tokenB = regB.data.token;

    console.log('3. Testing profile update with image upload...');
    const profileForm = new FormData();
    profileForm.append('bio', 'Senior full-stack creator');
    profileForm.append('location', 'New York, NY');
    profileForm.append(
      'profile_picture',
      new Blob([Buffer.from(TINY_PNG_BASE64, 'base64')], { type: 'image/png' }),
      'avatar.png'
    );
    const updatedProfile = await requestJson(baseUrl, '/users/profile', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: profileForm,
    });
    assert.equal(updatedProfile.status, 200);
    assert.equal(updatedProfile.data.user.bio, 'Senior full-stack creator');
    assert.ok(updatedProfile.data.user.profile_picture.startsWith('/uploads/'));
    uploadedFilesToClean.push(updatedProfile.data.user.profile_picture);

    console.log('4. Testing post creation with image upload, edit, and ownership...');
    const postForm = new FormData();
    postForm.append('content', 'Hello LinkUp! #firstpost');
    postForm.append(
      'image',
      new Blob([Buffer.from(TINY_PNG_BASE64, 'base64')], { type: 'image/png' }),
      'photo.png'
    );
    const createdPost = await requestJson(baseUrl, '/posts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: postForm,
    });
    assert.equal(createdPost.status, 201);
    const postId = createdPost.data.post.id;
    assert.ok(createdPost.data.post.image_url.startsWith('/uploads/'));

    // User B cannot edit or delete User A's post
    const forbiddenEdit = await requestJson(baseUrl, `/posts/${postId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${tokenB}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ content: 'Hacked!' }),
    });
    assert.equal(forbiddenEdit.status, 403);

    const ownEdit = await requestJson(baseUrl, `/posts/${postId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${tokenA}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ content: 'Updated caption on LinkUp!' }),
    });
    assert.equal(ownEdit.status, 200);
    assert.equal(ownEdit.data.post.content, 'Updated caption on LinkUp!');

    console.log('5. Testing like, duplicate like prevention, and unlike...');
    const likeRes = await requestJson(baseUrl, `/posts/${postId}/like`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(likeRes.status, 201);
    assert.equal(likeRes.data.likes_count, 1);

    const dupLikeRes = await requestJson(baseUrl, `/posts/${postId}/like`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(dupLikeRes.status, 409);

    const unlikeRes = await requestJson(baseUrl, `/posts/${postId}/like`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(unlikeRes.status, 200);
    assert.equal(unlikeRes.data.likes_count, 0);

    console.log('6. Testing comments & comment ownership...');
    const addComment = await requestJson(baseUrl, `/posts/${postId}/comments`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenB}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ content: 'Awesome photo!' }),
    });
    assert.equal(addComment.status, 201);
    const commentId = addComment.data.comment.id;

    // User A cannot delete User B's comment
    const forbiddenCommentDel = await requestJson(baseUrl, `/comments/${commentId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(forbiddenCommentDel.status, 403);

    console.log('7. Testing follow, self-follow prevention, duplicate follow, feed, and search...');
    const selfFollow = await requestJson(baseUrl, `/users/${regB.data.user.id}/follow`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(selfFollow.status, 400);

    const followRes = await requestJson(baseUrl, `/users/${regA.data.user.id}/follow`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(followRes.status, 201);
    assert.equal(followRes.data.followers_count, 1);

    const dupFollow = await requestJson(baseUrl, `/users/${regA.data.user.id}/follow`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(dupFollow.status, 409);

    const followingFeed = await requestJson(baseUrl, '/posts/feed?filter=following', {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(followingFeed.status, 200);
    assert.ok(followingFeed.data.posts.some((p) => p.id === postId));

    const searchRes = await requestJson(baseUrl, `/users/search?q=${encodeURIComponent(userA.username)}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.data.users.some((u) => u.id === regA.data.user.id && u.is_following === true));

    console.log('8. Testing notifications...');
    const notifRes = await requestJson(baseUrl, '/notifications', {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.data.unread_count >= 3); // like + comment + follow
    assert.ok(notifRes.data.notifications.some((n) => n.type === 'follow'));
    assert.ok(notifRes.data.notifications.some((n) => n.type === 'comment'));

    const markAll = await requestJson(baseUrl, '/notifications/read-all', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(markAll.status, 200);
    assert.equal(markAll.data.unread_count, 0);

    console.log('9. Testing comment deletion, unfollow, and post deletion...');
    const delComment = await requestJson(baseUrl, `/comments/${commentId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(delComment.status, 200);

    const unfollow = await requestJson(baseUrl, `/users/${regA.data.user.id}/follow`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(unfollow.status, 200);
    assert.equal(unfollow.data.followers_count, 0);

    const delPost = await requestJson(baseUrl, `/posts/${postId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(delPost.status, 200);

    console.log('ALL API TESTS PASSED!');
  } finally {
    // Clean up test users (cascades posts, comments, likes, followers, notifications)
    if (createdUserIds.length > 0) {
      await pool.query('DELETE FROM users WHERE id IN (?)', [createdUserIds]);
    }
    uploadedFilesToClean.forEach(removeUploadedFile);
    await pool.end();
    await new Promise((resolve) => server.close(resolve));
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
