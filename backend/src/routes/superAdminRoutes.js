const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { companyUpload, backupUpload } = require('../middleware/upload');
const ctrl = require('../controllers/superAdminController');

const router = express.Router();

router.use(authenticate, authorize('super_admin'));

router.get('/settings', ctrl.getCompanySettings);
router.put(
  '/settings',
  companyUpload.fields([
    { name: 'logo', maxCount: 1 },
    { name: 'letterhead', maxCount: 1 },
    { name: 'signature', maxCount: 1 },
    { name: 'signature2', maxCount: 1 },
    { name: 'stamp', maxCount: 1 },
  ]),
  ctrl.updateCompanySettings
);

router.put('/templates/:type', ctrl.updateLetterTemplate);

router.get('/staff', ctrl.listStaffUsers);
router.post('/staff', ctrl.createStaffUser);
router.put('/staff/:id', ctrl.updateStaffUser);

router.get('/audit-logs', ctrl.getAuditLogs);

router.get('/backups', ctrl.listBackups);
router.post('/backups/create', ctrl.createBackup);
router.get('/backups/:id/download', ctrl.downloadBackup);
router.post('/backups/restore', backupUpload.single('backup'), ctrl.restoreBackup);

module.exports = router;
