const ApiResponse = require('../../common/ApiResponse');
const service = require('./residentHomeCare.service');

exports.packages = async (req, res) => ApiResponse.success(res, await service.packages(req.user), 'Available Home Care packages loaded');
exports.packageDetail = async (req, res) => ApiResponse.success(res, await service.packageDetail(req.user, req.params.id), 'Home Care package details loaded');
exports.units = async (req, res) => ApiResponse.success(res, await service.units(req.user), 'Authorized properties loaded');
exports.createPurchase = async (req, res) => ApiResponse.success(res, await service.createPurchase(req.user, req.body), 'Home Care invoice created. Pay it from Pay Dues to activate the package.', 201);
exports.purchases = async (req, res) => ApiResponse.success(res, await service.purchases(req.user), 'Your Home Care purchases loaded');
exports.serviceRequests = async (req, res) => ApiResponse.success(res, await service.serviceRequests(req.user), 'Your Home Care service requests loaded');
exports.createServiceRequest = async (req, res) => ApiResponse.success(res, await service.createServiceRequest(req.user, req.body), 'Home Care service request submitted', 201);
