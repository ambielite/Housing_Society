const { QueryTypes } = require('sequelize');
const crypto = require('crypto');
const sequelize = require('../../config/database');
const { query } = require('../../config/db');
const ApiError = require('../../common/ApiError');
const Resident = require('../residents/resident/resident.model');
const OwnerUnit = require('../residents/owner-unit/ownerUnit.model');
const Occupancy = require('../move-InOut/occupancy/occupancy.model');
const InvoiceService = require('../financial/invoice/invoice.service');

const fail = (status, message) => { throw new ApiError(status, message); };
const isUuid = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
const societyIdFor = (user) => {
  if (!user?.societyId) fail(400, 'Your account is not linked to an active society');
  return user.societyId;
};

async function residentContext(user) {
  const societyId = societyIdFor(user);
  const resident = await Resident.findOne({ where: { societyId, userId: user.id, status: 'ACTIVE' } });
  if (!resident) fail(404, 'No active resident profile is linked to this account');
  const [owners, occupancies] = await Promise.all([
    OwnerUnit.findAll({ where: { societyId, ownerId: resident.id } }),
    Occupancy.findAll({ where: { societyId, residentId: resident.id } }),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const links = [
    ...owners.filter((x) => x.status === 'ACTIVE' && String(x.effectiveFrom) <= today && (!x.effectiveTo || String(x.effectiveTo) >= today)).map((x) => x.unitId),
    ...occupancies.filter((x) => x.isCurrent && String(x.billingStartDate || x.startDate) <= today && (!x.billingEndDate || String(x.billingEndDate) >= today)).map((x) => x.unitId),
  ];
  const unitIds = [...new Set(links)];
  const units = unitIds.length ? (await sequelize.query(
    `SELECT u.id,u.unit_number,t.name AS tower_name,f.name AS floor_name
       FROM units u JOIN floors f ON f.id=u.floor_id JOIN towers t ON t.id=f.tower_id
      WHERE u.id IN (:unitIds) AND t.society_id=:societyId AND u.status <> 'INACTIVE'
      ORDER BY t.name,u.unit_number`,
    { replacements: { unitIds, societyId }, type: QueryTypes.SELECT },
  )) : [];
  return { societyId, resident, units };
}

const packageRow = async (societyId, id = null) => {
  const rows = await query(
    `SELECT p.* FROM home_care_packages p
      WHERE p.society_id=$1 AND p.status='PUBLISHED' AND ($2::uuid IS NULL OR p.id=$2)
      LIMIT 1`, [societyId, id],
  );
  if (!rows.rowCount) fail(404, 'Published Home Care package not found');
  const pkg = rows.rows[0];
  const services = await query(
    `SELECT s.id,s.name,s.description,s.category,ps.visit_limit,ps.visit_frequency,ps.entitlement_notes,
            ps.evidence_required,ps.report_required
       FROM home_care_package_services ps JOIN home_care_services s ON s.id=ps.service_id AND s.society_id=ps.society_id
      WHERE ps.package_id=$1 AND ps.society_id=$2 AND ps.is_included=true AND s.is_active=true
      ORDER BY ps.display_order,s.name`, [pkg.id, societyId],
  );
  return { ...pkg, services: services.rows };
};

function purchaseOptions(pkg) {
  const type = pkg.pricing_type;
  const opts = [];
  if (['MONTHLY_ANNUAL', 'MONTHLY'].includes(type)) opts.push({ key: 'MONTHLY', price: Number(pkg.monthly_price) });
  if (['MONTHLY_ANNUAL', 'ANNUAL'].includes(type)) opts.push({ key: 'ANNUAL', price: Number(pkg.annual_price) });
  if (type === 'ONE_TIME') opts.push({ key: 'ONE_TIME', price: Number(pkg.one_time_price) });
  return opts;
}

exports.packages = async (user) => {
  const { societyId } = await residentContext(user);
  const rows = await query(
    `SELECT id,name,code,category,short_description,description,image_url,pricing_type,monthly_price,annual_price,
            one_time_price,validity_days,renewal_eligible,renewal_months,promotion,terms,updated_at
       FROM home_care_packages WHERE society_id=$1 AND status='PUBLISHED' ORDER BY display_order,name`, [societyId],
  );
  return rows.rows.map((pkg) => ({ ...pkg, pricingOptions: purchaseOptions(pkg) }));
};

exports.packageDetail = async (user, id) => {
  const { societyId } = await residentContext(user);
  if (!isUuid(id)) fail(400, 'Invalid Home Care package');
  const pkg = await packageRow(societyId, id);
  return { ...pkg, pricingOptions: purchaseOptions(pkg) };
};

exports.units = async (user) => {
  const { units } = await residentContext(user);
  return units;
};

exports.createPurchase = async (user, data = {}) => {
  const { societyId, resident, units } = await residentContext(user);
  const unit = units.find((x) => x.id === data.unitId);
  if (!unit) fail(403, 'Choose a property linked to your resident account');
  if (typeof data.idempotencyKey !== 'string' || data.idempotencyKey.length < 12 || data.idempotencyKey.length > 150) {
    fail(400, 'A valid purchase idempotency key is required');
  }
  if (!isUuid(data.packageId)) fail(400, 'Choose a valid Home Care package');
  const transaction = await sequelize.transaction();
  try {
    await sequelize.query(
      'SELECT pg_advisory_xact_lock(hashtext(:scope),hashtext(:unitId))',
      { replacements: { scope: `housing-society-finance:${societyId}`, unitId: unit.id }, transaction },
    );
    await sequelize.query(
      `UPDATE home_care_purchases p SET status='CANCELLED',updated_at=now()
        FROM invoices i WHERE i.id=p.invoice_id AND i.status='CANCELLED' AND p.status='PAYMENT_PENDING'
          AND p.society_id=:societyId AND p.resident_id=:residentId AND p.unit_id=:unitId`,
      { replacements: { societyId, residentId: resident.id, unitId: unit.id }, transaction },
    );
    const old = await sequelize.query(
      `SELECT p.*,i.invoice_number,i.status AS invoice_status,i.outstanding_amount
         FROM home_care_purchases p JOIN invoices i ON i.id=p.invoice_id
        WHERE p.society_id=:societyId AND p.resident_id=:residentId AND p.idempotency_key=:key FOR UPDATE`,
      { replacements: { societyId, residentId: resident.id, key: data.idempotencyKey }, type: QueryTypes.SELECT, transaction },
    );
    if (old.length) { await transaction.commit(); return old[0]; }

    const pkgResult = await sequelize.query(
      `SELECT * FROM home_care_packages WHERE id=:packageId AND society_id=:societyId AND status='PUBLISHED' FOR SHARE`,
      { replacements: { packageId: data.packageId, societyId }, type: QueryTypes.SELECT, transaction },
    );
    const pkg = pkgResult[0];
    if (!pkg) fail(409, 'This package is no longer available for purchase');
    const option = purchaseOptions(pkg).find((x) => x.key === String(data.billingOption || '').toUpperCase());
    if (!option) fail(400, 'Choose a billing option offered for this package');
    const termsAccepted = data.termsAccepted === true;
    if (pkg.terms && !termsAccepted) fail(400, 'Accept the package terms before continuing');
    const purchaseType = option.key === 'ONE_TIME' ? 'ONE_TIME' : 'SUBSCRIPTION';
    const existing = await sequelize.query(
      `SELECT p.*,i.invoice_number,i.status AS invoice_status,i.outstanding_amount
         FROM home_care_purchases p JOIN invoices i ON i.id=p.invoice_id
        WHERE p.society_id=:societyId AND p.resident_id=:residentId AND p.unit_id=:unitId
          AND p.package_id=:packageId AND p.status='PAYMENT_PENDING'
          AND i.status IN ('ISSUED','PARTIALLY_PAID','OVERDUE') LIMIT 1 FOR UPDATE OF p`,
      { replacements: { societyId, residentId: resident.id, unitId: unit.id, packageId: pkg.id }, type: QueryTypes.SELECT, transaction },
    );
    if (existing.length) {
      await transaction.commit();
      return existing[0];
    }
    if (purchaseType === 'SUBSCRIPTION') {
      const active = await sequelize.query(
        `SELECT id FROM home_care_purchases WHERE society_id=:societyId AND resident_id=:residentId AND unit_id=:unitId
          AND package_id=:packageId AND status='ACTIVE' AND expires_at > now() LIMIT 1`,
        { replacements: { societyId, residentId: resident.id, unitId: unit.id, packageId: pkg.id }, type: QueryTypes.SELECT, transaction },
      );
      if (active.length) fail(409, 'This package is already active for the selected property');
    }
    const id = crypto.randomUUID();
    const invoiceNumber = `HC-${new Date().getUTCFullYear()}-${id.slice(0, 8).toUpperCase()}`;
    const today = new Date();
    const due = new Date(today.getTime() + 7 * 86400000);
    const price = Number(option.price);
    if (!Number.isFinite(price) || price <= 0) fail(409, 'The package must have a positive price before it can be purchased');
    const invoiceResult = await InvoiceService.createInvoice({
      societyId, unitId: unit.id, memberId: resident.id, invoiceNumber,
      billingPeriod: `HCARE-${id.slice(0, 12).toUpperCase()}`,
      invoiceDate: today.toISOString().slice(0, 10), dueDate: due.toISOString().slice(0, 10),
      subtotal: price, taxAmount: 0, penaltyAmount: 0, idempotencyKey: `HC-${id}`,
      description: `ShubhaNivas Home Care · ${pkg.name} · ${option.key}`,
      items: [{ description: `${pkg.name} (${option.key === 'ONE_TIME' ? 'One-time' : option.key.toLowerCase()})`, quantity: 1, rate: price, taxRate: 0 }],
    }, { transaction, allowVacantUnit: true });
    const invoice = invoiceResult.invoice;
    await InvoiceService.issueInvoice(invoice.id, transaction);
    const duration = option.key === 'MONTHLY' ? 30 : option.key === 'ANNUAL' ? 365 : Number(pkg.validity_days);
    const snapshot = {
      id: pkg.id, name: pkg.name, code: pkg.code, imageUrl: pkg.image_url,
      description: pkg.description, pricingOption: option.key, price,
      services: (await packageRow(societyId, pkg.id)).services,
    };
    await sequelize.query(
      `INSERT INTO home_care_purchases
        (id,society_id,resident_id,unit_id,package_id,invoice_id,idempotency_key,billing_option,purchase_type,
         amount,tax_amount,discount_amount,validity_days,terms_accepted_at,package_snapshot)
       VALUES (:id,:societyId,:residentId,:unitId,:packageId,:invoiceId,:key,:option,:purchaseType,
         :amount,0,0,:duration,CASE WHEN :termsAccepted THEN now() ELSE NULL END,:snapshot::jsonb)`,
      { replacements: { id, societyId, residentId: resident.id, unitId: unit.id, packageId: pkg.id,
        invoiceId: invoice.id, key: data.idempotencyKey, option: option.key, purchaseType, amount: price,
        duration, termsAccepted, snapshot: JSON.stringify(snapshot) }, transaction },
    );
    await sequelize.query(
      `INSERT INTO notifications
        (society_id,user_id,channel,notification_type,title,subject,message,data,reference_type,reference_id,priority,status,is_read,sent_at,delivered_at,created_at,updated_at)
       VALUES (:societyId,:userId,'IN_APP','OPERATIONAL','Home Care invoice created','Home Care invoice created',
        :message,jsonb_build_object('purchaseId',:purchaseId,'invoiceId',:invoiceId,'invoiceNumber',:invoiceNumber),
        'HOME_CARE_PURCHASE',:purchaseId,'MEDIUM','SENT',false,now(),now(),now(),now())`,
      { replacements: { societyId, userId: user.id, purchaseId: id, invoiceId: invoice.id, invoiceNumber,
        message: `Your invoice ${invoiceNumber} for ${pkg.name} is ready. Pay it in Pay Dues to activate your plan.` }, transaction },
    );
    await sequelize.query(
      `INSERT INTO notifications
        (society_id,user_id,channel,notification_type,title,subject,message,data,reference_type,reference_id,priority,status,is_read,created_at,updated_at)
       SELECT DISTINCT :societyId,u.id,'IN_APP'::public.enum_notifications_channel,'OPERATIONAL'::public.enum_notifications_notification_type,
         'Home Care invoice generated','Home Care invoice generated',:message,:data::jsonb,'INVOICE',:invoiceId,
         'MEDIUM'::public.enum_notifications_priority,'PENDING'::public.enum_notifications_status,false,now(),now()
       FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id AND r.status='ACTIVE'
       WHERE u.status='ACTIVE' AND r.code IN ('SOCIETY_ADMIN','SUPER_ADMIN','PRESIDENT_SECRETARY')
         AND (ur.society_id=:societyId OR (ur.society_id IS NULL AND u.society_id=:societyId)
           OR (ur.society_id IS NULL AND u.society_id IS NULL)) AND u.id<>:userId`,
      { replacements: { societyId, userId: user.id, invoiceId: invoice.id,
        message: `Invoice ${invoiceNumber} was generated for a resident's Home Care package purchase.`,
        data: JSON.stringify({ invoiceId: invoice.id, invoiceNumber, purchaseId: id, source: 'HOME_CARE_PURCHASE' }) }, transaction },
    );
    const entitlements = await query(
      `SELECT service_id,visit_limit,visit_frequency FROM home_care_package_services
        WHERE society_id=$1 AND package_id=$2 AND is_included=true`, [societyId, pkg.id],
    );
    for (const item of entitlements.rows) {
      await sequelize.query(
        `INSERT INTO home_care_purchase_entitlements (purchase_id,service_id,visit_limit,visit_frequency)
         VALUES (:purchaseId,:serviceId,:limit,:frequency)`,
        { replacements: { purchaseId: id, serviceId: item.service_id, limit: item.visit_limit, frequency: item.visit_frequency }, transaction },
      );
    }
    await transaction.commit();
    return { id, invoiceId: invoice.id, invoiceNumber, invoiceStatus: 'ISSUED', outstandingAmount: price, status: 'PAYMENT_PENDING',
      billingOption: option.key, amount: price, package: snapshot, unit };
  } catch (error) {
    if (!transaction.finished) await transaction.rollback();
    if (error.name === 'SequelizeUniqueConstraintError' || error.original?.code === '23505') {
      const existing = await sequelize.query(
        `SELECT p.*,i.invoice_number,i.status AS invoice_status,i.outstanding_amount FROM home_care_purchases p
          JOIN invoices i ON i.id=p.invoice_id WHERE p.society_id=:societyId AND p.resident_id=:residentId AND p.idempotency_key=:key`,
        { replacements: { societyId, residentId: resident.id, key: data.idempotencyKey }, type: QueryTypes.SELECT },
      );
      if (existing.length) return existing[0];
    }
    throw error;
  }
};

exports.purchases = async (user) => {
  const { societyId, resident } = await residentContext(user);
  const rows = await sequelize.query(
    `SELECT p.*,CASE WHEN p.status='ACTIVE' AND p.expires_at <= now() THEN 'EXPIRED' ELSE p.status END AS effective_status,
            i.invoice_number,i.status AS invoice_status,i.outstanding_amount,i.paid_amount,
            latest_payment.status AS payment_status,
            u.unit_number,t.name AS tower_name,
            COALESCE(ent.items,'[]'::json) AS entitlements
       FROM home_care_purchases p JOIN invoices i ON i.id=p.invoice_id
       JOIN units u ON u.id=p.unit_id JOIN floors f ON f.id=u.floor_id JOIN towers t ON t.id=f.tower_id
       LEFT JOIN LATERAL (
         SELECT json_agg(json_build_object('id',e.id,'serviceId',e.service_id,'name',s.name,
             'description',s.description,'visitLimit',e.visit_limit,'usedCount',e.used_count,
             'visitFrequency',e.visit_frequency) ORDER BY s.name) AS items
           FROM home_care_purchase_entitlements e JOIN home_care_services s ON s.id=e.service_id
          WHERE e.purchase_id=p.id
       ) ent ON true
       LEFT JOIN LATERAL (
         SELECT pay.status FROM payments pay WHERE pay.invoice_id=i.id
          ORDER BY pay.created_at DESC LIMIT 1
       ) latest_payment ON true
      WHERE p.society_id=:societyId AND p.resident_id=:residentId ORDER BY p.purchased_at DESC`,
    { replacements: { societyId, residentId: resident.id }, type: QueryTypes.SELECT },
  );
  return rows;
};

exports.serviceRequests = async (user) => {
  const { societyId, resident } = await residentContext(user);
  return sequelize.query(
    `SELECT r.*,p.package_snapshot->>'name' AS package_name,s.name AS service_name,u.unit_number,
            t.name AS tower_name
       FROM home_care_service_requests r JOIN home_care_purchases p ON p.id=r.purchase_id
       JOIN home_care_purchase_entitlements e ON e.id=r.entitlement_id
       JOIN home_care_services s ON s.id=e.service_id JOIN units u ON u.id=r.unit_id
       JOIN floors f ON f.id=u.floor_id JOIN towers t ON t.id=f.tower_id
      WHERE r.society_id=:societyId AND r.resident_id=:residentId ORDER BY r.created_at DESC`,
    { replacements: { societyId, residentId: resident.id }, type: QueryTypes.SELECT },
  );
};

exports.createServiceRequest = async (user, data = {}) => {
  const { societyId, resident, units } = await residentContext(user);
  if (!isUuid(data.purchaseId) || !isUuid(data.entitlementId)) fail(400, 'Choose a valid Home Care purchase and service');
  if (typeof data.idempotencyKey !== 'string' || data.idempotencyKey.length < 12 || data.idempotencyKey.length > 150) fail(400, 'A valid request idempotency key is required');
  const transaction = await sequelize.transaction();
  try {
    const purchaseRows = await sequelize.query(
      `SELECT * FROM home_care_purchases WHERE id=:purchaseId AND society_id=:societyId AND resident_id=:residentId
       FOR UPDATE`,
      { replacements: { purchaseId: data.purchaseId, societyId, residentId: resident.id }, type: QueryTypes.SELECT, transaction },
    );
    const purchase = purchaseRows[0];
    const duplicate = await sequelize.query(
      `SELECT id,reference,status FROM home_care_service_requests WHERE society_id=:societyId
        AND resident_id=:residentId AND idempotency_key=:key`,
      { replacements: { societyId, residentId: resident.id, key: data.idempotencyKey }, type: QueryTypes.SELECT, transaction },
    );
    if (duplicate.length) { await transaction.commit(); return duplicate[0]; }
    if (!purchase || (purchase.status !== 'ACTIVE' && purchase.status !== 'PAID_READY') ||
        (purchase.expires_at && new Date(purchase.expires_at) <= new Date())) {
      fail(409, 'An active paid Home Care purchase is required to request this service');
    }
    const unit = units.find((x) => x.id === purchase.unit_id);
    if (!unit) fail(403, 'You are no longer authorized for this property');
    const text = String(data.description || '').trim();
    if (!text || text.length > 2000) fail(400, 'Describe the service request (up to 2,000 characters)');
    const date = data.preferredVisitDate || null;
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0,10)!==date)) fail(400, 'Choose a valid preferred visit date');
    if (date && date < new Date().toISOString().slice(0,10)) fail(400, 'Preferred visit date cannot be in the past');
    if (data.preferredTime != null && String(data.preferredTime).length > 80) fail(400, 'Preferred time must be 80 characters or fewer');
    const entitlements = await sequelize.query(
      `SELECT e.*,s.name FROM home_care_purchase_entitlements e JOIN home_care_services s ON s.id=e.service_id
        WHERE e.id=:entitlementId AND e.purchase_id=:purchaseId FOR UPDATE`,
      { replacements: { entitlementId: data.entitlementId, purchaseId: purchase.id }, type: QueryTypes.SELECT, transaction },
    );
    const entitlement = entitlements[0];
    if (!entitlement) fail(400, 'Choose a service included in this Home Care package');
    if (entitlement.visit_limit != null && Number(entitlement.used_count) >= Number(entitlement.visit_limit)) fail(409, 'The included usage limit for this service has been reached');
    const id = crypto.randomUUID();
    const reference = `HC-${id.slice(0, 10).toUpperCase()}`;
    await sequelize.query(
      `INSERT INTO home_care_service_requests
       (id,society_id,purchase_id,resident_id,unit_id,entitlement_id,reference,idempotency_key,description,preferred_visit_date,preferred_time,status_history)
       VALUES (:id,:societyId,:purchaseId,:residentId,:unitId,:entitlementId,:reference,:key,:description,:date,:time,
       jsonb_build_array(jsonb_build_object('status','PENDING','at',now())))`,
      { replacements: { id, societyId, purchaseId: purchase.id, residentId: resident.id, unitId: purchase.unit_id,
        entitlementId: entitlement.id, reference, key: data.idempotencyKey, description: text, date, time: data.preferredTime || null }, transaction },
    );
    await sequelize.query(
      `INSERT INTO home_care_service_request_history (society_id,request_id,previous_status,new_status)
       VALUES (:societyId,:requestId,NULL,'PENDING')`,
      { replacements: { societyId, requestId: id }, transaction },
    );
    await sequelize.query('UPDATE home_care_purchase_entitlements SET used_count=used_count+1 WHERE id=:id',
      { replacements: { id: entitlement.id }, transaction });
    await sequelize.query(
      `INSERT INTO notifications
        (society_id,user_id,channel,notification_type,title,subject,message,data,reference_type,reference_id,priority,status,is_read,sent_at,delivered_at,created_at,updated_at)
       VALUES (:societyId,:userId,'IN_APP','OPERATIONAL','Home Care request submitted','Home Care request submitted',
        :message,jsonb_build_object('requestId',:requestId,'requestReference',:reference),
        'HOME_CARE_SERVICE_REQUEST',:requestId,'MEDIUM','SENT',false,now(),now(),now(),now())`,
      { replacements: { societyId, userId: user.id, requestId: id, reference,
        message: `Your Home Care service request ${reference} has been submitted.` }, transaction },
    );
    await sequelize.query(
      `INSERT INTO notifications
        (society_id,user_id,channel,notification_type,title,subject,message,data,reference_type,reference_id,priority,status,is_read,created_at,updated_at)
       SELECT DISTINCT :societyId,u.id,'IN_APP'::public.enum_notifications_channel,'OPERATIONAL'::public.enum_notifications_notification_type,
         'New Home Care service request','New Home Care service request',:message,:data::jsonb,'HOME_CARE_SERVICE_REQUEST',:requestId,
         'MEDIUM'::public.enum_notifications_priority,'PENDING'::public.enum_notifications_status,false,now(),now()
       FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id AND r.status='ACTIVE'
       WHERE u.status='ACTIVE' AND r.code IN ('SOCIETY_ADMIN','SUPER_ADMIN','PRESIDENT_SECRETARY')
         AND (ur.society_id=:societyId OR (ur.society_id IS NULL AND u.society_id=:societyId)
           OR (ur.society_id IS NULL AND u.society_id IS NULL)) AND u.id<>:userId`,
      { replacements: { societyId, userId: user.id, requestId: id,
        message: `A resident submitted Home Care request ${reference} for ${entitlement.name}.`,
        data: JSON.stringify({ requestId: id, requestReference: reference, serviceName: entitlement.name }) }, transaction },
    );
    await transaction.commit();
    return { id, reference, status: 'PENDING', packageName: purchase.package_snapshot?.name, serviceName: entitlement.name };
  } catch (error) {
    if (!transaction.finished) await transaction.rollback();
    if (error.name === 'SequelizeUniqueConstraintError' || error.original?.code === '23505') {
      const duplicate = await sequelize.query(
        `SELECT id,reference,status FROM home_care_service_requests WHERE society_id=:societyId
          AND resident_id=:residentId AND idempotency_key=:key`,
        { replacements: { societyId, residentId: resident.id, key: data.idempotencyKey }, type: QueryTypes.SELECT },
      );
      if (duplicate.length) return duplicate[0];
    }
    throw error;
  }
};
