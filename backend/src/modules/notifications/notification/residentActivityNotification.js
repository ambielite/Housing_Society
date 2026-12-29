const { QueryTypes } = require("sequelize");
const { query } = require("../../../config/db");
const residentDashboardEvents = require("../../resident-dashboard/residentDashboardEvents");

const notifyResidentUser = async ({
  societyId,
  userId,
  title,
  message,
  referenceType,
  referenceId,
  data = {},
}) => {
  if (!societyId || !userId || !title || !message) return;
  try {
    await query(
      `INSERT INTO notifications
         (society_id, user_id, channel, notification_type, title, subject, message,
          data, reference_type, reference_id, priority, status, is_read, created_at, updated_at)
       VALUES ($1, $2, 'IN_APP', 'OPERATIONAL', $3, $3, $4,
               $5::jsonb, $6, $7::uuid, 'MEDIUM', 'PENDING', false, now(), now())`,
      [societyId, userId, title, message, JSON.stringify(data), referenceType || null, referenceId || null],
    );
    residentDashboardEvents.publishToUser(userId, "resident-updated");
  } catch (error) {
    console.error("Could not notify resident about activity:", error);
  }
};

const notifySocietyResidents = async ({
  societyId,
  title,
  message,
  referenceType,
  referenceId,
  data = {},
}) => {
  if (!societyId || !title || !message) return;
  try {
    const result = await query(
      `WITH recipients AS (
         SELECT DISTINCT u.id AS user_id
           FROM users u
           JOIN user_roles ur ON ur.user_id = u.id
           JOIN roles r ON r.id = ur.role_id AND r.code IN ('RESIDENT_APP', 'RESIDENT') AND r.status = 'ACTIVE'
          WHERE u.society_id = $1 AND u.status = 'ACTIVE'
            AND (ur.society_id = $1 OR ur.society_id IS NULL)
       )
       INSERT INTO notifications
         (society_id, user_id, channel, notification_type, title, subject, message,
          data, reference_type, reference_id, priority, status, is_read, created_at, updated_at)
       SELECT $1, recipients.user_id, 'IN_APP', 'OPERATIONAL', $2, $2, $3,
              $4::jsonb, $5, $6::uuid, 'MEDIUM', 'PENDING', false, now(), now()
         FROM recipients
       RETURNING user_id`,
      [societyId, title, message, JSON.stringify(data), referenceType || null, referenceId || null],
    );
    residentDashboardEvents.publishToUsers(result.rows.map((row) => row.user_id), "resident-updated");
  } catch (error) {
    console.error("Could not notify society residents about activity:", error);
  }
};

const notifySocietySecurity = async ({ societyId, title, message, referenceType, referenceId, data = {} }) => {
  if (!societyId || !title || !message) return 0;
  try {
    const result = await query(
      `INSERT INTO notifications
         (society_id, user_id, channel, notification_type, title, subject, message,
          data, reference_type, reference_id, priority, status, is_read, created_at, updated_at)
       SELECT DISTINCT $1, u.id, 'IN_APP', 'OPERATIONAL', $2, $2, $3,
              $4::jsonb, $5, $6::uuid, 'HIGH', 'PENDING', false, now(), now()
         FROM users u
         JOIN user_roles ur ON ur.user_id = u.id
         JOIN roles r ON r.id = ur.role_id AND r.status = 'ACTIVE'
        WHERE u.status = 'ACTIVE'
          AND r.code IN ('SECURITY_HEAD', 'SECURITY_GUARD')
          AND (ur.society_id = $1 OR (ur.society_id IS NULL AND u.society_id = $1))
          AND NOT EXISTS (
            SELECT 1 FROM user_roles admin_role
            JOIN roles admin_permission ON admin_permission.id = admin_role.role_id
            WHERE admin_role.user_id = u.id
              AND admin_permission.code IN ('SOCIETY_ADMIN', 'SUPER_ADMIN', 'PRESIDENT_SECRETARY')
              AND admin_permission.status = 'ACTIVE'
              AND (admin_role.society_id = $1 OR admin_role.society_id IS NULL)
          )`,
      [societyId, title, message, JSON.stringify(data), referenceType || null, referenceId || null],
    );
    return result.rowCount || 0;
  } catch (error) {
    console.error('Could not notify society security users:', error.message);
    return 0;
  }
};

const notifyResidentsOfIssuedBill = async ({ billing, invoice, transaction }) => {
  if (!billing?.id || !billing.societyId || !billing.unitId || !transaction) return [];
  const sequelize = require("../../../config/database");
  const Notification = require("./notification.model");

  // Match the same owner/occupancy responsibility window used by resident dues.
  // When a bill names a resident explicitly, notify only that resident.
  const recipients = await sequelize.query(
    `SELECT DISTINCT resident.user_id AS "userId"
       FROM residents resident
      WHERE resident.society_id = :societyId
        AND resident.status = 'ACTIVE'
        AND resident.user_id IS NOT NULL
        AND (
          (CAST(:memberId AS uuid) IS NOT NULL AND resident.id = CAST(:memberId AS uuid))
          OR
          (CAST(:memberId AS uuid) IS NULL AND (
            EXISTS (
              SELECT 1 FROM owner_units owner_unit
               WHERE owner_unit.society_id = :societyId
                 AND owner_unit.owner_id = resident.id
                 AND owner_unit.unit_id = :unitId
                 AND (owner_unit.status = 'ACTIVE' OR owner_unit.effective_to IS NOT NULL)
                 AND owner_unit.effective_from <= :billDate
                 AND (owner_unit.effective_to IS NULL OR owner_unit.effective_to >= :billDate)
            ) OR EXISTS (
              SELECT 1 FROM occupancies occupancy
               WHERE occupancy.society_id = :societyId
                 AND occupancy.resident_id = resident.id
                 AND occupancy.unit_id = :unitId
                 AND (occupancy.is_current = true OR occupancy.billing_end_date IS NOT NULL OR occupancy.end_date IS NOT NULL)
                 AND COALESCE(occupancy.billing_start_date, occupancy.start_date) <= :billDate
                 AND (COALESCE(occupancy.billing_end_date, occupancy.end_date) IS NULL
                      OR COALESCE(occupancy.billing_end_date, occupancy.end_date) >= :billDate)
            )
          ))
        )`,
    {
      replacements: {
        societyId: billing.societyId,
        unitId: billing.unitId,
        memberId: billing.memberId || null,
        billDate: String(billing.billDate).slice(0, 10),
      },
      type: QueryTypes.SELECT,
      transaction,
    },
  );
  const userIds = [...new Set((recipients || []).map((recipient) => recipient.userId).filter(Boolean))];
  if (!userIds.length) return [];

  const amount = Number(billing.totalAmount || 0).toFixed(2);
  const dueDate = String(billing.dueDate || '').slice(0, 10);
  const rows = userIds.map((userId) => ({
    societyId: billing.societyId,
    userId,
    channel: 'IN_APP',
    notificationType: 'OPERATIONAL',
    title: 'New bill issued',
    subject: 'New bill issued',
    message: `Bill ${billing.billNumber} for ₹${amount} is due on ${dueDate}.`,
    data: {
      billId: billing.id,
      invoiceId: invoice?.id || null,
      billNumber: billing.billNumber,
      billAmount: Number(amount),
      dueDate,
    },
    referenceType: 'BILLING',
    referenceId: billing.id,
    priority: 'MEDIUM',
    status: 'PENDING',
    isRead: false,
  }));

  await Notification.bulkCreate(rows, { transaction });
  transaction.afterCommit?.(() => residentDashboardEvents.publishToUsers(userIds, 'resident-updated'));
  return userIds;
};

const notifyRecipientsOfVerifiedPayment = async ({ payment, invoice, transaction }) => {
  if (!payment?.id || !invoice?.id || !payment.societyId || !transaction) return [];
  const sequelize = require('../../../config/database');
  const Notification = require('./notification.model');
  const residents = await sequelize.query(
    `SELECT DISTINCT resident.user_id AS "userId"
       FROM residents resident
      WHERE resident.society_id = :societyId AND resident.status = 'ACTIVE'
        AND resident.user_id IS NOT NULL
        AND (
          (CAST(:memberId AS uuid) IS NOT NULL AND resident.id = CAST(:memberId AS uuid))
          OR (CAST(:memberId AS uuid) IS NULL AND (
            EXISTS (SELECT 1 FROM owner_units owner_unit
              WHERE owner_unit.society_id = :societyId AND owner_unit.owner_id = resident.id
                AND owner_unit.unit_id = :unitId
                AND (owner_unit.status = 'ACTIVE' OR owner_unit.effective_to IS NOT NULL)
                AND owner_unit.effective_from <= :paymentDate
                AND (owner_unit.effective_to IS NULL OR owner_unit.effective_to >= :paymentDate))
            OR EXISTS (SELECT 1 FROM occupancies occupancy
              WHERE occupancy.society_id = :societyId AND occupancy.resident_id = resident.id
                AND occupancy.unit_id = :unitId
                AND (occupancy.is_current = true OR occupancy.billing_end_date IS NOT NULL OR occupancy.end_date IS NOT NULL)
                AND COALESCE(occupancy.billing_start_date, occupancy.start_date) <= :paymentDate
                AND (COALESCE(occupancy.billing_end_date, occupancy.end_date) IS NULL
                     OR COALESCE(occupancy.billing_end_date, occupancy.end_date) >= :paymentDate))
          ))
        )`,
    {
      replacements: {
        societyId: payment.societyId,
        memberId: payment.memberId || invoice.memberId || null,
        unitId: invoice.unitId,
        paymentDate: String(payment.paymentDate || new Date().toISOString()).slice(0, 10),
      },
      type: QueryTypes.SELECT,
      transaction,
    },
  );
  const admins = await sequelize.query(
    `SELECT DISTINCT u.id AS "userId"
       FROM users u JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id AND r.status = 'ACTIVE'
      WHERE u.status = 'ACTIVE'
        AND r.code IN ('SOCIETY_ADMIN', 'SUPER_ADMIN', 'PRESIDENT_SECRETARY')
        AND (ur.society_id = :societyId OR (ur.society_id IS NULL AND u.society_id = :societyId)
             OR (ur.society_id IS NULL AND u.society_id IS NULL))`,
    { replacements: { societyId: payment.societyId }, type: QueryTypes.SELECT, transaction },
  );
  const recipientIds = [...new Set([...residents, ...admins].map((row) => row.userId).filter(Boolean))];
  if (!recipientIds.length) return [];

  const rows = recipientIds.map((userId) => ({
    societyId: payment.societyId,
    userId,
    channel: 'IN_APP',
    notificationType: 'OPERATIONAL',
    title: 'Payment received',
    subject: 'Payment received',
    message: `Payment ${payment.paymentReference} for invoice ${invoice.invoiceNumber} was verified (${Number(payment.amount || 0).toFixed(2)}).`,
    data: {
      paymentId: payment.id,
      invoiceId: invoice.id,
      paymentReference: payment.paymentReference,
      invoiceNumber: invoice.invoiceNumber,
      amount: Number(payment.amount || 0),
      status: payment.status || 'SUCCESS',
    },
    referenceType: 'PAYMENT',
    referenceId: payment.id,
    priority: 'MEDIUM',
    status: 'PENDING',
    isRead: false,
  }));
  await Notification.bulkCreate(rows, { transaction });
  return recipientIds;
};

module.exports = {
  notifyResidentUser,
  notifySocietyResidents,
  notifySocietySecurity,
  notifyResidentsOfIssuedBill,
  notifyRecipientsOfVerifiedPayment,
};
