const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { taskUpload } = require('../middleware/upload');
const ctrl = require('../controllers/operationsController');

const router = express.Router();

router.use(authenticate, authorize('teacher', 'admin', 'super_admin'));

router.get('/context', ctrl.listOpsContext);

// Tasks & Verification
router.get('/tasks', ctrl.listTasks);
router.post('/tasks', taskUpload.single('attachment'), ctrl.createTask);
router.put('/tasks/:taskId/assign', ctrl.assignTask);
router.delete('/tasks/:taskId', ctrl.deleteTask);
router.get('/tasks/:taskId/submissions', ctrl.getTaskSubmissions);
router.get('/submissions', ctrl.listPendingVerifications);
router.get('/submissions/:submissionId/zip-contents', ctrl.inspectZipSubmission);
router.put('/submissions/:submissionId/review', ctrl.reviewSubmission);

// Live 10-Min Attendance & Toggle
router.get('/attendance/sessions', ctrl.listAttendanceSessions);
router.get('/attendance/batch-live/:batchId', ctrl.getBatchLiveState);
router.post('/attendance/sessions', ctrl.startLiveAttendance);
router.put('/attendance/sessions/:sessionId/toggle', ctrl.toggleAttendanceSession);
router.get('/attendance/sessions/:sessionId/roster', ctrl.getSessionRoster);
router.put('/attendance/sessions/:sessionId/override', ctrl.overrideAttendance);

module.exports = router;
