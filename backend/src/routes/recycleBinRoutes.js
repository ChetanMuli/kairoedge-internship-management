const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/recycleBinController');

const router = express.Router();

router.use(authenticate, authorize('teacher', 'admin', 'super_admin'));

router.get('/', ctrl.listRecycleBin);
router.post('/restore', ctrl.restoreItem);
router.post('/permanent', ctrl.permanentDeleteItem);
router.delete('/empty', ctrl.emptyRecycleBin);

module.exports = router;
