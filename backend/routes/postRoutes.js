const express = require('express');
const postController = require('../controllers/postController');
const { authenticate } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');
const { validateComment } = require('../middleware/validateMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/feed', postController.getFeed);
router.get('/user/:userId', postController.getUserPosts);
router.get('/:id', postController.getPostById);
router.post('/', upload.single('image'), postController.createPost);
router.put('/:id', upload.single('image'), postController.updatePost);
router.delete('/:id', postController.deletePost);

router.post('/:id/like', postController.likePost);
router.delete('/:id/like', postController.unlikePost);

router.get('/:id/comments', postController.getComments);
router.post('/:id/comments', validateComment, postController.addComment);

module.exports = router;
