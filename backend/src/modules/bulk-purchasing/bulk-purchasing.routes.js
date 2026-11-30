const express = require('express');
const { authenticate, authorize } = require('../../common/authMiddleware');
const controller = require('./bulk-purchasing.controller');

const router = express.Router();
const residentOnly = (req, res, next) => {
  if (!req.user.roles.some((role) => ['RESIDENT_APP', 'RESIDENT'].includes(role))) {
    return res.status(403).json({ success: false, message: 'Resident access is required' });
  }
  return next();
};

router.use(authenticate);
router.get('/resident', residentOnly, controller.listResident);
router.post('/resident/:pollId/respond', residentOnly, controller.submitResponse);
router.get('/admin', authorize('PURCHASE_REQUEST_READ'), controller.listAdmin);
router.post('/admin', authorize('PURCHASE_REQUEST_CREATE'), controller.create);
router.get('/admin/:pollId', authorize('PURCHASE_REQUEST_READ'), controller.getAdmin);
router.patch('/admin/:pollId/status', authorize('PURCHASE_REQUEST_UPDATE'), controller.updateStatus);

module.exports = router;
