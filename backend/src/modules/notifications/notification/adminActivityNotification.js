const { query } = require("../../../config/db");

const notifySocietyAdmins = async ({
  societyId,
  title,
  message,
  referenceType,
  referenceId,
  data = {},
  excludeUserId = null,
}) => {
  if (!societyId || !title || !message) return 0;

  try {
    const result = await query(
      `INSERT INTO notifications
         (society_id, user_id, channel, notification_type, title, subject, message,
          data, reference_type, reference_id, priority, status, is_read, created_at, updated_at)
       SELECT DISTINCT $1::uuid, u.id,
              'IN_APP'::enum_notifications_channel,
              'OPERATIONAL'::enum_notifications_notification_type, $2, $2, $3,
              $4::jsonb, $5, $6::uuid,
              'MEDIUM'::enum_notifications_priority,
              'PENDING'::enum_notifications_status, false, now(), now()
         FROM users u
         JOIN user_roles ur ON ur.user_id = u.id
         JOIN roles r ON r.id = ur.role_id AND r.status = 'ACTIVE'
        WHERE u.status = 'ACTIVE'
          AND r.code IN ('SOCIETY_ADMIN', 'SUPER_ADMIN', 'PRESIDENT_SECRETARY')
          AND (
            ur.society_id::text = $1::text
            OR (ur.society_id IS NULL AND u.society_id::text = $1::text)
            OR (ur.society_id IS NULL AND u.society_id IS NULL)
          )
          AND ($7::uuid IS NULL OR u.id <> $7)`,
      [
        societyId,
        title,
        message,
        JSON.stringify(data),
        referenceType || null,
        referenceId || null,
        excludeUserId,
      ],
    );
    if (result.rowCount === 0) {
      console.warn(`No active admin notification recipients found for society ${societyId}.`);
    }
    return result.rowCount;
  } catch (error) {
    // Notification delivery must not roll back the resident or ticket action.
    console.error("Could not notify society admins about resident activity:", error);
    return 0;
  }
};

module.exports = { notifySocietyAdmins };
