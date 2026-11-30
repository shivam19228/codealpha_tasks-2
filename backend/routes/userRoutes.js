const express = require('express');
const userController = require('../controllers/userController');
const { authenticate } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');
const { validateProfileUpdate } = require('../middleware/validateMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/search', userController.searchUsers);
router.get('/suggestions', userController.getSuggestions);
router.put(
  '/profile',
  upload.single('profile_picture'),
  validateProfileUpdate,
  userController.updateProfile
);
router.get('/:id', userController.getUserProfile);
router.post('/:id/follow', userController.followUser);
router.delete('/:id/follow', userController.unfollowUser);
router.get('/:id/followers', userController.getFollowers);
router.get('/:id/following', userController.getFollowing);

module.exports = router;
