const ApiResponse = require('../../common/ApiResponse');
const service = require('./insurance.service');

const partners = async (req,res) => ApiResponse.success(res,await service.listPartners(req.user,req.query),'Insurance partners loaded');
const createPartner = async (req,res) => ApiResponse.success(res,await service.createPartner(req.user,req.body),'Insurance partner created',201);
const updatePartner = async (req,res) => ApiResponse.success(res,await service.updatePartner(req.user,req.params.id,req.body),'Insurance partner updated');
const offers = async (req,res) => ApiResponse.success(res,await service.listOffers(req.user,{search:req.query.search,status:req.query.status}),'Insurance offers loaded');
const residentOffers = async (req,res) => ApiResponse.success(res,await service.listOffers(req.user,{resident:true,search:req.query.search}),'Available insurance offers loaded');
const createOffer = async (req,res) => ApiResponse.success(res,await service.createOffer(req.user,req.body),'Insurance offer created',201);
const offerStatus = async (req,res) => ApiResponse.success(res,await service.updateOfferStatus(req.user,req.params.id,req.body.status),'Insurance offer status updated');
const myReferrals = async (req,res) => ApiResponse.success(res,await service.listMyReferrals(req.user),'Your insurance requests loaded');
const requestContact = async (req,res) => ApiResponse.success(res,await service.submitContactRequest(req.user,req.params.offerId,req.body,req),'Callback request submitted',201);
const cancelMine = async (req,res) => ApiResponse.success(res,await service.cancelMyReferral(req.user,req.params.id),'Request cancelled');
const referrals = async (req,res) => ApiResponse.success(res,await service.listReferrals(req.user,req.query),'Insurance referrals loaded');
const history = async (req,res) => ApiResponse.success(res,await service.referralHistory(req.user,req.params.id),'Referral history loaded');
const updateReferral = async (req,res) => ApiResponse.success(res,await service.setReferralStatus(req.user,req.params.id,req.body.status,req.body.note,req.body.followUpAt),'Referral status updated');
module.exports = { partners,createPartner,updatePartner,offers,residentOffers,createOffer,offerStatus,myReferrals,requestContact,cancelMine,referrals,history,updateReferral };
