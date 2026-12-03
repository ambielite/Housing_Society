const express = require('express');
const { authenticate, authorize } = require('../../../common/authMiddleware');
const asyncHandler = require('../../../common/asyncHandler');
const controller = require('./property.controller');

const router = express.Router();
router.use(authenticate);
const residentOnly = (req,res,next) => (req.user.roles || []).some((role) => ['RESIDENT_APP','RESIDENT'].includes(role))
  ? next() : res.status(403).json({ success:false,message:'Resident access is required' });

router.get('/resident/owned-units',residentOnly,asyncHandler(controller.ownedUnits));
router.post('/resident/my-properties',residentOnly,asyncHandler(controller.createResidentProperty));
router.get('/resident/my-properties',residentOnly,asyncHandler(controller.myProperties));
router.get('/resident/properties',residentOnly,asyncHandler(controller.properties));
router.get('/resident/properties/:id',residentOnly,asyncHandler(controller.property));
router.post('/resident/properties/:id/inquiries',residentOnly,asyncHandler(controller.submitInquiry));
router.post('/resident/properties/:id/reports',residentOnly,asyncHandler(controller.reportProperty));
router.get('/resident/inquiries',residentOnly,asyncHandler(controller.myInquiries));
router.post('/resident/inquiries/:id/cancel',residentOnly,asyncHandler(controller.cancelInquiry));

router.get('/admin/inquiries',authorize('COMMUNITY_CLASSIFIED_READ'),asyncHandler(controller.leads));
router.get('/admin/reports',authorize('COMMUNITY_CLASSIFIED_READ'),asyncHandler(controller.reports));
router.patch('/admin/reports/:id',authorize('COMMUNITY_CLASSIFIED_UPDATE'),asyncHandler(controller.reviewReport));
router.get('/admin/listings/:id/history',authorize('COMMUNITY_CLASSIFIED_READ'),asyncHandler(controller.listingHistory));
router.get('/admin/inquiries/:id/history',authorize('COMMUNITY_CLASSIFIED_READ'),asyncHandler(controller.leadHistory));
router.patch('/admin/inquiries/:id',authorize('COMMUNITY_CLASSIFIED_UPDATE'),asyncHandler(controller.updateLead));

module.exports = router;
