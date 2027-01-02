const jwt = require('jsonwebtoken');
const env = require('../config/env');
const ApiError = require('./ApiError');
const asyncHandler = require('./asyncHandler');
const usersRepository = require('../modules/users/users.repository');
const rbacRepository = require('../modules/rbac/rbac.repository');
const vendorsRepository = require('../modules/vendors/vendors.repository');
const db = require('../config/db');

/**
 * Verifies the JWT access token, loads the user from PostgreSQL (never
 * trusts a client-supplied identity), resolves the active society context,
 * and attaches req.user = { id, email, societyId, roles[], permissions[] }.
 *
 * An optional `x-society-id` selects the active society, but is accepted only
 * when the authenticated user has a current direct or hierarchical grant.
 */
const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw new ApiError(401, 'Authentication token missing');
  }
  const token = header.split(' ')[1];

  let payload;
  try {
    payload = jwt.verify(token, env.jwt.accessSecret);
  } catch (err) {
    throw new ApiError(401, 'Invalid or expired access token');
  }

  const user = await usersRepository.findById(payload.sub);
  if (!user) {
    throw new ApiError(401, 'User account no longer exists');
  }
  if (user.status !== 'ACTIVE') {
    throw new ApiError(403, 'User account is not active');
  }

  let guardEmployeeCode = null;
  if (payload.guardEmployeeCode) {
    const guardResult = await db.query(
      `SELECT s.employee_code
         FROM security_guards sg
         JOIN staff s ON s.id = sg.staff_id
        WHERE sg.user_id = $1
          AND s.society_id = $2
          AND upper(s.employee_code) = upper($3)
          AND s.staff_type = 'SECURITY_GUARD'
          AND s.status = 'ACTIVE'
          AND sg.status = 'ACTIVE'
        LIMIT 1`,
      [user.id, user.society_id, payload.guardEmployeeCode]
    );
    if (!guardResult.rowCount) {
      throw new ApiError(403, 'This security staff profile is no longer active');
    }
    guardEmployeeCode = guardResult.rows[0].employee_code;
  }

  const headerSocietyId = req.headers['x-society-id'] || null;
  const explicitSocietyIds = [req.params?.societyId, req.query?.societyId, req.body?.societyId].filter(Boolean);
  const isSuperAdminAccount = (await rbacRepository.getUserRoles(user.id, null))
    .some((role) => role.code === 'SUPER_ADMIN');
  let societyId = headerSocietyId || explicitSocietyIds[0] || (isSuperAdminAccount ? null : user.society_id) || null;
  if (!societyId) {
    // Super Admins with no active selection stay in global context. Picking
    // the first society here silently hid unassigned accounts (such as newly
    // created Society Admins) from the global User Management directory.
    if (!isSuperAdminAccount) {
      const accessible = await usersRepository.listAccessibleSocieties(user.id, false);
      societyId = accessible[0]?.id || null;
    }
  }
  if (explicitSocietyIds.some((id) => id !== societyId)) {
    throw new ApiError(403, 'Request society must match the selected society');
  }
  if (societyId && (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(societyId) ||
    !await usersRepository.hasSocietyAccess(user.id, societyId)
  )) {
    throw new ApiError(403, 'You do not have access to the selected society');
  }

  // Expose a consistent active-society filter to both API generations. Older
  // controllers read req.query/body directly instead of req.user.societyId.
  if (societyId) {
    Object.defineProperty(req, 'query', {
      configurable: true,
      writable: true,
      value: { ...req.query, societyId: req.query?.societyId || societyId },
    });
    const isCreatingSociety = req.method === 'POST' && req.originalUrl?.split('?')[0].replace(/\/$/, '') === '/api/societies';
    const isCreatingUser = req.method === 'POST' && req.originalUrl?.split('?')[0].replace(/\/$/, '') === '/api/users';
    // A Super Admin can create accounts that must remain unassigned until
    // their own society is created. Do not silently copy the currently
    // selected society into a new user's request body.
    if (!isCreatingSociety && !isCreatingUser && req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
      req.body.societyId ||= societyId;
    }
  }

  const [roles, permissions] = await Promise.all([
    rbacRepository.getUserRoles(user.id, societyId),
    rbacRepository.getUserPermissions(user.id, societyId),
  ]);

  const roleCodes = roles.map((r) => r.code);

  const requestPath = req.originalUrl?.split('?')[0].replace(/\/$/, '');
  const isSuperAdmin = roleCodes.includes('SUPER_ADMIN');
  const isLoadingSocietyChoices = req.method === 'GET' && /(?:^|\/)users\/me\/societies$|(?:^|\/)societies$/.test(requestPath || '');
  const isCreatingSocietyWithoutSelection = req.method === 'POST' && /(?:^|\/)societies$/.test(requestPath || '');
  const isGlobalSocietyAdminDirectoryRequest =
    (req.method === 'GET' || req.method === 'POST') && /(?:^|\/)users$/.test(requestPath || '');
  const isWebsiteAdminRequest = /(?:^|\/)website-content\/admin(?:\/|$)/.test(requestPath || '');
  // Organization and cluster endpoints are mounted separately from
  // /multi-society, but they are global hierarchy records. Super Admins can
  // list and manage them without choosing a society first.
  const isMultiSocietyModuleRequest = /(?:^|\/)(?:multi-society|organizations|clusters)(?:\/|$)/.test(requestPath || '');
  if (isSuperAdmin && !societyId && !isLoadingSocietyChoices && !isCreatingSocietyWithoutSelection && !isGlobalSocietyAdminDirectoryRequest && !isWebsiteAdminRequest && !isMultiSocietyModuleRequest) {
    throw new ApiError(403, 'Choose a society before accessing its information.');
  }

  // If this user is (or includes) the VENDOR role, resolve which vendor
  // record they own so service-layer code can scope queries to
  // "only my own vendor data" instead of the whole society's.
  let vendorIds = [];
  if (roleCodes.includes('VENDOR')) {
    // Mapping table supports several users for one vendor; legacy user_id
    // remains included for backwards compatibility during migration.
    vendorIds = await vendorsRepository.listVendorIdsByUserId(user.id);
    if (!vendorIds.length) {
      const ownVendor = await vendorsRepository.findByUserId(user.id);
      vendorIds = ownVendor ? [ownVendor.id] : [];
    }
  }
  const vendorId = vendorIds[0] || null;

  req.user = {
    id: user.id,
    email: user.email,
    phone: user.phone,
    firstName: user.first_name,
    lastName: user.last_name,
    status: user.status,
    societyId,
    // Guard access tokens carry the employee code verified at sign-in. The
    // user ID alone is not enough because several guards can share a login.
    guardEmployeeCode,
    vendorId,
    vendorIds,
    roles: roleCodes,
    permissions: permissions.map((p) => p.code),
  };

  const isCreatingFirstSociety = req.method === 'POST' && /\/societies$/.test(requestPath || '');
  if (!societyId && !roleCodes.includes('SUPER_ADMIN') && !isCreatingFirstSociety) {
    throw new ApiError(403, 'Create your society first. No society data is available to this account yet.');
  }

  next();
});

/**
 * @param {...string} requiredPermissions permission codes, all required
 */
const authorize = (...requiredPermissions) => (req, res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }
  if (req.user.roles.includes('SUPER_ADMIN')) {
    return next();
  }
  const hasAll = requiredPermissions.every((perm) => req.user.permissions.includes(perm));
  if (!hasAll) {
    return next(new ApiError(403, 'You do not have permission to perform this action'));
  }
  next();
};

module.exports = { authenticate, authorize };
