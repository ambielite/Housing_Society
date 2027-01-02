const cron = require('node-cron');
const { query } = require('../config/db');
const Notification = require('../modules/notifications/notification/notification.model');
const securityEvents = require('../modules/gates/securityEvents');
const deliveriesRepository = require('../modules/deliveries/deliveries.repository');

const OVERSTAY_MINUTES = 10;

const processDeliveryOverstays = async () => {
  const result = await query(
    `WITH latest_entries AS (
       SELECT DISTINCT ON (event.visitor_pass_id)
              event.visitor_pass_id, event.event_at, event.captured_by,
              event.society_id
         FROM gate_events event
        WHERE event.event_type = 'ENTRY'
        ORDER BY event.visitor_pass_id, event.event_at DESC
     ), overdue AS (
       SELECT pass.id AS pass_id, entry.society_id, entry.captured_by,
              FLOOR(EXTRACT(EPOCH FROM (now() - entry.event_at)) / 60)::integer AS duration_minutes,
              profile.name AS visitor_name, unit.unit_number
         FROM visitor_passes pass
         JOIN latest_entries entry ON entry.visitor_pass_id = pass.id
         JOIN visitor_profiles profile ON profile.id = pass.visitor_profile_id
         LEFT JOIN units unit ON unit.id = pass.unit_id
        WHERE pass.status = 'INSIDE'
          AND profile.visitor_type = 'DELIVERY_PERSON'
          AND entry.event_at <= now() - make_interval(mins => $1)
     ), new_alerts AS (
       INSERT INTO overstay_alerts (visitor_pass_id, duration_minutes)
       SELECT overdue.pass_id, overdue.duration_minutes
         FROM overdue
       ON CONFLICT (visitor_pass_id) DO NOTHING
       RETURNING id, visitor_pass_id, duration_minutes
     ), updated_passes AS (
       UPDATE visitor_passes pass
          SET status = 'OVERSTAY', updated_at = now()
         FROM new_alerts alert
        WHERE pass.id = alert.visitor_pass_id AND pass.status = 'INSIDE'
       RETURNING pass.id
     )
     SELECT alert.id AS alert_id, alert.visitor_pass_id AS pass_id,
            alert.duration_minutes, overdue.society_id, overdue.captured_by AS guard_user_id,
            overdue.visitor_name, overdue.unit_number
       FROM new_alerts alert
       JOIN overdue ON overdue.pass_id = alert.visitor_pass_id
       JOIN updated_passes ON updated_passes.id = alert.visitor_pass_id`,
    [OVERSTAY_MINUTES],
  );

  for (const alert of result.rows) {
    await deliveriesRepository.syncStatusFromVisitorPass(alert.pass_id, 'OVERSTAY');
  }

  const pendingNotifications = await query(
    `SELECT alert.id AS alert_id, alert.duration_minutes,
            entry.society_id, entry.captured_by AS guard_user_id,
            profile.name AS visitor_name, unit.unit_number
       FROM overstay_alerts alert
       JOIN visitor_passes pass ON pass.id = alert.visitor_pass_id
       JOIN visitor_profiles profile ON profile.id = pass.visitor_profile_id
       JOIN LATERAL (
         SELECT event.society_id, event.captured_by
           FROM gate_events event
          WHERE event.visitor_pass_id = pass.id AND event.event_type = 'ENTRY'
          ORDER BY event.event_at DESC
          LIMIT 1
       ) entry ON true
       LEFT JOIN units unit ON unit.id = pass.unit_id
      WHERE alert.status = 'OPEN'
        AND pass.status = 'OVERSTAY'
        AND profile.visitor_type = 'DELIVERY_PERSON'
        AND entry.captured_by IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM notifications notification
           WHERE notification.reference_type = 'OVERSTAY_ALERT'
             AND notification.reference_id = alert.id
             AND notification.channel = 'IN_APP'
        )`,
  );

  for (const alert of pendingNotifications.rows) {
    const destination = alert.unit_number ? ` for unit ${alert.unit_number}` : '';
    const now = new Date();
    let notification;
    try {
      notification = await Notification.create({
        societyId: alert.society_id,
        userId: alert.guard_user_id,
        channel: 'IN_APP',
        notificationType: 'EMERGENCY',
        title: 'Delivery over 10 minutes',
        subject: 'Delivery over 10 minutes',
        message: `${alert.visitor_name} has been inside${destination} for ${alert.duration_minutes} minutes. Please check the delivery and record exit when complete.`,
        data: { durationMinutes: alert.duration_minutes },
        referenceType: 'OVERSTAY_ALERT',
        referenceId: alert.alert_id,
        priority: 'CRITICAL',
        status: 'SENT',
        isRead: false,
        sentAt: now,
        deliveredAt: now,
      });
    } catch (error) {
      if (error.name === 'SequelizeUniqueConstraintError' || error.original?.code === '23505') {
        continue;
      }
      throw error;
    }
    securityEvents.publishNotificationsUpdated(alert.guard_user_id);
    console.log(`Delivery overstay alert ${alert.alert_id} sent as notification ${notification.id}`);
  }

  return result.rows.length;
};

const startDeliveryOverstayJob = () => {
  void processDeliveryOverstays().catch((error) => {
    console.error('Delivery overstay check failed:', error.message);
  });
  cron.schedule('*/15 * * * * *', () => {
    processDeliveryOverstays().catch((error) => {
      console.error('Delivery overstay check failed:', error.message);
    });
  });
  console.log(`Delivery overstay scheduler started (threshold: ${OVERSTAY_MINUTES} minutes)`);
};

module.exports = { startDeliveryOverstayJob, processDeliveryOverstays };
