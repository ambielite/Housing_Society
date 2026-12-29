const express = require('express');
const { authenticate } = require('../../common/authMiddleware');
const controller = require('./resident-dashboard.controller');

const router = express.Router();

router.get('/events', authenticate, controller.streamEvents);
router.get('/profile', authenticate, controller.getResidentProfile);
router.get('/staff-directory', authenticate, controller.listSocietyStaff);
router.get('/notifications', authenticate, controller.listNotifications);
router.patch('/notifications/read-all', authenticate, controller.markAllNotificationsRead);
router.delete('/notifications', authenticate, controller.clearNotifications);
router.patch('/notifications/:id/read', authenticate, controller.markNotificationRead);
router.post('/push-devices', authenticate, controller.registerPushDevice);
router.delete('/push-devices', authenticate, controller.unregisterPushDevice);
router.post('/community-events/:eventId/register', authenticate, controller.registerCommunityEvent);
router.post('/bulk-purchases/:pollId/respond', authenticate, controller.submitBulkPurchaseResponse);
router.get('/', authenticate, controller.getDashboard);

module.exports = router;
