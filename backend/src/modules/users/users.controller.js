const service = require('./users.service');
const ApiResponse = require('../../common/ApiResponse');
const asyncHandler = require('../../common/asyncHandler');
const ApiError = require('../../common/ApiError');

const listUsers = asyncHandler(async (req, res) => {
  const result = await service.listUsers({
    ...req.query,
    globalAdminDirectory: req.user.roles.includes('SUPER_ADMIN') && !req.user.societyId,
  });
  return ApiResponse.success(res, result, 'Users fetched successfully');
});

const getUser = asyncHandler(async (req, res) => {
  const user = await service.getUserById(req.params.userId);
  return ApiResponse.success(res, user);
});

const createUser = asyncHandler(async (req, res) => {
  // Super Admin-created accounts remain unassigned unless a society was
  // explicitly selected. Other admins inherit their active society.
  const user = await service.createUser({
    ...req.body,
    profilePicture: req.file || null,
    assignSocietyAdminRole: req.user.roles.includes('SUPER_ADMIN') && !req.user.societyId,
    assignedBy: req.user.id,
    societyId: Object.prototype.hasOwnProperty.call(req.body, 'societyId')
      ? req.body.societyId
      : req.user.roles.includes('SUPER_ADMIN')
        ? null
        : req.user.societyId || null,
  });
  return ApiResponse.success(res, user, 'User created successfully', 201);
});

const updateProfile = asyncHandler(async (req, res) => {
  const user = await service.updateProfile(req.params.userId, {
    ...req.body,
    profilePicture: req.file || null,
  }, req.user);
  return ApiResponse.success(res, user, 'User updated successfully');
});

const updateMyProfile = asyncHandler(async (req, res) => {
  if (!req.user.roles.some((role) => ['RESIDENT_APP', 'RESIDENT'].includes(role))) {
    throw new ApiError(403, 'Only resident accounts can update their profile here');
  }
  // Never accept account or society identifiers from the client for a
  // self-service update. The authenticated user ID is the only target.
  const user = await service.updateProfile(req.user.id, {
    email: req.body.email,
    firstName: req.body.firstName,
    lastName: req.body.lastName,
    phone: req.body.phone,
    profilePicture: req.file || null,
  });
  return ApiResponse.success(res, user, 'Profile updated successfully');
});

const updateStatus = asyncHandler(async (req, res) => {
  const user = await service.updateStatus(req.params.userId, req.body.status, req.user);
  return ApiResponse.success(res, user, 'User status updated successfully');
});

const deleteUser = asyncHandler(async (req, res) => {
  const user = await service.deleteUser(req.params.userId);
  return ApiResponse.success(res, user, 'User deleted successfully');
});

const forceLogout = asyncHandler(async (req, res) => {
  await service.forceLogout(req.params.userId);
  return ApiResponse.success(res, null, 'All active sessions for this user have been revoked');
});

const getLoginHistory = asyncHandler(async (req, res) => {
  const history = await service.getLoginHistory(req.params.userId);
  return ApiResponse.success(res, history);
});

const getGuardLoginHistory = asyncHandler(async (req, res) => {
  const history = await service.getGuardLoginHistory(req.params.staffId);
  return ApiResponse.success(res, history);
});

const listMySocieties = asyncHandler(async (req, res) => {
  const societies = await service.listAccessibleSocieties(
    req.user.id,
    req.user.roles.includes('SUPER_ADMIN')
  );
  return ApiResponse.success(res, societies, 'Accessible societies fetched successfully');
});

module.exports = {
  listUsers,
  getUser,
  createUser,
  updateProfile,
  updateMyProfile,
  updateStatus,
  deleteUser,
  forceLogout,
  getLoginHistory,
  getGuardLoginHistory,
  listMySocieties,
};
