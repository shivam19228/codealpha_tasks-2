const express = require('express');
const postController = require('../controllers/postController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.delete('/:id', postController.deleteComment);

module.exports = router;
