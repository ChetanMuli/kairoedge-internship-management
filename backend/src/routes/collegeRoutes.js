const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/collegeController');

const router = express.Router();

router.use(authenticate);

router.get('/', authorize('admin', 'super_admin', 'teacher'), ctrl.listColleges);
router.post('/', authorize('admin', 'super_admin'), ctrl.createCollege);
router.put('/:id', authorize('admin', 'super_admin'), ctrl.updateCollege);
router.delete('/:id', authorize('admin', 'super_admin'), ctrl.softDeleteCollege);

module.exports = router;
