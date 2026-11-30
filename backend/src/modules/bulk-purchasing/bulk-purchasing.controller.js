const asyncHandler = require('../../common/asyncHandler');
const ApiResponse = require('../../common/ApiResponse');
const service = require('./bulk-purchasing.service');

const listAdmin = asyncHandler(async (req, res) =>
  ApiResponse.success(res, await service.listForAdmin(req.user), 'Bulk purchase polls loaded'));
const getAdmin = asyncHandler(async (req, res) =>
  ApiResponse.success(res, await service.getForAdmin(req.user, req.params.pollId), 'Bulk purchase poll loaded'));
const create = asyncHandler(async (req, res) =>
  ApiResponse.success(res, await service.create(req.user, req.body), 'Bulk purchase poll published', 201));
const updateStatus = asyncHandler(async (req, res) =>
  ApiResponse.success(res, await service.updateStatus(req.user, req.params.pollId, req.body.status), 'Bulk purchase poll updated'));
const listResident = asyncHandler(async (req, res) =>
  ApiResponse.success(res, await service.listForResident(req.user), 'Bulk purchase polls loaded'));
const submitResponse = asyncHandler(async (req, res) =>
  ApiResponse.success(res, await service.submitResponse(req.user, req.params.pollId, req.body), 'Your response has been saved'));

module.exports = { listAdmin, getAdmin, create, updateStatus, listResident, submitResponse };
