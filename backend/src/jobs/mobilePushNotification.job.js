const { query } = require('../config/db');
const residentDashboardEvents = require('../modules/resident-dashboard/residentDashboardEvents');
const securityEvents = require('../modules/gates/securityEvents');
const fcmPush = require('../modules/notifications/notification/fcmPush.service');

let running = false;

const publishRealtimeEvents = async () => {
  const result = await query(
    `WITH picked AS (
       SELECT notification_id
         FROM notification_realtime_events
        WHERE published_at IS NULL AND available_at <= now()
          AND EXISTS (SELECT 1 FROM notifications notification
                       WHERE notification.id = notification_realtime_events.notification_id
                         AND notification.status <> 'CANCELLED'
                         AND (notification.scheduled_at IS NULL OR notification.scheduled_at <= now()))
        ORDER BY created_at
        LIMIT 100
        FOR UPDATE SKIP LOCKED
     )
     UPDATE notification_realtime_events realtime
        SET published_at = now()
       FROM picked
      WHERE realtime.notification_id = picked.notification_id
      RETURNING realtime.user_id`,
  );
  for (const row of result.rows) {
    residentDashboardEvents.publishToUser(row.user_id, 'resident-updated');
    securityEvents.publishNotificationUpdated(row.user_id);
  }
};

const claimPushDeliveries = async () => {
  const result = await query(
    `WITH picked AS (
       SELECT id
         FROM notification_push_deliveries
        WHERE status = 'PENDING' AND next_attempt_at <= now()
          AND EXISTS (SELECT 1 FROM notifications notification
                       WHERE notification.id = notification_push_deliveries.notification_id
                         AND notification.status <> 'CANCELLED'
                         AND (notification.scheduled_at IS NULL OR notification.scheduled_at <= now()))
        ORDER BY created_at
        LIMIT 100
        FOR UPDATE SKIP LOCKED
     )
     UPDATE notification_push_deliveries delivery
        SET status = 'PROCESSING', attempts = attempts + 1, updated_at = now()
       FROM picked
      WHERE delivery.id = picked.id
      RETURNING delivery.id`,
  );
  if (!result.rows.length) return [];
  const ids = result.rows.map((row) => row.id);
  const deliveries = await query(
    `SELECT delivery.id, delivery.attempts, device.id AS device_id, device.token,
            notification.id AS notification_id, notification.title, notification.subject,
            notification.message, notification.data, notification.reference_type,
            notification.reference_id, device.is_active, device.identifier_type
       FROM notification_push_deliveries delivery
       JOIN notification_push_devices device ON device.id = delivery.device_id
       JOIN notifications notification ON notification.id = delivery.notification_id
      WHERE delivery.id = ANY($1::uuid[])`,
    [ids],
  );
  return deliveries.rows;
};

const markDeliveryFailed = async (delivery, error) => {
  const invalidToken = error?.fcmStatus === 'UNREGISTERED';
  if (invalidToken) {
    await query(
      `UPDATE notification_push_devices SET is_active = false, updated_at = now() WHERE id = $1`,
      [delivery.device_id],
    );
  }
  const terminal = invalidToken || delivery.attempts >= 8;
  const delaySeconds = Math.min(3600, 15 * (2 ** Math.max(0, delivery.attempts - 1)));
  await query(
    `UPDATE notification_push_deliveries
        SET status = $2,
            next_attempt_at = CASE WHEN $2 = 'PENDING' THEN now() + make_interval(secs => $3) ELSE next_attempt_at END,
            last_error = left($4, 2000), updated_at = now()
      WHERE id = $1`,
    [delivery.id, terminal ? 'FAILED' : 'PENDING', delaySeconds, error?.message || 'Push delivery failed'],
  );
};

const processMobilePushNotifications = async () => {
  if (running) return;
  running = true;
  try {
    await query(
      `UPDATE notification_realtime_events realtime SET published_at = now()
        FROM notifications notification
       WHERE notification.id = realtime.notification_id AND notification.status = 'CANCELLED'
         AND realtime.published_at IS NULL`,
    );
    await query(
      `UPDATE notification_push_deliveries delivery
          SET status = 'FAILED', last_error = 'Notification was cancelled', updated_at = now()
         FROM notifications notification
        WHERE notification.id = delivery.notification_id AND notification.status = 'CANCELLED'
          AND delivery.status IN ('PENDING', 'PROCESSING')`,
    );
    await publishRealtimeEvents();
    if (!fcmPush.isConfigured()) return;

    await query(
      `UPDATE notification_push_deliveries
          SET status = 'PENDING', updated_at = now()
        WHERE status = 'PROCESSING' AND updated_at < now() - interval '5 minutes'`,
    );
    const deliveries = await claimPushDeliveries();
    for (const delivery of deliveries) {
      if (!delivery.is_active) {
        await query(
          `UPDATE notification_push_deliveries
              SET status = 'FAILED', last_error = 'Device token is inactive', updated_at = now()
            WHERE id = $1`,
          [delivery.id],
        );
        continue;
      }
      try {
        const messageId = await fcmPush.sendToDevice(delivery, delivery);
        await query(
          `UPDATE notification_push_deliveries
              SET status = 'SENT', sent_at = now(), fcm_message_id = $2,
                  last_error = NULL, updated_at = now()
            WHERE id = $1`,
          [delivery.id, messageId],
        );
      } catch (error) {
        await markDeliveryFailed(delivery, error);
        console.error(`Push notification ${delivery.notification_id} failed:`, error.message);
      }
    }
  } catch (error) {
    console.error('Mobile notification delivery job failed:', error.message);
  } finally {
    running = false;
  }
};

const startMobilePushNotificationJob = () => {
  const timer = setInterval(processMobilePushNotifications, 5000);
  timer.unref?.();
  void processMobilePushNotifications();
  console.log('Mobile push/realtime notification job started');
};

module.exports = { startMobilePushNotificationJob, processMobilePushNotifications };
