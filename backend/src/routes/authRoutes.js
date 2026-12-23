const express = require('express');
const rateLimit = require('express-rate-limit');
const { authenticate } = require('../middleware/auth');
const { studentDocsUpload } = require('../middleware/upload');
const ctrl = require('../controllers/authController');

const router = express.Router();

// Dedicated burst-safe limiters (public-meta & me stay unrestricted; campus NAT bursts supported)
const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
});

router.get('/public-meta', ctrl.getPublicMeta);
router.post(
  '/register',
  registerLimiter,
  studentDocsUpload.fields([
    { name: 'aadhaar', maxCount: 1 },
    { name: 'passport_photo', maxCount: 1 },
    { name: 'college_id', maxCount: 1 },
  ]),
  ctrl.registerStudent
);
router.post('/login', loginLimiter, ctrl.login);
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
router.delete('/notifications', authenticate, ctrl.clearNotifications);
router.delete('/notifications/:id', authenticate, ctrl.clearNotifications);
router.get('/search', authenticate, ctrl.globalSearch);

module.exports = router;
