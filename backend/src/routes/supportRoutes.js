const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/supportController');

const router = express.Router();

router.use(authenticate);

router.get('/support', ctrl.listSupportQueries);
router.post('/support', ctrl.createSupportQuery);
router.put('/support/:id/reply', authorize('admin', 'super_admin'), ctrl.replySupportQuery);
router.delete('/support/:id', ctrl.softDeleteSupportQuery);

router.get('/announcements', ctrl.listAnnouncementsForUser);

module.exports = router;
