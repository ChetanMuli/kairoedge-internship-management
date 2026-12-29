const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const letterCtrl = require('../controllers/letterController');
const reportCtrl = require('../controllers/reportController');

const router = express.Router();

// Public QR verification endpoint
router.get('/letters/verify', letterCtrl.verifyLetterPublic);

// Letter Register, Assignment & Generation
router.get('/letters/register', authenticate, authorize('teacher', 'admin', 'super_admin'), letterCtrl.listLettersRegister);
router.get(
  '/letters/eligibility/:studentId',
  authenticate,
  authorize('teacher', 'admin', 'super_admin'),
  letterCtrl.checkCompletionEligibility
);
router.post('/letters/assign', authenticate, authorize('teacher', 'admin', 'super_admin'), letterCtrl.assignLettersBulk);
router.put(
  '/letters/:id/assignment',
  authenticate,
  authorize('teacher', 'admin', 'super_admin'),
  letterCtrl.toggleLetterAssignment
);
router.post('/letters/bulk-zip', authenticate, authorize('teacher', 'admin', 'super_admin'), letterCtrl.downloadBulkZip);
router.delete('/letters/:id', authenticate, authorize('teacher', 'admin', 'super_admin'), letterCtrl.softDeleteLetter);
router.get(
  '/letters/:studentId/:type',
  authenticate,
  authorize('student', 'teacher', 'admin', 'super_admin'),
  letterCtrl.downloadSingleLetter
);

// Reports & Exports
router.get(
  '/reports/:reportType',
  authenticate,
  authorize('teacher', 'admin', 'super_admin'),
  reportCtrl.exportReport
);

module.exports = router;
