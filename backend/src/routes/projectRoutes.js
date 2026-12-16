const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/projectController');

const router = express.Router();

router.use(authenticate);

router.get('/', ctrl.listProjects);
router.post('/', authorize('teacher', 'admin', 'super_admin'), ctrl.createProject);
router.put('/:id', authorize('teacher', 'admin', 'super_admin'), ctrl.updateProject);
router.delete('/:id', authorize('teacher', 'admin', 'super_admin'), ctrl.softDeleteProject);

module.exports = router;
