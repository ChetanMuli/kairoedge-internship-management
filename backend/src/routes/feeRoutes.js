const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/feeController');

const router = express.Router();

router.use(authenticate);

// Student self-view
router.get('/my', authorize('student'), ctrl.getMyFees);

// Admin, Super Admin & Permitted Teacher workspace
router.get('/summary', authorize('admin', 'super_admin', 'teacher'), ctrl.getFeeSummary);
router.put('/batches/:batchId/default-fee', authorize('admin', 'super_admin', 'teacher'), ctrl.setBatchDefaultFee);
router.put('/students/:studentId/fee', authorize('admin', 'super_admin', 'teacher'), ctrl.setStudentCustomFee);
router.post('/bulk-set-fee', authorize('admin', 'super_admin', 'teacher'), ctrl.bulkSetFees);
router.post('/students/:studentId/payments', authorize('admin', 'super_admin', 'teacher'), ctrl.recordPayment);
router.post('/bulk-record-payment', authorize('admin', 'super_admin', 'teacher'), ctrl.bulkRecordPayments);
router.post('/clear-payments', authorize('admin', 'super_admin', 'teacher'), ctrl.clearPayments);
router.delete('/payments/:paymentId', authorize('admin', 'super_admin', 'teacher'), ctrl.deletePayment);

// Receipt & Statement PDFs (Staff + Owning Student)
router.get('/payments/:paymentId/receipt', ctrl.downloadPaymentReceipt);
router.get('/students/:studentId/statement', ctrl.downloadStudentStatement);

module.exports = router;
