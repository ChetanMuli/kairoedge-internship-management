const express = require('express');
const { authenticate } = require('../middleware/auth');
const { studentDocsUpload } = require('../middleware/upload');
const ctrl = require('../controllers/authController');

const router = express.Router();

router.get('/public-meta', ctrl.getPublicMeta);
router.post(
  '/register',
  studentDocsUpload.fields([
    { name: 'aadhaar', maxCount: 1 },
    { name: 'passport_photo', maxCount: 1 },
    { name: 'college_id', maxCount: 1 },
  ]),
  ctrl.registerStudent
);
router.post('/login', ctrl.login);
router.get('/me', authenticate, ctrl.getMe);
router.put(
  '/profile',
  authenticate,
  studentDocsUpload.fields([
    { name: 'avatar', maxCount: 1 },
    { name: 'aadhaar', maxCount: 1 },
    { name: 'passport_photo', maxCount: 1 },
    { name: 'college_id', maxCount: 1 },
  ]),
  ctrl.updateMyProfile
);
router.put('/password', authenticate, ctrl.updatePassword);
router.get('/notifications', authenticate, ctrl.getNotifications);
router.put('/notifications/read', authenticate, ctrl.markNotificationsRead);

module.exports = router;
