const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { studentDocsUpload } = require('../middleware/upload');
const ctrl = require('../controllers/adminController');

const router = express.Router();

router.use(authenticate, authorize('admin', 'super_admin'));

router.get('/dashboard', ctrl.getAdminDashboard);

router.get('/students', ctrl.listStudents);
router.get('/students/:id', ctrl.getStudentDetail);
router.post('/students/:id/approve', ctrl.approveStudent);
router.post('/students/:id/reject', ctrl.rejectStudent);
router.put(
  '/students/:id',
  studentDocsUpload.fields([
    { name: 'aadhaar', maxCount: 1 },
    { name: 'passport_photo', maxCount: 1 },
    { name: 'college_id', maxCount: 1 },
  ]),
  ctrl.updateStudent
);
router.put('/students/:id/status', ctrl.toggleStudentStatus);
router.put('/students/:id/password', ctrl.resetStudentPassword);
router.delete('/students/:id', ctrl.softDeleteStudent);

router.get('/domains', ctrl.listDomains);
router.post('/domains', ctrl.createDomain);
router.put('/domains/:id', ctrl.updateDomain);
router.delete('/domains/:id', ctrl.softDeleteDomain);

router.get('/batches', ctrl.listBatches);
router.get('/batches/:id', ctrl.getBatchWorkspace);
router.post('/batches', ctrl.createBatch);
router.put('/batches/:id', ctrl.updateBatch);
router.delete('/batches/:id', ctrl.softDeleteBatch);
router.post('/batches/move-student', ctrl.moveStudentBatch);

router.get('/teachers', ctrl.listTeachers);
router.post('/teachers', ctrl.createTeacher);
router.put('/teachers/:id/permissions', ctrl.updateTeacherPermissions);
router.put('/teachers/:id/status', ctrl.toggleTeacherStatus);
router.delete('/teachers/:id', ctrl.softDeleteTeacher);

router.get('/announcements', ctrl.listAnnouncements);
router.post('/announcements', ctrl.createAnnouncement);
router.delete('/announcements/:id', ctrl.deleteAnnouncement);

module.exports = router;
