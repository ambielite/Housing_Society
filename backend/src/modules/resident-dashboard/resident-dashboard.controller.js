const ApiResponse = require('../../common/ApiResponse');
const asyncHandler = require('../../common/asyncHandler');
const service = require('./resident-dashboard.service');
const residentDashboardEvents = require('./residentDashboardEvents');
const bulkPurchasingService = require('../bulk-purchasing/bulk-purchasing.service');

const streamEvents = asyncHandler(async (req, res) => {
  res.status(200);
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();
  residentDashboardEvents.subscribe(req.user.id, res);

  const heartbeat = setInterval(() => {
    if (!res.destroyed && !res.writableEnded) res.write(': keep-alive\n\n');
  }, 25000);
  res.on('close', () => clearInterval(heartbeat));
});

const getDashboard = asyncHandler(async (req, res) => {
  const dashboard = await service.getDashboard(req.user);
  return ApiResponse.success(res, dashboard, 'Resident dashboard loaded');
});

const getResidentProfile = asyncHandler(async (req, res) => {
  const profile = await service.getResidentProfile(req.user);
  return ApiResponse.success(res, profile, 'Resident profile loaded');
});

const listSocietyStaff = asyncHandler(async (req, res) => {
  const staff = await service.listSocietyStaff(req.user);
  return ApiResponse.success(res, staff, 'Staff directory loaded');
});

const listNotifications = asyncHandler(async (req, res) => {
  const notifications = await service.listResidentNotifications(
    req.user,
    req.query.includeRead === 'true',
  );
  return ApiResponse.success(res, notifications, 'Resident notifications loaded');
});

const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const result = await service.markAllResidentNotificationsRead(req.user);
  return ApiResponse.success(res, result, 'All notifications marked as read');
});

const clearNotifications = asyncHandler(async (req, res) => {
  const result = await service.clearResidentNotifications(req.user);
  return ApiResponse.success(res, result, 'Notifications cleared');
});

const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await service.markResidentNotificationRead(
    req.user,
    req.params.id,
  );
  return ApiResponse.success(res, notification, 'Notification marked as read');
});

const registerCommunityEvent = asyncHandler(async (req, res) => {
  const rsvp = await service.registerResidentForCommunityEvent(
    req.user,
    req.params.eventId,
    req.body,
  );
  return ApiResponse.success(res, rsvp, 'Event registration successful', 201);
});

const submitBulkPurchaseResponse = asyncHandler(async (req, res) => {
  const response = await bulkPurchasingService.submitResponse(req.user, req.params.pollId, req.body);
  return ApiResponse.success(res, response, 'Your response has been saved');
});

const registerPushDevice = asyncHandler(async (req, res) => {
  const device = await service.registerPushDevice(req.user, req.body);
  return ApiResponse.success(res, device, 'Push device registered', 201);
});

const unregisterPushDevice = asyncHandler(async (req, res) => {
  const result = await service.unregisterPushDevice(req.user, req.body);
  return ApiResponse.success(res, result, 'Push device unregistered');
});

module.exports = { getDashboard, getResidentProfile, listSocietyStaff, listNotifications, markNotificationRead, markAllNotificationsRead, clearNotifications, streamEvents, registerCommunityEvent, submitBulkPurchaseResponse, registerPushDevice, unregisterPushDevice };
