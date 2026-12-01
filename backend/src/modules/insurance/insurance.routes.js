const express = require('express');
const { authenticate, authorize } = require('../../common/authMiddleware');
const asyncHandler = require('../../common/asyncHandler');
const controller = require('./insurance.controller');

const router = express.Router();
router.use(authenticate);
const residentOnly = (req,res,next) => req.user.roles.some((role) => ['RESIDENT_APP','RESIDENT'].includes(role))
  ? next() : res.status(403).json({ success:false,message:'Resident access is required' });

router.get('/resident/offers',residentOnly,asyncHandler(controller.residentOffers));
router.get('/resident/referrals',residentOnly,asyncHandler(controller.myReferrals));
router.post('/resident/offers/:offerId/contact-requests',residentOnly,asyncHandler(controller.requestContact));
router.post('/resident/referrals/:id/cancel',residentOnly,asyncHandler(controller.cancelMine));

router.get('/admin/partners',authorize('INSURANCE_READ'),asyncHandler(controller.partners));
router.post('/admin/partners',authorize('INSURANCE_CREATE'),asyncHandler(controller.createPartner));
router.patch('/admin/partners/:id',authorize('INSURANCE_UPDATE'),asyncHandler(controller.updatePartner));
router.get('/admin/offers',authorize('INSURANCE_READ'),asyncHandler(controller.offers));
router.post('/admin/offers',authorize('INSURANCE_CREATE'),asyncHandler(controller.createOffer));
router.patch('/admin/offers/:id/status',authorize('INSURANCE_UPDATE'),asyncHandler(controller.offerStatus));
router.get('/admin/referrals',authorize('INSURANCE_READ'),asyncHandler(controller.referrals));
router.get('/admin/referrals/:id/history',authorize('INSURANCE_READ'),asyncHandler(controller.history));
router.patch('/admin/referrals/:id/status',authorize('INSURANCE_UPDATE'),asyncHandler(controller.updateReferral));
module.exports = router;
