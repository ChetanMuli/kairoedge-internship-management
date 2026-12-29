const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { submissionUpload } = require('../middleware/upload');
const ctrl = require('../controllers/studentController');

const router = express.Router();

router.use(authenticate, authorize('student'));

router.get('/dashboard', ctrl.getStudentDashboard);
router.get('/tasks', ctrl.getStudentTasks);
router.post(
  '/tasks/:taskId/submit',
  submissionUpload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'screenshots', maxCount: 6 },
  ]),
  ctrl.submitTask
);
router.get('/attendance', ctrl.getStudentAttendance);
router.get('/attendance/live', ctrl.getLiveOpenAttendance);
router.post('/attendance/:sessionId/mark', ctrl.markStudentAttendance);
router.post('/attendance/:sessionId/reason', ctrl.submitAbsenceReason);
router.get('/letters', ctrl.getStudentLetters);
router.get('/demos', ctrl.getStudentDemos);

module.exports = router;
