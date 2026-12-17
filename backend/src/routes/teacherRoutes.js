const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { taskUpload, studentDocsUpload } = require('../middleware/upload');
const ctrl = require('../controllers/teacherController');

const router = express.Router();

router.use(authenticate, authorize('teacher'));

router.get('/dashboard', ctrl.getTeacherDashboard);
router.get('/batches', ctrl.getTeacherBatchesAndStudents);
router.get('/batches/:id', ctrl.getTeacherBatchWorkspace);
router.post('/batches', ctrl.createTeacherBatch);
router.put('/batches/:id', ctrl.updateTeacherBatch);
router.delete('/batches/:id', ctrl.softDeleteTeacherBatch);
router.get('/students/:id', ctrl.getTeacherStudentDetail);
router.put(
  '/students/:id',
  studentDocsUpload.fields([
    { name: 'aadhaar', maxCount: 1 },
    { name: 'passport_photo', maxCount: 1 },
    { name: 'college_id', maxCount: 1 },
  ]),
  ctrl.updateTeacherStudent
);
router.get('/tasks', ctrl.getTeacherTasks);
router.post('/tasks', taskUpload.single('attachment'), ctrl.createTask);
router.delete('/tasks/:taskId', ctrl.deleteTask);
router.get('/tasks/:taskId/submissions', ctrl.getTaskSubmissions);
router.put('/submissions/:submissionId/review', ctrl.reviewSubmission);
router.get('/attendance/sessions', ctrl.getAttendanceSessions);
router.post('/attendance/sessions', ctrl.createAttendanceSession);
router.get('/attendance/sessions/:sessionId/roster', ctrl.getSessionRoster);
router.put('/attendance/sessions/:sessionId/override', ctrl.overrideAttendance);
router.get('/demos', ctrl.getTeacherDemos);
router.post('/demos', ctrl.createDemo);
router.put('/demos/:demoId/evaluate', ctrl.evaluateDemo);

module.exports = router;
