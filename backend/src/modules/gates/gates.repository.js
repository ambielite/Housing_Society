const db = require('../../config/db');

// --- gates ------------------------------------------------------------------

const createGate = async ({ societyId, name, location, gateType }) => {
  const result = await db.query(
    `INSERT INTO gates (society_id, name, location, gate_type)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [societyId, name, location || null, gateType]
  );
  return result.rows[0];
};

const findGateById = async (id) => {
  const result = await db.query('SELECT * FROM gates WHERE id = $1', [id]);
  return result.rows[0] || null;
};

const listGates = async (societyId) => {
  const result = await db.query(
    'SELECT * FROM gates WHERE society_id = $1 ORDER BY created_at DESC',
    [societyId]
  );
  return result.rows;
};

const updateGate = async (id, { name, location, gateType, status }) => {
  const result = await db.query(
    `UPDATE gates SET
       name       = COALESCE($2, name),
       location   = COALESCE($3, location),
       gate_type  = COALESCE($4, gate_type),
       status     = COALESCE($5, status),
       updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [id, name, location, gateType, status]
  );
  return result.rows[0] || null;
};

const deleteGate = async (id) => {
  const result = await db.query('DELETE FROM gates WHERE id = $1 RETURNING id', [id]);
  return result.rows[0] || null;
};

// --- security_guards --------------------------------------------------------

// const findGuardById = async (id) => {  // old one
//   const result = await db.query('SELECT * FROM security_guards WHERE id = $1', [id]);
//   return result.rows[0] || null;
// };

const findGuardById = async (id) => {
  const result = await db.query(
    `SELECT
       sg.*,
       COALESCE(st.first_name, u.first_name) AS user_first_name,
       COALESCE(st.last_name, u.last_name) AS user_last_name,
       COALESCE(sg.employee_code, st.employee_code) AS employee_code,
       st.staff_type,
       u.email AS user_email,
       v.legal_name AS agency_vendor_name
     FROM security_guards sg
     LEFT JOIN users u ON u.id = sg.user_id
     LEFT JOIN staff st ON st.id = sg.staff_id
     LEFT JOIN vendors v ON v.id = sg.agency_vendor_id
     WHERE sg.id = $1`,
    [id]
  );
  return result.rows[0] || null;
};

const listGuards = async ({ societyId, agencyVendorId, status }) => {
  const conditions = [];
  const params = [];
  let idx = 1;

  conditions.push("st.staff_type = 'SECURITY_GUARD'");
  if (societyId) {
    conditions.push(`st.society_id = $${idx}`);
    params.push(societyId);
    idx += 1;
  }
  if (agencyVendorId) {
    conditions.push(`sg.agency_vendor_id = $${idx++}`);
    params.push(agencyVendorId);
  }
  if (status) {
    conditions.push(`sg.status = $${idx++}`);
    params.push(status);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await db.query(
  `SELECT
     sg.*,
     COALESCE(st.first_name, u.first_name) AS user_first_name,
     COALESCE(st.last_name, u.last_name) AS user_last_name,
     COALESCE(sg.employee_code, st.employee_code) AS employee_code,
     st.staff_type,
     u.email AS user_email,
     v.legal_name AS agency_vendor_name
   FROM security_guards sg
   LEFT JOIN users u ON u.id = sg.user_id
   LEFT JOIN staff st ON st.id = sg.staff_id
   LEFT JOIN vendors v ON v.id = sg.agency_vendor_id
   ${whereClause}
   ORDER BY sg.created_at DESC`,
  params
);
  return result.rows;
};

const findGuardByUserId = async (userId, societyId, employeeCode) => {
  const result = await db.query(
    `SELECT sg.*, st.id AS staff_id, st.employee_code,
            st.first_name, st.last_name, st.mobile_number, st.email,
            st.date_of_birth, st.joining_date, st.designation, st.department,
            st.emergency_contact_name, st.emergency_contact_number,
            st.address, st.photo_path, st.remarks,
            st.staff_type, st.first_name AS user_first_name,
            st.last_name AS user_last_name, u.email AS user_email
       FROM security_guards sg
       JOIN staff st ON st.id = sg.staff_id
       LEFT JOIN users u ON u.id = sg.user_id
      WHERE sg.user_id = $1
        AND st.society_id = $2
        AND upper(st.employee_code) = upper($3)
        AND st.staff_type = 'SECURITY_GUARD'
      LIMIT 1`,
    [userId, societyId, employeeCode]
  );
  return result.rows[0] || null;
};

const listMyNotifications = async (userId, societyId, includeRead = false) => {
  const result = await db.query(
    `SELECT id, title, message, notification_type, priority,
            reference_type, created_at, is_read
       FROM notifications
      WHERE user_id = $1 AND society_id = $2 AND channel = 'IN_APP'
        AND ($3::boolean OR is_read = false)
        AND status IN ('PENDING', 'SENT', 'DELIVERED')
      ORDER BY created_at DESC
      LIMIT 50`,
    [userId, societyId, includeRead]
  );
  return result.rows;
};

const markMyNotificationRead = async (userId, societyId, notificationId) => {
  const result = await db.query(
    `UPDATE notifications
        SET is_read = true, read_at = now(), updated_at = now()
      WHERE id = $1 AND user_id = $2 AND society_id = $3 AND channel = 'IN_APP'
      RETURNING id`,
    [notificationId, userId, societyId]
  );
  return result.rows[0] || null;
};

const updateGuard = async (id, { employeeCode, agencyVendorId, status }) => {
  const result = await db.query(
    `UPDATE security_guards SET
       employee_code     = COALESCE($2, employee_code),
       agency_vendor_id  = COALESCE($3, agency_vendor_id),
       status            = COALESCE($4, status),
       updated_at        = now()
     WHERE id = $1
     RETURNING *`,
    [id, employeeCode, agencyVendorId, status]
  );
  return result.rows[0] || null;
};

const deleteGuard = async (id) => {
  const result = await db.query('DELETE FROM security_guards WHERE id = $1 RETURNING id', [id]);
  return result.rows[0] || null;
};

// --- access_cards -------------------------------------------------------------

const createAccessCard = async ({ societyId, holderUserId, credentialNo, credentialType, validUntil }) => {
  const result = await db.query(
    `INSERT INTO access_cards (society_id, holder_user_id, credential_no, credential_type, valid_until)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [societyId, holderUserId, credentialNo, credentialType, validUntil || null]
  );
  return result.rows[0];
};

const findAccessCardById = async (id) => {
  const result = await db.query(
    'SELECT * FROM access_cards WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
};


const findAccessCardByNo = async (credentialNo) => {
  const result = await db.query('SELECT * FROM access_cards WHERE credential_no = $1', [credentialNo]);
  return result.rows[0] || null;
};

const listAccessCards = async ({ societyId, holderUserId, status }) => {
  const conditions = [];
  const params = [];
  let idx = 1;

  if (societyId) {
    conditions.push(`society_id = $${idx++}`);
    params.push(societyId);
  }

  if (holderUserId) {
    conditions.push(`holder_user_id = $${idx++}`);
    params.push(holderUserId);
  }

  if (status) {
    conditions.push(`status = $${idx++}`);
    params.push(status);
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(' AND ')}`
    : '';

  const result = await db.query(
    `SELECT * FROM access_cards ${whereClause} ORDER BY created_at DESC`,
    params
  );

  return result.rows;
};

const updateAccessCardStatus = async (id, status) => {
  const result = await db.query(
    'UPDATE access_cards SET status = $2 WHERE id = $1 RETURNING *',
    [id, status]
  );
  return result.rows[0] || null;
};

// --- gate_devices ------------------------------------------------------------

const createGateDevice = async ({ gateId, deviceType, serialNo, ipAddress }) => {
  const result = await db.query(
    `INSERT INTO gate_devices (gate_id, device_type, serial_no, ip_address)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [gateId, deviceType, serialNo, ipAddress || null]
  );
  return result.rows[0];
};

const findGateDeviceById = async (id) => {
  const result = await db.query('SELECT * FROM gate_devices WHERE id = $1', [id]);
  return result.rows[0] || null;
};

const listGateDevices = async (gateId) => {
  const result = await db.query(
    'SELECT * FROM gate_devices WHERE gate_id = $1 ORDER BY created_at DESC',
    [gateId]
  );
  return result.rows;
};

const updateGateDevice = async (id, { status, ipAddress, lastSeenAt }) => {
  const result = await db.query(
    `UPDATE gate_devices SET
       status        = COALESCE($2, status),
       ip_address    = COALESCE($3, ip_address),
       last_seen_at  = COALESCE($4, last_seen_at),
       updated_at    = now()
     WHERE id = $1
     RETURNING *`,
    [id, status, ipAddress, lastSeenAt]
  );
  return result.rows[0] || null;
};

// --- device_events --------------------------------------------------------------

const createDeviceEvent = async ({ gateDeviceId, externalEventId, eventType, payload }) => {
  const result = await db.query(
    `INSERT INTO device_events (gate_device_id, external_event_id, event_type, payload)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [gateDeviceId, externalEventId || null, eventType, payload || null]
  );

  // Update the device's heartbeat/status while we're here
  await db.query(
    `UPDATE gate_devices SET status = 'ONLINE', last_seen_at = now(), updated_at = now() WHERE id = $1`,
    [gateDeviceId]
  );

  return result.rows[0];
};

const findDeviceEventById = async (id) => {
  const result = await db.query('SELECT * FROM device_events WHERE id = $1', [id]);
  return result.rows[0] || null;
};

const listDeviceEvents = async (gateDeviceId) => {
  const result = await db.query(
    'SELECT * FROM device_events WHERE gate_device_id = $1 ORDER BY event_at DESC LIMIT 100',
    [gateDeviceId]
  );
  return result.rows;
};

module.exports = {
  createGate,
  findGateById,
  listGates,
  updateGate,
  deleteGate,
  findGuardById,
  listGuards,
  findGuardByUserId,
  listMyNotifications,
  markMyNotificationRead,
  updateGuard,
  deleteGuard,
  createAccessCard,
  findAccessCardById,
  findAccessCardByNo,
  listAccessCards,
  updateAccessCardStatus,
  createGateDevice,
  findGateDeviceById,
  listGateDevices,
  updateGateDevice,
  createDeviceEvent,
  findDeviceEventById,
  listDeviceEvents,
};
