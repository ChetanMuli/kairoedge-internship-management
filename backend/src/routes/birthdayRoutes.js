const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/birthdayController');

const router = express.Router();

router.use(authenticate, authorize('teacher', 'admin', 'super_admin'));

router.get('/', ctrl.listBirthdays);
router.put('/:studentId', ctrl.upsertStudentBirthday);
router.post('/:studentId/wish', ctrl.sendBirthdayWish);

module.exports = router;
