const { query, getClient } = require('../../config/db');
const ApiError = require('../../common/ApiError');
const mediaStorage = require('./homeCareMedia.storage');
const isUuid = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value||''));

const PACKAGE_STATUSES = new Set(['DRAFT', 'PUBLISHED', 'INACTIVE']);
const PRICING_TYPES = new Set(['MONTHLY_ANNUAL', 'MONTHLY', 'ANNUAL', 'ONE_TIME']);
const text = (value, max, label, required = false) => {
  const result = value == null ? '' : String(value).trim();
  if (required && !result) throw new ApiError(400, `${label} is required`);
  if (result.length > max) throw new ApiError(400, `${label} must be ${max} characters or fewer`);
  return result || null;
};
const money = (value, label, required = false) => {
  if (value == null || value === '') {
    if (required) throw new ApiError(400, `${label} is required for this pricing type`);
    return null;
  }
  const result = String(value);
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(result) || Number(result) < 0) {
    throw new ApiError(400, `${label} must be a non-negative amount with up to two decimal places`);
  }
  return result;
};
const positiveInteger = (value, label, { required = false, nullable = true } = {}) => {
  if (value == null || value === '') {
    if (required) throw new ApiError(400, `${label} is required`);
    return nullable ? null : 0;
  }
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 100000) throw new ApiError(400, `${label} must be a positive whole number`);
  return number;
};
const slug = (value) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const scope = (user) => {
  if (!user?.societyId) throw new ApiError(400, 'Select a society to manage Home Care');
  return user.societyId;
};
const parsePackage = (input, current = {}) => {
  const name = text(input.name ?? current.name, 160, 'Package name', true);
  const code = slug(input.code ?? current.code ?? '') || slug(name);
  if (!code || code.length > 80) throw new ApiError(400, 'Enter a package code using letters and numbers');
  const pricingType = String(input.pricingType ?? current.pricing_type ?? 'MONTHLY_ANNUAL').toUpperCase();
  if (!PRICING_TYPES.has(pricingType)) throw new ApiError(400, 'Choose a valid pricing type');
  const monthlyPrice = money(input.monthlyPrice ?? current.monthly_price, 'Monthly price', ['MONTHLY_ANNUAL', 'MONTHLY'].includes(pricingType));
  const annualPrice = money(input.annualPrice ?? current.annual_price, 'Annual price', ['MONTHLY_ANNUAL', 'ANNUAL'].includes(pricingType));
  const oneTimePrice = money(input.oneTimePrice ?? current.one_time_price, 'One-time price', pricingType === 'ONE_TIME');
  const duration = positiveInteger(input.validityDays ?? current.validity_days, 'Service validity (days)', { required: true });
  const category = text(input.category ?? current.category, 80, 'Package category', true);
  const shortDescription = text(input.shortDescription ?? current.short_description, 300, 'Short description', true);
  const description = text(input.description ?? current.description, 5000, 'Detailed description', true);
  const displayOrderValue = input.displayOrder ?? current.display_order ?? 0;
  const displayOrder = Number(displayOrderValue);
  if (!Number.isInteger(displayOrder) || displayOrder < 0 || displayOrder > 100000) throw new ApiError(400, 'Display order must be a non-negative whole number');
  const imageUrl = text(input.imageUrl ?? current.image_url, 1000, 'Package image URL');
  if (imageUrl && !/^https:\/\//i.test(imageUrl)) throw new ApiError(400, 'Package image URL must use HTTPS');
  const promo = input.promotion ?? current.promotion ?? {};
  if (!promo || typeof promo !== 'object' || Array.isArray(promo)) throw new ApiError(400, 'Promotion details must be an object');
  const promotion = {
    title: text(promo.title, 160, 'Promotion title'),
    details: text(promo.details, 2000, 'Promotion details'),
    eligibleResidents: text(promo.eligibleResidents, 500, 'Promotion eligibility'),
    startsAt: promo.startsAt || null,
    endsAt: promo.endsAt || null,
    terms: text(promo.terms, 2000, 'Promotion terms'),
  };
  for (const dateKey of ['startsAt', 'endsAt']) {
    if (promotion[dateKey] && Number.isNaN(new Date(promotion[dateKey]).getTime())) throw new ApiError(400, `Promotion ${dateKey === 'startsAt' ? 'start' : 'end'} must be a valid date`);
    if (promotion[dateKey]) promotion[dateKey] = new Date(promotion[dateKey]).toISOString();
  }
  if (promotion.startsAt && promotion.endsAt && new Date(promotion.endsAt) <= new Date(promotion.startsAt)) throw new ApiError(400, 'Promotion end date must be after its start date');
  const renewalEligible = input.renewalEligible ?? current.renewal_eligible ?? false;
  const renewalMonths = input.renewalMonths ?? current.renewal_months;
  return {
    name, code, pricingType, monthlyPrice, annualPrice, oneTimePrice, duration,
    category, shortDescription, description, imageUrl, displayOrder,
    renewalEligible: Boolean(renewalEligible),
    renewalMonths: renewalEligible ? positiveInteger(renewalMonths, 'Renewal duration', { required: true }) : null,
    promotion: Object.values(promotion).some(Boolean) ? promotion : null,
    terms: text(input.terms ?? current.terms, 5000, 'Terms and conditions'),
  };
};
const parseService = (input, current = {}) => {
  const name = text(input.name ?? current.name, 160, 'Service name', true);
  const code = slug(input.code ?? current.code ?? '') || slug(name);
  if (!code || code.length > 80) throw new ApiError(400, 'Enter a service code using letters and numbers');
  const category = text(input.category ?? current.category, 80, 'Service category', true);
  const checklistInput = input.checklistItems ?? input.checklistText;
  let checklistItems = (current.checklist_items || []).map((item) => typeof item === 'string'
    ? { label: item, required: true, evidenceRequired: false }
    : { label: item.label, required: item.is_required ?? item.required ?? true, evidenceRequired: item.evidence_required ?? item.evidenceRequired ?? false });
  if (checklistInput != null) {
    const rows = Array.isArray(checklistInput) ? checklistInput : String(checklistInput).split(/\r?\n/);
    if (rows.length > 50) throw new ApiError(400, 'A service can have no more than 50 checklist items');
    checklistItems = rows.map((item) => text(typeof item === 'string' ? item : item?.label, 240, 'Checklist item'))
      .filter(Boolean).map((label) => ({ label, required: true, evidenceRequired: false }));
  }
  return {
    name, code, description: text(input.description ?? current.description, 2000, 'Service description'), category,
    active: input.active == null ? current.active ?? current.is_active ?? true : Boolean(input.active),
    evidenceRequired: input.evidenceRequired == null ? current.evidence_required ?? false : Boolean(input.evidenceRequired),
    reportRequired: input.reportRequired == null ? current.report_required ?? false : Boolean(input.reportRequired),
    checklistItems,
  };
};
const validatePackageServices = async (client, societyId, services, { publishing = false } = {}) => {
  if (!Array.isArray(services)) throw new ApiError(400, 'Package services must be a list');
  if (publishing && services.length === 0) throw new ApiError(400, 'Add at least one service before publishing');
  const unique = new Set();
  for (const item of services) {
    if (!item?.serviceId || unique.has(item.serviceId)) throw new ApiError(400, 'Choose each package service only once');
    unique.add(item.serviceId);
    const service = await client.query('SELECT id, is_active FROM home_care_services WHERE id=$1 AND society_id=$2', [item.serviceId, societyId]);
    if (!service.rowCount || (publishing && !service.rows[0].is_active)) throw new ApiError(400, 'All package services must exist and be active before publication');
    if (item.visitLimit != null && item.visitLimit !== '') positiveInteger(item.visitLimit, 'Visit or usage limit');
    if (publishing && item.included === false) throw new ApiError(400, 'Only included services can be published in a package');
  }
};
const audit = (client, { societyId, packageId, actorId, action, before = null, after = null }) => client.query(
  `INSERT INTO home_care_package_history (society_id, package_id, changed_by, action, before_data, after_data)
   VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb)`,
  [societyId, packageId, actorId || null, action, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null],
);
const getPackage = async (societyId, id, client = { query }) => {
  const result = await client.query(
    `SELECT p.*, u1.first_name || ' ' || u1.last_name AS created_by_name,
            u2.first_name || ' ' || u2.last_name AS updated_by_name
       FROM home_care_packages p
       LEFT JOIN users u1 ON u1.id=p.created_by
       LEFT JOIN users u2 ON u2.id=p.updated_by
      WHERE p.id=$1 AND p.society_id=$2`, [id, societyId],
  );
  if (!result.rowCount) throw new ApiError(404, 'Home Care package not found');
  const services = await client.query(
    `SELECT s.id AS service_id,s.name,s.code,s.description,s.category AS service_category,
            s.is_active AS service_active,s.evidence_required,s.report_required,
            ps.is_included,ps.visit_limit,ps.visit_frequency,ps.entitlement_notes
       FROM home_care_package_services ps JOIN home_care_services s ON s.id=ps.service_id AND s.society_id=ps.society_id
      WHERE ps.package_id=$1 AND ps.society_id=$2 ORDER BY ps.display_order,s.name`, [id, societyId],
  );
  return { ...result.rows[0], services: services.rows };
};
const listPackages = async (user, filters = {}) => {
  const societyId = scope(user);
  const page = Math.max(1, Math.min(Number(filters.page) || 1, 100000));
  const pageSize = Math.max(1, Math.min(Number(filters.pageSize) || 10, 100));
  const values = [societyId];
  const where = ['p.society_id=$1'];
  if (filters.search?.trim()) { values.push(`%${filters.search.trim()}%`); where.push(`(p.name ILIKE $${values.length} OR p.code ILIKE $${values.length})`); }
  if (filters.category) { values.push(filters.category); where.push(`p.category=$${values.length}`); }
  if (filters.status && PACKAGE_STATUSES.has(String(filters.status).toUpperCase())) { values.push(String(filters.status).toUpperCase()); where.push(`p.status=$${values.length}`); }
  const count = await query(`SELECT count(*)::int AS total FROM home_care_packages p WHERE ${where.join(' AND ')}`, values);
  values.push(pageSize, (page - 1) * pageSize);
  const rows = await query(
    `SELECT p.id,p.name,p.code,p.category,p.short_description,p.pricing_type,p.monthly_price,p.annual_price,p.one_time_price,
            p.validity_days,p.status,p.updated_at,count(ps.service_id)::int AS service_count
       FROM home_care_packages p LEFT JOIN home_care_package_services ps ON ps.package_id=p.id AND ps.society_id=p.society_id
      WHERE ${where.join(' AND ')} GROUP BY p.id ORDER BY p.display_order,p.updated_at DESC
      LIMIT $${values.length - 1} OFFSET $${values.length}`, values,
  );
  return { rows: rows.rows, pagination: { page, pageSize, total: count.rows[0].total, totalPages: Math.ceil(count.rows[0].total / pageSize) } };
};
const dashboard = async (user) => {
  const societyId = scope(user);
  const [summary, recent] = await Promise.all([
    query(`SELECT count(*)::int AS total_packages,
      count(*) FILTER (WHERE status='PUBLISHED')::int AS published_packages,
      count(*) FILTER (WHERE status='DRAFT')::int AS draft_packages,
      count(*) FILTER (WHERE status='INACTIVE')::int AS inactive_packages
      FROM home_care_packages WHERE society_id=$1`, [societyId]),
    query(`SELECT p.id,p.name,p.code,p.category,p.pricing_type,p.monthly_price,p.annual_price,p.one_time_price,p.status,p.updated_at,
      count(ps.service_id)::int AS service_count FROM home_care_packages p
      LEFT JOIN home_care_package_services ps ON ps.package_id=p.id AND ps.society_id=p.society_id
      WHERE p.society_id=$1 GROUP BY p.id ORDER BY p.updated_at DESC LIMIT 8`, [societyId]),
  ]);
  return { summary: summary.rows[0], packages: recent.rows };
};
const listServices = async (user, filters = {}) => {
  const societyId = scope(user);
  const values = [societyId];
  const where = ['s.society_id=$1'];
  if (filters.search?.trim()) { values.push(`%${filters.search.trim()}%`); where.push(`(s.name ILIKE $${values.length} OR s.code ILIKE $${values.length})`); }
  if (filters.category) { values.push(filters.category); where.push(`s.category=$${values.length}`); }
  if (filters.active === 'true' || filters.active === 'false') { values.push(filters.active === 'true'); where.push(`s.is_active=$${values.length}`); }
  const result = await query(
    `SELECT s.*,count(ps.package_id)::int AS package_count FROM home_care_services s
      LEFT JOIN home_care_package_services ps ON ps.service_id=s.id AND ps.society_id=s.society_id
     WHERE ${where.join(' AND ')} GROUP BY s.id ORDER BY s.name`, values,
  );
  for (const service of result.rows) {
    service.checklist_items = (await query(`SELECT id,label,is_required,evidence_required,display_order
      FROM home_care_service_checklist_items WHERE society_id=$1 AND service_id=$2 ORDER BY display_order`,
    [societyId, service.id])).rows;
  }
  return result.rows;
};

const saveServiceChecklist = async (client, societyId, serviceId, items) => {
  const existing = await client.query(`SELECT id,label,is_required,evidence_required,display_order
    FROM home_care_service_checklist_items WHERE society_id=$1 AND service_id=$2 ORDER BY display_order FOR UPDATE`,
  [societyId,serviceId]);
  if (existing.rowCount && JSON.stringify(existing.rows.map(item=>item.label)) !== JSON.stringify(items.map(item=>item.label))) {
    const used = await client.query(`SELECT 1 FROM home_care_service_checklist_responses response
      JOIN home_care_service_checklist_items item ON item.id=response.checklist_item_id
      WHERE item.service_id=$1 AND item.society_id=$2 LIMIT 1`,[serviceId,societyId]);
    if (used.rowCount) throw new ApiError(409,'This checklist has saved task responses and can no longer be reordered or replaced');
  }
  await client.query('DELETE FROM home_care_service_checklist_items WHERE society_id=$1 AND service_id=$2',[societyId,serviceId]);
  for (const [index,item] of items.entries()) {
    await client.query(`INSERT INTO home_care_service_checklist_items
      (society_id,service_id,label,display_order,is_required,evidence_required) VALUES ($1,$2,$3,$4,$5,$6)`,
    [societyId,serviceId,item.label,index,item.required,item.evidenceRequired]);
  }
};
const createService = async (user, input) => {
  const societyId = scope(user); const service = parseService(input);
  const client=await getClient();
  try {
  await client.query('BEGIN');
  const result = await client.query(
    `INSERT INTO home_care_services (society_id,name,code,description,category,is_active,evidence_required,report_required,created_by,updated_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9) RETURNING *`,
    [societyId,service.name,service.code,service.description,service.category,service.active,service.evidenceRequired,service.reportRequired,user.id],
  );
  await saveServiceChecklist(client,societyId,result.rows[0].id,service.checklistItems);
  await client.query('COMMIT');
  return result.rows[0];
  } catch(error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
};
const updateService = async (user, id, input) => {
  const societyId = scope(user);
  const client=await getClient();
  try {
  await client.query('BEGIN');
  const existing = await client.query('SELECT * FROM home_care_services WHERE id=$1 AND society_id=$2 FOR UPDATE', [id,societyId]);
  if (!existing.rowCount) throw new ApiError(404, 'Home Care service not found');
  const currentChecklist = await client.query(`SELECT label FROM home_care_service_checklist_items
    WHERE society_id=$1 AND service_id=$2 ORDER BY display_order`,[societyId,id]);
  const service = parseService(input,{...existing.rows[0],checklist_items:currentChecklist.rows});
  if (!service.active && existing.rows[0].is_active) {
    const publishedUse = await client.query(
      `SELECT p.name FROM home_care_package_services ps
        JOIN home_care_packages p ON p.id=ps.package_id AND p.society_id=ps.society_id
       WHERE ps.service_id=$1 AND ps.society_id=$2 AND p.status='PUBLISHED' LIMIT 1`, [id,societyId],
    );
    if (publishedUse.rowCount) throw new ApiError(409, `Unpublish “${publishedUse.rows[0].name}” before deactivating this service`);
  }
  const result = await client.query(
    `UPDATE home_care_services SET name=$3,code=$4,description=$5,category=$6,is_active=$7,evidence_required=$8,
      report_required=$9,updated_by=$10,updated_at=now() WHERE id=$1 AND society_id=$2 RETURNING *`,
    [id,societyId,service.name,service.code,service.description,service.category,service.active,service.evidenceRequired,service.reportRequired,user.id],
  );
  await saveServiceChecklist(client,societyId,id,service.checklistItems);
  await client.query('COMMIT');
  return result.rows[0];
  } catch(error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
};
const savePackage = async (user, id, input) => {
  const societyId = scope(user);
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const existingResult = id ? await client.query('SELECT * FROM home_care_packages WHERE id=$1 AND society_id=$2 FOR UPDATE', [id,societyId]) : { rows: [] };
    if (id && !existingResult.rowCount) throw new ApiError(404, 'Home Care package not found');
    const existing = existingResult.rows[0] || {};
    const values = parsePackage(input,existing);
    const services = input.services ?? (id ? (await client.query('SELECT service_id, is_included AS included, visit_limit AS "visitLimit", visit_frequency AS "visitFrequency", evidence_required AS "evidenceRequired", report_required AS "reportRequired", entitlement_notes AS "entitlementNotes" FROM home_care_package_services WHERE package_id=$1 AND society_id=$2 ORDER BY display_order',[id,societyId])).rows.map((row)=>({serviceId:row.service_id,...row})) : []);
    await validatePackageServices(client,societyId,services);
    let saved;
    if (id) {
      const result = await client.query(
        `UPDATE home_care_packages SET name=$3,code=$4,category=$5,short_description=$6,description=$7,image_url=$8,display_order=$9,
         pricing_type=$10,monthly_price=$11,annual_price=$12,one_time_price=$13,validity_days=$14,renewal_eligible=$15,renewal_months=$16,
         promotion=$17::jsonb,terms=$18,updated_by=$19,updated_at=now() WHERE id=$1 AND society_id=$2 RETURNING *`,
        [id,societyId,values.name,values.code,values.category,values.shortDescription,values.description,values.imageUrl,values.displayOrder,
         values.pricingType,values.monthlyPrice,values.annualPrice,values.oneTimePrice,values.duration,values.renewalEligible,values.renewalMonths,
         values.promotion?JSON.stringify(values.promotion):null,values.terms,user.id],
      );
      saved = result.rows[0];
    } else {
      const result = await client.query(
        `INSERT INTO home_care_packages (society_id,name,code,category,short_description,description,image_url,display_order,pricing_type,
         monthly_price,annual_price,one_time_price,validity_days,renewal_eligible,renewal_months,promotion,terms,status,created_by,updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17,'DRAFT',$18,$18) RETURNING *`,
        [societyId,values.name,values.code,values.category,values.shortDescription,values.description,values.imageUrl,values.displayOrder,values.pricingType,
         values.monthlyPrice,values.annualPrice,values.oneTimePrice,values.duration,values.renewalEligible,values.renewalMonths,
         values.promotion?JSON.stringify(values.promotion):null,values.terms,user.id],
      );
      saved = result.rows[0];
    }
    await client.query('DELETE FROM home_care_package_services WHERE package_id=$1 AND society_id=$2',[saved.id,societyId]);
    for (const [index,item] of services.entries()) {
      const service = await client.query('SELECT * FROM home_care_services WHERE id=$1 AND society_id=$2',[item.serviceId,societyId]);
      if (!service.rowCount) throw new ApiError(400,'A selected service does not exist in this society');
      await client.query(
        `INSERT INTO home_care_package_services (society_id,package_id,service_id,is_included,visit_limit,visit_frequency,evidence_required,report_required,entitlement_notes,display_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [societyId,saved.id,item.serviceId,item.included!==false,positiveInteger(item.visitLimit,'Visit or usage limit'),text(item.visitFrequency,120,'Visit frequency'),item.evidenceRequired??service.rows[0].evidence_required,item.reportRequired??service.rows[0].report_required,text(item.entitlementNotes,1000,'Entitlement notes'),index],
      );
    }
    await audit(client,{societyId,packageId:saved.id,actorId:user.id,action:id?'UPDATED':'CREATED',before:id?existing:null,after:saved});
    await client.query('COMMIT');
    return getPackage(societyId,saved.id);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code==='23505') throw new ApiError(409,'A package with this name or code already exists');
    throw error;
  } finally { client.release(); }
};
const packageDetail = async (user,id) => getPackage(scope(user),id);
const changeStatus = async (user,id,next) => {
  const societyId=scope(user); const status=String(next||'').toUpperCase();
  if(!PACKAGE_STATUSES.has(status)) throw new ApiError(400,'Choose Draft, Published, or Inactive');
  const client=await getClient();
  try {
    await client.query('BEGIN');
    const found=await client.query('SELECT * FROM home_care_packages WHERE id=$1 AND society_id=$2 FOR UPDATE',[id,societyId]);
    if(!found.rowCount) throw new ApiError(404,'Home Care package not found');
    const old=found.rows[0];
    if(status==='PUBLISHED') {
      if(old.status==='INACTIVE') throw new ApiError(400,'Reactivate an inactive package as Draft before publishing');
      const item={...old,name:old.name,code:old.code,category:old.category,shortDescription:old.short_description,description:old.description,
        pricingType:old.pricing_type,monthlyPrice:old.monthly_price,annualPrice:old.annual_price,oneTimePrice:old.one_time_price,
        validityDays:old.validity_days,displayOrder:old.display_order,renewalEligible:old.renewal_eligible,renewalMonths:old.renewal_months,
        imageUrl:old.image_url,terms:old.terms,promotion:old.promotion};
      const parsed=parsePackage(item);
      const services=(await client.query('SELECT service_id AS "serviceId",is_included AS included,visit_limit AS "visitLimit" FROM home_care_package_services WHERE package_id=$1 AND society_id=$2',[id,societyId])).rows;
      await validatePackageServices(client,societyId,services,{publishing:true});
      if(!parsed.description||!parsed.shortDescription||!parsed.category) throw new ApiError(400,'Complete package details before publishing');
    }
    if(status==='INACTIVE'&&old.status==='PUBLISHED') throw new ApiError(400,'Unpublish this package to Draft before deactivating it');
    const result=await client.query('UPDATE home_care_packages SET status=$3,updated_by=$4,updated_at=now() WHERE id=$1 AND society_id=$2 RETURNING *',[id,societyId,status,user.id]);
    await audit(client,{societyId,packageId:id,actorId:user.id,action:`STATUS_${status}`,before:old,after:result.rows[0]});
    await client.query('COMMIT');
    return getPackage(societyId,id);
  } catch(error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
};
const history = async (user,id) => {
  const societyId=scope(user);
  const exists=await query('SELECT 1 FROM home_care_packages WHERE id=$1 AND society_id=$2',[id,societyId]);
  if(!exists.rowCount) throw new ApiError(404,'Home Care package not found');
  return (await query(`SELECT h.*,u.first_name,u.last_name FROM home_care_package_history h
    LEFT JOIN users u ON u.id=h.changed_by WHERE h.package_id=$1 AND h.society_id=$2 ORDER BY h.created_at DESC LIMIT 100`,[id,societyId])).rows;
};

const requestSelect = `SELECT r.id,r.reference,r.status,r.description,r.preferred_visit_date,r.preferred_time,
  r.rejection_reason,r.created_at,r.updated_at,r.purchase_id,r.entitlement_id,
  (SELECT report.status FROM home_care_inspection_reports report
    WHERE report.request_id=r.id AND report.society_id=r.society_id
    ORDER BY report.revision DESC LIMIT 1) AS latest_report_status,
  (SELECT report.review_reason FROM home_care_inspection_reports report
    WHERE report.request_id=r.id AND report.society_id=r.society_id
    ORDER BY report.revision DESC LIMIT 1) AS latest_report_review_reason,
  resident.first_name || ' ' || resident.last_name AS resident_name,resident.mobile AS resident_contact,
  resident.email AS resident_email,society.name AS society_name,tower.name AS tower_name,unit.unit_number,
  COALESCE(p.package_snapshot->>'name',package.name) AS package_name,p.invoice_id,
  invoice.invoice_number,invoice.status AS payment_status,p.status AS package_status,
  service.name AS service_name,entitlement.visit_limit,entitlement.used_count,entitlement.visit_frequency,
  package_entitlement.entitlement_notes,assignment.id AS assignment_id,assignment.staff_id AS assigned_staff_id,
  concat_ws(' ',assigned_staff.first_name,assigned_staff.last_name) AS assigned_staff_name,
  assignment.assigned_at,assignment.scheduled_visit_at,assignment.assignment_notes
  FROM home_care_service_requests r
  JOIN residents resident ON resident.id=r.resident_id
  JOIN societies society ON society.id=r.society_id
  JOIN units unit ON unit.id=r.unit_id
  JOIN floors floor ON floor.id=unit.floor_id
  JOIN towers tower ON tower.id=floor.tower_id
  JOIN home_care_purchases p ON p.id=r.purchase_id AND p.society_id=r.society_id
  JOIN invoices invoice ON invoice.id=p.invoice_id
  JOIN home_care_purchase_entitlements entitlement ON entitlement.id=r.entitlement_id
  JOIN home_care_services service ON service.id=entitlement.service_id
  JOIN home_care_packages package ON package.id=p.package_id AND package.society_id=p.society_id
  LEFT JOIN home_care_package_services package_entitlement
    ON package_entitlement.package_id=package.id AND package_entitlement.service_id=service.id
  LEFT JOIN home_care_service_request_assignments assignment
    ON assignment.request_id=r.id AND assignment.is_active
  LEFT JOIN staff assigned_staff ON assigned_staff.id=assignment.staff_id`;

const listAssignableStaff = async (user) => {
  const societyId = scope(user);
  return (await query(`SELECT s.id,s.first_name,s.last_name,s.staff_type,s.designation,s.mobile_number,
      COALESCE(guard_user.id,email_user.id) AS user_id,
      COALESCE(guard_user.id,email_user.id) IS NOT NULL AS can_receive_tasks
    FROM staff s
    LEFT JOIN security_guards guard_link ON guard_link.staff_id=s.id AND guard_link.status='ACTIVE'
    LEFT JOIN users guard_user ON guard_user.id=guard_link.user_id AND guard_user.status='ACTIVE'
      AND guard_user.society_id=s.society_id
    LEFT JOIN users email_user ON lower(email_user.email)=lower(s.email)
      AND email_user.society_id=s.society_id AND email_user.status='ACTIVE'
    WHERE s.society_id=$1 AND s.status='ACTIVE'
      AND s.staff_type='SECURITY_GUARD'
    ORDER BY s.first_name,s.last_name,s.id`, [societyId])).rows;
};

const assignServiceRequest = async (user, id, input = {}) => {
  if (!isUuid(id) || !isUuid(input.staffId)) throw new ApiError(400, 'Choose a valid request and staff member');
  const societyId = scope(user);
  const notes = text(input.assignmentNotes, 2000, 'Assignment notes');
  let scheduledVisitAt = null;
  if (input.scheduledVisitAt) {
    scheduledVisitAt = new Date(input.scheduledVisitAt);
    if (Number.isNaN(scheduledVisitAt.getTime())) throw new ApiError(400, 'Enter a valid scheduled visit date and time');
  }
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const request = await client.query(`SELECT id,reference,status FROM home_care_service_requests
      WHERE id=$1::uuid AND society_id=$2::uuid FOR UPDATE`, [id, societyId]);
    if (!request.rowCount) throw new ApiError(404, 'Home Care service request not found');
    if (!['ACCEPTED','ASSIGNED'].includes(request.rows[0].status)) {
      throw new ApiError(409, 'Accept the resident request before assigning staff');
    }
    const staff = await client.query(`SELECT s.id,s.staff_type,s.first_name,s.last_name,
        COALESCE(guard_user.id,email_user.id) AS user_id
      FROM staff s
      LEFT JOIN security_guards guard_link ON guard_link.staff_id=s.id AND guard_link.status='ACTIVE'
      LEFT JOIN users guard_user ON guard_user.id=guard_link.user_id AND guard_user.status='ACTIVE'
        AND guard_user.society_id=s.society_id
      LEFT JOIN users email_user ON lower(email_user.email)=lower(s.email)
        AND email_user.society_id=s.society_id AND email_user.status='ACTIVE'
      WHERE s.id=$1::uuid AND s.society_id=$2::uuid AND s.status='ACTIVE'
        AND s.staff_type='SECURITY_GUARD'
      LIMIT 1 FOR UPDATE OF s`, [input.staffId, societyId]);
    if (!staff.rowCount) throw new ApiError(400, 'Choose an active security guard');
    if (!staff.rows[0].user_id) throw new ApiError(400, 'This security guard has no active app account linked. Link the guard account before assigning a Home Care task.');

    const previousAssignment = await client.query(`SELECT id,staff_id FROM home_care_service_request_assignments
      WHERE request_id=$1::uuid AND society_id=$2::uuid AND is_active FOR UPDATE`, [id, societyId]);
    if (previousAssignment.rowCount && request.rows[0].status !== 'ASSIGNED') {
      throw new ApiError(409, 'Staff can only be reassigned before accepting the task');
    }
    if (previousAssignment.rows[0]?.staff_id === input.staffId) {
      throw new ApiError(409, 'This request is already assigned to that staff member');
    }
    if (previousAssignment.rowCount) {
      await client.query(`UPDATE home_care_service_request_assignments SET is_active=false,ended_at=now(),ended_by=$2::uuid
        WHERE id=$1::uuid`, [previousAssignment.rows[0].id, user.id]);
    }
    const created = await client.query(`INSERT INTO home_care_service_request_assignments
      (society_id,request_id,staff_id,assigned_by,scheduled_visit_at,assignment_notes)
      VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::timestamptz,$6::text) RETURNING id,assigned_at`,
    [societyId,id,input.staffId,user.id,scheduledVisitAt,notes]);
    const previousStatus = request.rows[0].status;
    await client.query(`UPDATE home_care_service_requests SET status='ASSIGNED',updated_at=now(),
      status_history=status_history || jsonb_build_array(jsonb_build_object('previousStatus',$2::text,'status','ASSIGNED',
        'at',now(),'changedBy',$3::text,'reason','Assigned to staff')) WHERE id=$1::uuid`, [id,previousStatus,user.id]);
    await client.query(`INSERT INTO home_care_service_request_history
      (society_id,request_id,previous_status,new_status,reason,changed_by)
      VALUES ($1::uuid,$2::uuid,$3::varchar,'ASSIGNED',$4::text,$5::uuid)`,
    [societyId,id,previousStatus,previousAssignment.rowCount?'Reassigned to staff':'Assigned to staff',user.id]);
    await client.query(`INSERT INTO home_care_staff_task_status_history
      (society_id,request_id,assignment_id,previous_status,new_status,reason,changed_by)
      VALUES ($1::uuid,$2::uuid,$3::uuid,NULL,'ASSIGNED',$4::text,$5::uuid)`,
    [societyId,id,created.rows[0].id,notes,user.id]);
    await client.query(`INSERT INTO notifications
      (society_id,user_id,channel,notification_type,title,subject,message,data,reference_type,reference_id,priority,status,is_read,created_at,updated_at)
      VALUES ($1::uuid,$2::uuid,'IN_APP'::public.enum_notifications_channel,'OPERATIONAL'::public.enum_notifications_notification_type,'Home Care task assigned','Home Care task assigned',$3::text,
        $4::jsonb,'HOME_CARE_SERVICE_REQUEST',$5::uuid,'MEDIUM'::public.enum_notifications_priority,'PENDING'::public.enum_notifications_status,false,now(),now())`,
    [societyId,staff.rows[0].user_id,`Home Care request ${request.rows[0].reference} has been assigned to you.`,
      JSON.stringify({requestId:id,requestReference:request.rows[0].reference}),id]);
    await client.query(`INSERT INTO notifications
      (society_id,user_id,channel,notification_type,title,subject,message,data,reference_type,reference_id,priority,status,is_read,created_at,updated_at)
      SELECT DISTINCT $1::uuid,recipient.user_id,'IN_APP'::public.enum_notifications_channel,'OPERATIONAL'::public.enum_notifications_notification_type,'Home Care request assigned','Home Care request assigned',
        $2::text,$3::jsonb,'HOME_CARE_SERVICE_REQUEST',$4::uuid,'MEDIUM'::public.enum_notifications_priority,'PENDING'::public.enum_notifications_status,false,now(),now()
      FROM (SELECT r.user_id FROM residents r WHERE r.id=(SELECT resident_id FROM home_care_service_requests WHERE id=$4::uuid AND society_id=$1::uuid)
        AND r.user_id IS NOT NULL
        UNION SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles role ON role.id=ur.role_id
          WHERE u.status='ACTIVE' AND role.status='ACTIVE' AND role.code IN ('SOCIETY_ADMIN','SUPER_ADMIN','PRESIDENT_SECRETARY')
            AND (ur.society_id=$1::uuid OR (role.code='SUPER_ADMIN' AND ur.society_id IS NULL))) recipient
      WHERE recipient.user_id IS NOT NULL AND recipient.user_id<>$5::uuid`,
    [societyId,`Home Care request ${request.rows[0].reference} was assigned to ${staff.rows[0].first_name} ${staff.rows[0].last_name||''}.`,
      JSON.stringify({requestId:id,requestReference:request.rows[0].reference,staffId:input.staffId}),id,staff.rows[0].user_id]);
    await client.query('COMMIT');
    return getServiceRequest(user,id);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
};

const getMyAssignedServiceRequests = async (user) => {
  if (!user?.id || !user?.societyId) throw new ApiError(403, 'Staff account is not linked to a society');
  const staff = await query(`SELECT DISTINCT s.id FROM staff s
    WHERE s.society_id=$2::uuid AND s.status='ACTIVE' AND (
      EXISTS (SELECT 1 FROM security_guards guard_link WHERE guard_link.staff_id=s.id
        AND guard_link.status='ACTIVE' AND guard_link.user_id=$1::uuid)
      OR EXISTS (SELECT 1 FROM users u WHERE u.id=$1::uuid AND u.society_id=s.society_id
    AND u.status='ACTIVE' AND lower(u.email)=lower(s.email))) ORDER BY s.id`, [user.id,user.societyId]);
  if (!staff.rowCount) throw new ApiError(403, 'This account is not linked to an active staff profile');
  const result = await query(`${requestSelect}
    JOIN home_care_service_request_assignments my_assignment ON my_assignment.request_id=r.id
      AND my_assignment.society_id=r.society_id AND my_assignment.is_active AND my_assignment.staff_id=ANY($2::uuid[])
    WHERE r.society_id=$1::uuid AND r.status IN ('ASSIGNED','ACCEPTED_BY_STAFF','IN_PROGRESS','WORK_SUBMITTED','REWORK_REQUIRED')
    ORDER BY my_assignment.scheduled_visit_at NULLS LAST,r.created_at DESC`, [user.societyId,staff.rows.map((row)=>row.id)]);
  return result.rows.map((row) => row.latest_report_status === 'REJECTED' && row.status === 'WORK_SUBMITTED'
    ? {...row,status:'REWORK_REQUIRED'}
    : row);
};

const hasRejectedLatestReport = async (client,requestId) => {
  const result=await client.query(`SELECT status FROM home_care_inspection_reports
    WHERE request_id=$1::uuid ORDER BY revision DESC LIMIT 1`,[requestId]);
  return result.rows[0]?.status==='REJECTED';
};

const getMyHomeCareTaskDetail = async (user,id) => {
  if (!isUuid(id)) throw new ApiError(400,'Enter a valid Home Care request ID');
  const assigned=(await getMyAssignedServiceRequests(user)).find(row=>row.id===id);
  if (!assigned) throw new ApiError(404,'This Home Care task is not assigned to your staff profile');
  const checklist=(await query(`SELECT item.id,item.label,item.is_required,item.evidence_required,
      response.outcome,response.observation,response.notes
    FROM home_care_service_request_assignments assignment
    JOIN home_care_service_requests request ON request.id=assignment.request_id
    JOIN home_care_purchase_entitlements entitlement ON entitlement.id=request.entitlement_id
    JOIN home_care_service_checklist_items item ON item.service_id=entitlement.service_id AND item.society_id=request.society_id
    LEFT JOIN home_care_service_checklist_responses response ON response.checklist_item_id=item.id AND response.request_id=request.id
    WHERE request.id=$1::uuid AND request.society_id=$2::uuid AND assignment.is_active
      AND assignment.staff_id=$3::uuid
    ORDER BY item.display_order`,[id,user.societyId,assigned.assigned_staff_id])).rows;
  const media=(await query(`SELECT media.id,media.checklist_item_id,media.original_name,media.mime_type,media.size_bytes,media.caption,media.uploaded_at,
      item.label AS checklist_label FROM home_care_task_media media
      LEFT JOIN home_care_service_checklist_items item ON item.id=media.checklist_item_id
      WHERE media.request_id=$1::uuid AND media.society_id=$2::uuid AND media.deleted_at IS NULL ORDER BY media.uploaded_at`,[id,user.societyId])).rows;
  const reports=(await query(`SELECT id,revision,status,summary,follow_up_actions,submitted_at,review_reason
    FROM home_care_inspection_reports WHERE request_id=$1::uuid AND society_id=$2::uuid ORDER BY revision DESC`,[id,user.societyId])).rows;
  return {...assigned,checklist,media,reports};
};

const saveMyHomeCareChecklist = async (user,id,input={}) => {
  if (!isUuid(id)||!Array.isArray(input.responses)||input.responses.length>100) throw new ApiError(400,'Submit a valid checklist response list');
  const client=await getClient();
  try {
    await client.query('BEGIN');
    const task=await client.query(`SELECT request.status,request.society_id,entitlement.service_id,assignment.id AS assignment_id
      FROM home_care_service_requests request JOIN home_care_service_request_assignments assignment
        ON assignment.request_id=request.id AND assignment.society_id=request.society_id AND assignment.is_active
      JOIN staff ON staff.id=assignment.staff_id JOIN users ON users.id=$3::uuid
        AND users.society_id=staff.society_id AND users.status='ACTIVE'
        AND (lower(users.email)=lower(staff.email) OR EXISTS(SELECT 1 FROM security_guards g
          WHERE g.staff_id=staff.id AND g.user_id=users.id AND g.status='ACTIVE'))
      JOIN home_care_purchase_entitlements entitlement ON entitlement.id=request.entitlement_id
      WHERE request.id=$1::uuid AND request.society_id=$2::uuid AND users.id=$3::uuid AND staff.status='ACTIVE'
      FOR UPDATE OF request,assignment`,[id,user.societyId,user.id]);
    if(!task.rowCount) throw new ApiError(404,'This Home Care task is not assigned to your staff profile');
    if(!['ACCEPTED_BY_STAFF','IN_PROGRESS','REWORK_REQUIRED'].includes(task.rows[0].status) && !(task.rows[0].status==='WORK_SUBMITTED' && await hasRejectedLatestReport(client,id))) throw new ApiError(409,'Accept this task before saving checklist responses');
    for(const answer of input.responses){
      const outcome=String(answer.outcome||'').toUpperCase();
      if(!isUuid(answer.itemId)||!['OK','ISSUE_FOUND','NOT_ACCESSIBLE','NOT_APPLICABLE'].includes(outcome)) throw new ApiError(400,'Choose a valid checklist item and outcome');
      const item=await client.query(`SELECT id,is_required FROM home_care_service_checklist_items
        WHERE id=$1::uuid AND service_id=$2::uuid AND society_id=$3::uuid`,[answer.itemId,task.rows[0].service_id,user.societyId]);
      if(!item.rowCount) throw new ApiError(400,'A checklist item does not belong to this assigned service');
      const observation=text(answer.observation,2000,'Observation');
      const notes=text(answer.notes,2000,'Checklist notes');
      if(['ISSUE_FOUND','NOT_ACCESSIBLE','NOT_APPLICABLE'].includes(outcome)&&!observation&&!notes) throw new ApiError(400,'Add an observation for issue, inaccessible, or not applicable items');
      await client.query(`INSERT INTO home_care_service_checklist_responses
        (society_id,request_id,checklist_item_id,outcome,observation,notes,updated_by,updated_at)
        VALUES ($1::uuid,$2::uuid,$3::uuid,$4::varchar,$5::text,$6::text,$7::uuid,now())
        ON CONFLICT(request_id,checklist_item_id) DO UPDATE SET outcome=EXCLUDED.outcome,observation=EXCLUDED.observation,
        notes=EXCLUDED.notes,updated_by=EXCLUDED.updated_by,updated_at=now()`,
      [user.societyId,id,answer.itemId,outcome,observation,notes,user.id]);
    }
    await client.query('COMMIT');
    return getMyHomeCareTaskDetail(user,id);
  } catch(error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
};

const submitMyHomeCareReport = async (user,id,input={}) => {
  if(!isUuid(id)) throw new ApiError(400,'Enter a valid Home Care request ID');
  const summary=text(input.summary,5000,'Inspection summary',true);
  const followUpActions=text(input.followUpActions,5000,'Recommended follow-up actions');
  const client=await getClient();
  try {
    await client.query('BEGIN');
    const task=await client.query(`SELECT request.status,request.reference,request.society_id,request.resident_id,
      service.name AS service_name,package.name AS package_name,assignment.id AS assignment_id
      FROM home_care_service_requests request JOIN home_care_service_request_assignments assignment
        ON assignment.request_id=request.id AND assignment.society_id=request.society_id AND assignment.is_active
      JOIN staff ON staff.id=assignment.staff_id JOIN users ON users.id=$3::uuid AND users.society_id=staff.society_id AND users.status='ACTIVE'
        AND (lower(users.email)=lower(staff.email) OR EXISTS(SELECT 1 FROM security_guards g WHERE g.staff_id=staff.id AND g.user_id=users.id AND g.status='ACTIVE'))
      JOIN home_care_purchase_entitlements entitlement ON entitlement.id=request.entitlement_id
      JOIN home_care_services service ON service.id=entitlement.service_id
      JOIN home_care_purchases purchase ON purchase.id=request.purchase_id
      JOIN home_care_packages package ON package.id=purchase.package_id
      WHERE request.id=$1::uuid AND request.society_id=$2::uuid AND users.id=$3::uuid AND staff.status='ACTIVE'
      FOR UPDATE OF request,assignment`,[id,user.societyId,user.id]);
    if(!task.rowCount) throw new ApiError(404,'This Home Care task is not assigned to your staff profile');
    const current=task.rows[0];
    if(!['IN_PROGRESS','REWORK_REQUIRED'].includes(current.status) && !(current.status==='WORK_SUBMITTED' && await hasRejectedLatestReport(client,id))) throw new ApiError(409,'Start work before submitting a report');
    const definition=(await client.query(`SELECT item.id,item.label,item.is_required,item.evidence_required,
      response.outcome,response.observation,response.notes FROM home_care_service_checklist_items item
      LEFT JOIN home_care_service_checklist_responses response ON response.checklist_item_id=item.id AND response.request_id=$1::uuid
      WHERE item.society_id=$2::uuid AND item.service_id=(SELECT service_id FROM home_care_purchase_entitlements WHERE id=
        (SELECT entitlement_id FROM home_care_service_requests WHERE id=$1::uuid)) ORDER BY item.display_order`,[id,user.societyId])).rows;
    const incomplete=definition.filter(item=>item.is_required&&!item.outcome);
    if(incomplete.length) throw new ApiError(400,`Complete required checklist items: ${incomplete.map(item=>item.label).join(', ')}`);
    const issueWithoutExplanation=definition.find(item=>['ISSUE_FOUND','NOT_ACCESSIBLE','NOT_APPLICABLE'].includes(item.outcome)&&!item.observation&&!item.notes);
    if(issueWithoutExplanation) throw new ApiError(400,`Add an observation for “${issueWithoutExplanation.label}”`);
    const evidenceMissing=await client.query(`SELECT item.label FROM home_care_service_checklist_items item
      WHERE item.society_id=$2::uuid AND item.service_id=(SELECT service_id FROM home_care_purchase_entitlements WHERE id=
        (SELECT entitlement_id FROM home_care_service_requests WHERE id=$1::uuid)) AND item.evidence_required
        AND NOT EXISTS (SELECT 1 FROM home_care_task_media media WHERE media.request_id=$1::uuid AND media.checklist_item_id=item.id AND media.deleted_at IS NULL)`,[id,user.societyId]);
    if(evidenceMissing.rowCount) throw new ApiError(400,`Upload required evidence for: ${evidenceMissing.rows.map(row=>row.label).join(', ')}`);
    const media=(await client.query(`SELECT id,checklist_item_id,original_name,mime_type,size_bytes,caption,uploaded_at FROM home_care_task_media WHERE request_id=$1::uuid AND deleted_at IS NULL ORDER BY uploaded_at`,[id])).rows;
    const assignmentHistory=(await client.query(`SELECT staff.first_name,staff.last_name,assignment.assigned_at,assignment.scheduled_visit_at,assignment.assignment_notes
      FROM home_care_service_request_assignments assignment JOIN staff ON staff.id=assignment.staff_id
      WHERE assignment.request_id=$1::uuid AND assignment.society_id=$2::uuid ORDER BY assignment.assigned_at`,[id,user.societyId])).rows;
    const snapshot={requestReference:current.reference,serviceName:current.service_name,packageName:current.package_name,
      checklist:definition,media,assignmentHistory,submittedBy:`${user.firstName||''} ${user.lastName||''}`.trim()};
    const revision=await client.query(`SELECT COALESCE(max(revision),0)::int+1 AS revision FROM home_care_inspection_reports WHERE request_id=$1::uuid`,[id]);
    const report=await client.query(`INSERT INTO home_care_inspection_reports
      (society_id,request_id,assignment_id,revision,summary,follow_up_actions,status,report_snapshot,submitted_by)
      VALUES ($1::uuid,$2::uuid,$3::uuid,$4::int,$5::text,$6::text,'SUBMITTED',$7::jsonb,$8::uuid)
      RETURNING id,revision,status,submitted_at`,[user.societyId,id,current.assignment_id,revision.rows[0].revision,summary,followUpActions,JSON.stringify(snapshot),user.id]);
    await client.query(`UPDATE home_care_service_requests SET status='WORK_SUBMITTED',updated_at=now(),
      status_history=status_history || jsonb_build_array(jsonb_build_object('previousStatus',$2::text,'status','WORK_SUBMITTED',
        'at',now(),'changedBy',$3::text,'reason','Staff submitted work for review')) WHERE id=$1::uuid`,[id,current.status,user.id]);
    await client.query(`INSERT INTO home_care_service_request_history(society_id,request_id,previous_status,new_status,reason,changed_by)
      VALUES($1::uuid,$2::uuid,$3::varchar,'WORK_SUBMITTED','Staff submitted work for review',$4::uuid)`,[user.societyId,id,current.status,user.id]);
    await client.query(`INSERT INTO home_care_staff_task_status_history(society_id,request_id,assignment_id,previous_status,new_status,reason,changed_by)
      VALUES($1::uuid,$2::uuid,$3::uuid,$4::varchar,'WORK_SUBMITTED','Report submitted for admin review',$5::uuid)`,[user.societyId,id,current.assignment_id,current.status,user.id]);
    await client.query(`INSERT INTO notifications(society_id,user_id,channel,notification_type,title,subject,message,data,reference_type,reference_id,priority,status,is_read,created_at,updated_at)
      SELECT DISTINCT $1::uuid,u.id,'IN_APP'::public.enum_notifications_channel,'OPERATIONAL'::public.enum_notifications_notification_type,'Home Care report submitted','Home Care report submitted',$2::text,$3::jsonb,
      'HOME_CARE_INSPECTION_REPORT',$4::uuid,'MEDIUM'::public.enum_notifications_priority,'PENDING'::public.enum_notifications_status,false,now(),now() FROM users u JOIN user_roles ur ON ur.user_id=u.id
      JOIN roles role ON role.id=ur.role_id AND role.status='ACTIVE' WHERE u.status='ACTIVE'
      AND role.code IN ('SOCIETY_ADMIN','SUPER_ADMIN','PRESIDENT_SECRETARY') AND (ur.society_id=$1::uuid OR (role.code='SUPER_ADMIN' AND ur.society_id IS NULL))`,
    [user.societyId,`Staff submitted a report for Home Care request ${current.reference}.`,JSON.stringify({requestId:id,reportId:report.rows[0].id}),report.rows[0].id]);
    await client.query('COMMIT');
    return report.rows[0];
  } catch(error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
};

const uploadMyHomeCareMedia = async (user,id,file,input={}) => {
  if(!isUuid(id)||!file?.buffer) throw new ApiError(400,'Choose a valid task and photo or video');
  const detectedMime=mediaStorage.detectMime(file.buffer,file.mimetype);
  if(!detectedMime) throw new ApiError(400,'The recorded file is empty or has an unsupported format. Please record the video again.');
  const caption=text(input.caption,500,'Caption');
  const client=await getClient();
  let storageKey;
  try {
    await client.query('BEGIN');
    const task=await client.query(`SELECT request.status,request.society_id,assignment.id AS assignment_id,entitlement.service_id
      FROM home_care_service_requests request JOIN home_care_service_request_assignments assignment
        ON assignment.request_id=request.id AND assignment.society_id=request.society_id AND assignment.is_active
      JOIN staff ON staff.id=assignment.staff_id JOIN users ON users.id=$3::uuid AND users.society_id=staff.society_id AND users.status='ACTIVE'
        AND (lower(users.email)=lower(staff.email) OR EXISTS(SELECT 1 FROM security_guards g WHERE g.staff_id=staff.id AND g.user_id=users.id AND g.status='ACTIVE'))
      JOIN home_care_purchase_entitlements entitlement ON entitlement.id=request.entitlement_id
      WHERE request.id=$1::uuid AND request.society_id=$2::uuid AND users.id=$3::uuid AND staff.status='ACTIVE'
      FOR UPDATE OF request,assignment`,[id,user.societyId,user.id]);
    if(!task.rowCount) throw new ApiError(404,'This Home Care task is not assigned to your staff profile');
    if(!['ACCEPTED_BY_STAFF','IN_PROGRESS','REWORK_REQUIRED'].includes(task.rows[0].status) && !(task.rows[0].status==='WORK_SUBMITTED' && await hasRejectedLatestReport(client,id))) throw new ApiError(409,'Accept this task before adding evidence');
    let checklistItemId=input.checklistItemId||null;
    if(checklistItemId){
      if(!isUuid(checklistItemId)) throw new ApiError(400,'Choose a valid checklist item');
      const item=await client.query(`SELECT id FROM home_care_service_checklist_items WHERE id=$1::uuid AND service_id=$2::uuid AND society_id=$3::uuid`,[checklistItemId,task.rows[0].service_id,user.societyId]);
      if(!item.rowCount) throw new ApiError(400,'The selected checklist item does not belong to this task');
    }
    storageKey=mediaStorage.save(file.buffer,detectedMime);
    const media=await client.query(`INSERT INTO home_care_task_media
      (society_id,request_id,assignment_id,checklist_item_id,storage_key,original_name,mime_type,size_bytes,caption,uploaded_by)
      VALUES($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::text,$6::text,$7::text,$8::bigint,$9::text,$10::uuid)
      RETURNING id,checklist_item_id,original_name,mime_type,size_bytes,caption,uploaded_at`,
    [user.societyId,id,task.rows[0].assignment_id,checklistItemId,storageKey,String(file.originalname||'evidence').slice(0,255),detectedMime,file.size,caption,user.id]);
    await client.query('COMMIT');
    return media.rows[0];
  } catch(error) {
    await client.query('ROLLBACK');
    if(storageKey){try{require('node:fs').unlinkSync(mediaStorage.fullPath(storageKey));}catch{}}
    throw error;
  } finally { client.release(); }
};

const resolveMyHomeCareMediaPath = async (user,mediaId) => {
  if(!isUuid(mediaId)) throw new ApiError(400,'Enter a valid media ID');
  const result=await query(`SELECT media.storage_key,media.mime_type,media.original_name FROM home_care_task_media media
    JOIN home_care_service_request_assignments assignment ON assignment.id=media.assignment_id AND assignment.is_active
    JOIN staff ON staff.id=assignment.staff_id JOIN users ON users.id=$3::uuid AND users.society_id=staff.society_id AND users.status='ACTIVE'
      AND (lower(users.email)=lower(staff.email) OR EXISTS(SELECT 1 FROM security_guards g WHERE g.staff_id=staff.id AND g.user_id=users.id AND g.status='ACTIVE'))
    WHERE media.id=$1::uuid AND media.society_id=$2::uuid AND users.id=$3::uuid AND staff.status='ACTIVE'`,[mediaId,user.societyId,user.id]);
  if(!result.rowCount) throw new ApiError(404,'Task media not found');
  return {...result.rows[0],path:mediaStorage.fullPath(result.rows[0].storage_key)};
};

const removeMyHomeCareMedia = async (user,requestId,mediaId) => {
  if(!isUuid(requestId)||!isUuid(mediaId)) throw new ApiError(400,'Choose valid task evidence');
  const client=await getClient();
  try {
    await client.query('BEGIN');
    const found=await client.query(`SELECT request.status,media.id,media.deleted_at
      FROM home_care_service_requests request
      JOIN home_care_service_request_assignments assignment ON assignment.request_id=request.id
        AND assignment.society_id=request.society_id AND assignment.is_active
      JOIN staff ON staff.id=assignment.staff_id AND staff.status='ACTIVE'
      JOIN users ON users.id=$4::uuid AND users.society_id=staff.society_id AND users.status='ACTIVE'
        AND (lower(users.email)=lower(staff.email) OR EXISTS(SELECT 1 FROM security_guards guard
          WHERE guard.staff_id=staff.id AND guard.user_id=users.id AND guard.status='ACTIVE'))
      JOIN home_care_task_media media ON media.request_id=request.id AND media.assignment_id=assignment.id
        AND media.society_id=request.society_id
      WHERE request.id=$1::uuid AND request.society_id=$2::uuid AND media.id=$3::uuid
      FOR UPDATE OF request,assignment,media`,[requestId,user.societyId,mediaId,user.id]);
    if(!found.rowCount) throw new ApiError(404,'Task evidence not found');
    const taskStatus=found.rows[0].status;
    const isRejected=taskStatus==='WORK_SUBMITTED'&&await hasRejectedLatestReport(client,requestId);
    if(!['ACCEPTED_BY_STAFF','IN_PROGRESS','REWORK_REQUIRED'].includes(taskStatus)&&!isRejected)
      throw new ApiError(409,'Evidence can only be removed while work is in progress or a report is rejected');
    if(!found.rows[0].deleted_at) await client.query(
      'UPDATE home_care_task_media SET deleted_at=now() WHERE id=$1::uuid AND society_id=$2::uuid',[mediaId,user.societyId]);
    await client.query('COMMIT');
    return {id:mediaId,deleted:true};
  } catch(error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
};

const listAdminInspectionReports = async (user) => {
  return (await query(`SELECT report.id,report.request_id,request.reference,report.revision,report.status,report.summary,
    report.follow_up_actions,report.submitted_at,report.review_reason,staff.first_name AS staff_first_name,
    staff.last_name AS staff_last_name,resident.first_name || ' ' || resident.last_name AS resident_name,
    service.name AS service_name,package.name AS package_name,report.report_snapshot
    FROM home_care_inspection_reports report JOIN home_care_service_requests request ON request.id=report.request_id
      AND request.society_id=report.society_id JOIN home_care_service_request_assignments assignment ON assignment.id=report.assignment_id
    JOIN staff ON staff.id=assignment.staff_id JOIN residents resident ON resident.id=request.resident_id
    JOIN home_care_purchase_entitlements entitlement ON entitlement.id=request.entitlement_id
    JOIN home_care_services service ON service.id=entitlement.service_id
    JOIN home_care_purchases purchase ON purchase.id=request.purchase_id JOIN home_care_packages package ON package.id=purchase.package_id
    WHERE report.society_id=$1::uuid ORDER BY report.submitted_at DESC`,[scope(user)])).rows;
};

const reviewInspectionReport = async (user,reportId,input={}) => {
  if(!isUuid(reportId)) throw new ApiError(400,'Enter a valid report ID');
  const decision=String(input.decision||'').toUpperCase();
  if(!['CORRECTIONS_REQUESTED','REJECTED','APPROVED'].includes(decision)) throw new ApiError(400,'Choose a valid report review decision');
  const reason=text(input.reason,2000,'Review reason',decision==='CORRECTIONS_REQUESTED'||decision==='REJECTED');
  const client=await getClient();
  try{
    await client.query('BEGIN');
    const report=await client.query(`SELECT id,request_id,status FROM home_care_inspection_reports
      WHERE id=$1::uuid AND society_id=$2::uuid FOR UPDATE`,[reportId,scope(user)]);
    if(!report.rowCount) throw new ApiError(404,'Inspection report not found');
    if(report.rows[0].status!=='SUBMITTED') throw new ApiError(409,'Only submitted reports can be reviewed');
    const updatedReport=await client.query(`UPDATE home_care_inspection_reports SET status=$2::varchar,reviewed_by=$3::uuid,reviewed_at=now(),review_reason=$4::text WHERE id=$1::uuid RETURNING *`,[reportId,decision,user.id,reason]);
    await client.query(`INSERT INTO home_care_report_review_history(society_id,report_id,decision,reason,reviewed_by)
      VALUES($1::uuid,$2::uuid,$3::varchar,$4::text,$5::uuid)`,[scope(user),reportId,decision,reason,user.id]);
    await client.query(`INSERT INTO notifications
      (society_id,user_id,channel,notification_type,title,subject,message,data,reference_type,reference_id,priority,status,is_read,created_at,updated_at)
      SELECT $1::uuid,users.id,'IN_APP'::public.enum_notifications_channel,'OPERATIONAL'::public.enum_notifications_notification_type,$2::text,$2::text,$3::text,$4::jsonb,
        'HOME_CARE_INSPECTION_REPORT',$5::uuid,'MEDIUM'::public.enum_notifications_priority,'PENDING'::public.enum_notifications_status,false,now(),now()
      FROM home_care_inspection_reports report JOIN home_care_service_request_assignments assignment ON assignment.id=report.assignment_id
      JOIN staff ON staff.id=assignment.staff_id
      LEFT JOIN security_guards guard_link ON guard_link.staff_id=staff.id AND guard_link.status='ACTIVE'
      JOIN users ON users.id=guard_link.user_id OR (lower(users.email)=lower(staff.email) AND users.society_id=staff.society_id)
      WHERE report.id=$5::uuid AND report.society_id=$1::uuid AND users.status='ACTIVE'`,
    [scope(user),`Home Care report ${decision.toLowerCase().replaceAll('_',' ')}`,reason||`Your inspection report was ${decision.toLowerCase().replaceAll('_',' ')}.`,JSON.stringify({reportId,decision,reason}),reportId]);
    if(['CORRECTIONS_REQUESTED','REJECTED'].includes(decision)){
      const request=await client.query('SELECT status FROM home_care_service_requests WHERE id=$1::uuid FOR UPDATE',[report.rows[0].request_id]);
      await client.query(`UPDATE home_care_service_requests SET status='REWORK_REQUIRED',updated_at=now(),
        status_history=status_history || jsonb_build_array(jsonb_build_object('previousStatus',$2::text,'status','REWORK_REQUIRED','at',now(),'changedBy',$3::text,'reason',$4::text)) WHERE id=$1::uuid`,[report.rows[0].request_id,request.rows[0].status,user.id,reason]);
      await client.query(`INSERT INTO home_care_service_request_history(society_id,request_id,previous_status,new_status,reason,changed_by)
        VALUES($1::uuid,$2::uuid,$3::varchar,'REWORK_REQUIRED',$4::text,$5::uuid)`,[scope(user),report.rows[0].request_id,request.rows[0].status,reason,user.id]);
      await client.query(`INSERT INTO home_care_staff_task_status_history(society_id,request_id,assignment_id,previous_status,new_status,reason,changed_by)
        SELECT $1::uuid,$2::uuid,$3::uuid,$4::varchar,'REWORK_REQUIRED',$5::text,$6::uuid`,[scope(user),report.rows[0].request_id,(await client.query('SELECT assignment_id FROM home_care_inspection_reports WHERE id=$1',[reportId])).rows[0].assignment_id,'WORK_SUBMITTED',reason,user.id]);
    }
    await client.query('COMMIT');
    return updatedReport.rows[0];
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
};

const publishInspectionReport = async (user,reportId) => {
  if(!isUuid(reportId)) throw new ApiError(400,'Enter a valid report ID');
  const client=await getClient();
  try{
    await client.query('BEGIN');
    const report=await client.query(`SELECT report.id,report.request_id,report.status,request.status AS request_status,
      request.resident_id,request.reference,COALESCE(resident.user_id,account.id) AS user_id FROM home_care_inspection_reports report
      JOIN home_care_service_requests request ON request.id=report.request_id AND request.society_id=report.society_id
      JOIN residents resident ON resident.id=request.resident_id
      LEFT JOIN users account ON account.society_id=resident.society_id AND lower(account.email)=lower(resident.email) AND account.status='ACTIVE'
      WHERE report.id=$1::uuid AND report.society_id=$2::uuid FOR UPDATE OF report,request`,[reportId,scope(user)]);
    if(!report.rowCount) throw new ApiError(404,'Inspection report not found');
    if(report.rows[0].status!=='APPROVED'||report.rows[0].request_status!=='WORK_SUBMITTED') throw new ApiError(409,'Approve the report before publishing it');
    const updatedReport=await client.query(`UPDATE home_care_inspection_reports SET status='PUBLISHED' WHERE id=$1::uuid RETURNING *`,[reportId]);
    await client.query(`UPDATE home_care_service_requests SET status='COMPLETED',updated_at=now(),
      status_history=status_history || jsonb_build_array(jsonb_build_object('previousStatus',$2::text,'status','COMPLETED','at',now(),'changedBy',$3::text,'reason','Report published')) WHERE id=$1::uuid`,[report.rows[0].request_id,report.rows[0].request_status,user.id]);
    await client.query(`INSERT INTO home_care_service_request_history(society_id,request_id,previous_status,new_status,reason,changed_by)
      VALUES($1::uuid,$2::uuid,$3::varchar,'COMPLETED','Approved report published to resident',$4::uuid)`,[scope(user),report.rows[0].request_id,report.rows[0].request_status,user.id]);
    await client.query(`INSERT INTO home_care_report_review_history(society_id,report_id,decision,reviewed_by)
      VALUES($1::uuid,$2::uuid,'PUBLISHED',$3::uuid)`,[scope(user),reportId,user.id]);
    if(report.rows[0].user_id){
      await client.query(`INSERT INTO notifications(society_id,user_id,channel,notification_type,title,subject,message,data,reference_type,reference_id,priority,status,is_read,created_at,updated_at)
        VALUES($1::uuid,$2::uuid,'IN_APP'::public.enum_notifications_channel,'OPERATIONAL'::public.enum_notifications_notification_type,'Home Care inspection report available','Home Care inspection report available',$3::text,$4::jsonb,'HOME_CARE_INSPECTION_REPORT',$5::uuid,'MEDIUM'::public.enum_notifications_priority,'PENDING'::public.enum_notifications_status,false,now(),now())`,
      [scope(user),report.rows[0].user_id,`The approved inspection report for request ${report.rows[0].reference} is available.`,JSON.stringify({requestId:report.rows[0].request_id,reportId}),reportId]);
    }
    await client.query('COMMIT');
    return updatedReport.rows[0];
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
};

const listResidentInspectionReports = async (user) => {
  const resident=await query(`SELECT id FROM residents WHERE society_id=$1::uuid AND
    (user_id=$2::uuid OR (user_id IS NULL AND lower(email)=lower($3))) LIMIT 1`,[scope(user),user.id,user.email]);
  if(!resident.rowCount) throw new ApiError(403,'Resident profile is not linked to this account');
  return (await query(`SELECT report.id,report.request_id,request.reference,report.revision,report.summary,report.follow_up_actions,
    report.report_snapshot,report.submitted_at,service.name AS service_name,package.name AS package_name
    FROM home_care_inspection_reports report JOIN home_care_service_requests request ON request.id=report.request_id
      AND request.society_id=report.society_id JOIN home_care_purchase_entitlements entitlement ON entitlement.id=request.entitlement_id
    JOIN home_care_services service ON service.id=entitlement.service_id JOIN home_care_purchases purchase ON purchase.id=request.purchase_id
    JOIN home_care_packages package ON package.id=purchase.package_id
    WHERE report.society_id=$1::uuid AND request.resident_id=$2::uuid AND report.status='PUBLISHED' ORDER BY report.submitted_at DESC`,[scope(user),resident.rows[0].id])).rows;
};

const resolveReportMediaPath = async (user,mediaId,{resident=false,admin=false}={}) => {
  if(!isUuid(mediaId)) throw new ApiError(400,'Enter a valid media ID');
  const result=resident?await query(`SELECT media.storage_key,media.mime_type,media.original_name FROM home_care_task_media media
    JOIN home_care_inspection_reports report ON report.request_id=media.request_id AND report.society_id=media.society_id AND report.status='PUBLISHED'
    JOIN home_care_service_requests request ON request.id=report.request_id JOIN residents ON residents.id=request.resident_id
    WHERE media.id=$1::uuid AND media.society_id=$2::uuid
      AND report.report_snapshot->'media' @> jsonb_build_array(jsonb_build_object('id',media.id::text))
      AND (residents.user_id=$3::uuid OR (residents.user_id IS NULL AND lower(residents.email)=lower($4))) LIMIT 1`,[mediaId,scope(user),user.id,user.email]):await query(`SELECT media.storage_key,media.mime_type,media.original_name FROM home_care_task_media media
    WHERE media.id=$1::uuid AND media.society_id=$2::uuid AND EXISTS(SELECT 1 FROM home_care_service_request_assignments assignment
      JOIN staff ON staff.id=assignment.staff_id
      WHERE assignment.id=media.assignment_id AND assignment.is_active AND (
        EXISTS(SELECT 1 FROM security_guards g WHERE g.staff_id=staff.id AND g.user_id=$3::uuid AND g.status='ACTIVE')
        OR EXISTS(SELECT 1 FROM users u WHERE u.id=$3::uuid AND u.society_id=staff.society_id AND u.status='ACTIVE' AND lower(u.email)=lower(staff.email)))
      )
    UNION ALL SELECT media.storage_key,media.mime_type,media.original_name FROM home_care_task_media media
    WHERE media.id=$1::uuid AND media.society_id=$2::uuid AND $4::boolean AND EXISTS(SELECT 1 FROM home_care_inspection_reports report
        WHERE report.request_id=media.request_id AND report.society_id=media.society_id
          AND report.report_snapshot->'media' @> jsonb_build_array(jsonb_build_object('id',media.id::text))) LIMIT 1`,[mediaId,scope(user),user.id,admin&&user.permissions?.includes('HOME_CARE_READ')||false]);
  if(!result.rowCount) throw new ApiError(404,'Private Home Care media not found');
  return {...result.rows[0],path:mediaStorage.fullPath(result.rows[0].storage_key)};
};

const updateMyAssignedServiceRequestStatus = async (user,id,input={}) => {
  if (!isUuid(id)) throw new ApiError(400,'Enter a valid Home Care request ID');
  const next=String(input.status||'').toUpperCase();
  if (!['ACCEPTED_BY_STAFF','IN_PROGRESS'].includes(next)) throw new ApiError(400,'Choose Accept or Start work');
  const reason=text(input.reason,1000,'Update note');
  const client=await getClient();
  try {
    await client.query('BEGIN');
    const current=await client.query(`SELECT r.status,a.id AS assignment_id,s.first_name,s.last_name FROM home_care_service_requests r
      JOIN home_care_service_request_assignments a ON a.request_id=r.id AND a.society_id=r.society_id AND a.is_active
      JOIN staff s ON s.id=a.staff_id
      WHERE r.id=$1::uuid AND r.society_id=$2::uuid AND s.status='ACTIVE' AND (
        EXISTS(SELECT 1 FROM security_guards g WHERE g.staff_id=s.id AND g.user_id=$3::uuid AND g.status='ACTIVE')
        OR EXISTS(SELECT 1 FROM users u WHERE u.id=$3::uuid AND u.society_id=s.society_id AND u.status='ACTIVE' AND lower(u.email)=lower(s.email)))
      FOR UPDATE OF r,a`,
    [id,user.societyId,user.id]);
    if (!current.rowCount) throw new ApiError(404,'This Home Care task is not assigned to your staff profile');
    const previous=current.rows[0].status;
    const allowed=next==='ACCEPTED_BY_STAFF'?previous==='ASSIGNED':previous==='ACCEPTED_BY_STAFF';
    if (!allowed) throw new ApiError(409,'This task cannot make that status transition');
    await client.query(`UPDATE home_care_service_requests SET status=$2::varchar,updated_at=now(),
      status_history=status_history || jsonb_build_array(jsonb_build_object('previousStatus',$3::text,'status',$2::text,
      'at',now(),'changedBy',$4::text,'reason',$5::text)) WHERE id=$1::uuid`, [id,next,previous,user.id,reason]);
    await client.query(`INSERT INTO home_care_service_request_history
      (society_id,request_id,previous_status,new_status,reason,changed_by)
      VALUES ($1::uuid,$2::uuid,$3::varchar,$4::varchar,$5::text,$6::uuid)`,
    [user.societyId,id,previous,next,reason,user.id]);
    await client.query(`INSERT INTO home_care_staff_task_status_history
      (society_id,request_id,assignment_id,previous_status,new_status,reason,changed_by)
      VALUES ($1::uuid,$2::uuid,$3::uuid,$4::varchar,$5::varchar,$6::text,$7::uuid)`,
    [user.societyId,id,current.rows[0].assignment_id,previous,next,reason,user.id]);
    const notificationTitle = next === 'ACCEPTED_BY_STAFF' ? 'Home Care task accepted' : 'Home Care work started';
    const assignedStaffName = `${current.rows[0].first_name || ''} ${current.rows[0].last_name || ''}`.trim() || 'Assigned staff';
    const notificationMessage = `${assignedStaffName} ${next === 'ACCEPTED_BY_STAFF' ? 'accepted' : 'started work on'} Home Care request ${id}.`;
    await client.query(`INSERT INTO notifications
      (society_id,user_id,channel,notification_type,title,subject,message,data,reference_type,reference_id,priority,status,is_read,created_at,updated_at)
      SELECT DISTINCT $1::uuid,recipient.user_id,'IN_APP'::public.enum_notifications_channel,'OPERATIONAL'::public.enum_notifications_notification_type,$2::text,$2::text,$3::text,$4::jsonb,
        'HOME_CARE_SERVICE_REQUEST',$5::uuid,'MEDIUM'::public.enum_notifications_priority,'PENDING'::public.enum_notifications_status,false,now(),now()
      FROM (SELECT r.user_id FROM residents r JOIN home_care_service_requests request ON request.resident_id=r.id
          WHERE request.id=$5::uuid AND request.society_id=$1::uuid AND r.user_id IS NOT NULL
        UNION SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles role ON role.id=ur.role_id
          WHERE u.status='ACTIVE' AND role.status='ACTIVE' AND role.code IN ('SOCIETY_ADMIN','SUPER_ADMIN','PRESIDENT_SECRETARY')
            AND (ur.society_id=$1::uuid OR (role.code='SUPER_ADMIN' AND ur.society_id IS NULL))) recipient
      WHERE recipient.user_id<>$6::uuid`,
    [user.societyId,notificationTitle,notificationMessage,JSON.stringify({requestId:id,status:next}),id,user.id]);
    await client.query('COMMIT');
    return getMyAssignedServiceRequests(user).then(rows=>rows.find(row=>row.id===id));
  } catch(error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
};

const requestFilters = (societyId, filters = {}) => {
  const values = [societyId];
  const where = ['r.society_id=$1'];
  const add = (value, condition) => { values.push(value); where.push(condition.replace('?', `$${values.length}`)); };
  const searchValue = (value) => `%${String(value).trim().slice(0,160)}%`;
  if (filters.requestId?.trim()) add(searchValue(filters.requestId), `(r.reference ILIKE ? OR r.id::text ILIKE ?)`);
  if (filters.requestId?.trim()) {
    const n = values.length;
    where[where.length - 1] = `(r.reference ILIKE $${n} OR r.id::text ILIKE $${n})`;
  }
  if (filters.resident?.trim()) add(searchValue(filters.resident), `(resident.first_name || ' ' || resident.last_name ILIKE ? OR resident.mobile ILIKE ? OR resident.email ILIKE ?)`);
  if (filters.resident?.trim()) {
    const n = values.length;
    where[where.length - 1] = `(resident.first_name || ' ' || resident.last_name ILIKE $${n} OR resident.mobile ILIKE $${n} OR resident.email ILIKE $${n})`;
  }
  if (filters.societyUnit?.trim()) add(searchValue(filters.societyUnit), `(society.name ILIKE ? OR tower.name ILIKE ? OR unit.unit_number ILIKE ?)`);
  if (filters.societyUnit?.trim()) {
    const n = values.length;
    where[where.length - 1] = `(society.name ILIKE $${n} OR tower.name ILIKE $${n} OR unit.unit_number ILIKE $${n})`;
  }
  if (filters.package?.trim()) add(searchValue(filters.package), `COALESCE(p.package_snapshot->>'name',package.name) ILIKE ?`);
  if (filters.service?.trim()) add(searchValue(filters.service), `service.name ILIKE ?`);
  if (filters.status?.trim()) {
    const status = String(filters.status).toUpperCase();
    if (!['PENDING','ACCEPTED','REJECTED','UNDER_REVIEW','ASSIGNED','ACCEPTED_BY_STAFF','IN_PROGRESS','WORK_SUBMITTED','REWORK_REQUIRED','COMPLETED','CANCELLED'].includes(status)) {
      throw new ApiError(400,'Choose a valid request status filter');
    }
    add(status,'r.status=?');
  }
  const validDate = (date) => /^\d{4}-\d{2}-\d{2}$/.test(String(date)) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().slice(0,10)===String(date);
  if (filters.fromDate) {
    if (!validDate(filters.fromDate)) throw new ApiError(400,'Enter a valid request start date');
    add(filters.fromDate,'r.created_at >= ?::date');
  }
  if (filters.toDate) {
    if (!validDate(filters.toDate)) throw new ApiError(400,'Enter a valid request end date');
    add(filters.toDate,"r.created_at < (?::date + interval '1 day')");
  }
  if (filters.fromDate && filters.toDate && filters.fromDate > filters.toDate) throw new ApiError(400,'Request start date must be on or before the end date');
  return { values, where };
};

const listServiceRequests = async (user, filters = {}) => {
  const societyId = scope(user);
  const { values, where } = requestFilters(societyId,filters);
  const page = Math.max(1,Math.min(100000,Number.parseInt(filters.page,10)||1));
  const pageSize = Math.max(10,Math.min(100,Number.parseInt(filters.pageSize,10)||20));
  const count = await query(`SELECT count(*)::int AS total FROM home_care_service_requests r
    JOIN residents resident ON resident.id=r.resident_id JOIN societies society ON society.id=r.society_id
    JOIN units unit ON unit.id=r.unit_id JOIN floors floor ON floor.id=unit.floor_id JOIN towers tower ON tower.id=floor.tower_id
    JOIN home_care_purchases p ON p.id=r.purchase_id AND p.society_id=r.society_id
    JOIN home_care_purchase_entitlements entitlement ON entitlement.id=r.entitlement_id
    JOIN home_care_services service ON service.id=entitlement.service_id
    JOIN home_care_packages package ON package.id=p.package_id AND package.society_id=p.society_id
    WHERE ${where.join(' AND ')}`,values);
  const total = Number(count.rows[0]?.total||0);
  const offset = (page-1)*pageSize;
  const rows = await query(`${requestSelect} WHERE ${where.join(' AND ')}
    ORDER BY r.created_at DESC,r.id DESC LIMIT $${values.length+1} OFFSET $${values.length+2}`,[...values,pageSize,offset]);
  return { rows:rows.rows,pagination:{page,pageSize,total,totalPages:Math.ceil(total/pageSize)} };
};

const getServiceRequest = async (user,id) => {
  if(!isUuid(id)) throw new ApiError(400,'Enter a valid Home Care request ID');
  const result = await query(`${requestSelect} WHERE r.society_id=$1 AND r.id=$2`,[scope(user),id]);
  if (!result.rowCount) throw new ApiError(404,'Home Care service request not found');
  return result.rows[0];
};

const getServiceRequestHistory = async (user,id) => {
  if(!isUuid(id)) throw new ApiError(400,'Enter a valid Home Care request ID');
  const societyId=scope(user);
  const exists=await query('SELECT 1 FROM home_care_service_requests WHERE id=$1 AND society_id=$2',[id,societyId]);
  if(!exists.rowCount) throw new ApiError(404,'Home Care service request not found');
  return (await query(`SELECT h.id,h.previous_status,h.new_status,h.reason,h.created_at,
      u.first_name,u.last_name FROM home_care_service_request_history h
      LEFT JOIN users u ON u.id=h.changed_by
      WHERE h.request_id=$1 AND h.society_id=$2 ORDER BY h.created_at ASC,h.id ASC`,[id,societyId])).rows;
};

const updateServiceRequestStatus = async (user,id,input={}) => {
  if(!isUuid(id)) throw new ApiError(400,'Enter a valid Home Care request ID');
  const societyId=scope(user);
  const next=String(input.status||'').toUpperCase();
  if(!['ACCEPTED','REJECTED'].includes(next)) throw new ApiError(400,'Choose Accepted or Rejected');
  const reason=String(input.rejectionReason||'').trim();
  if(next==='REJECTED'&&!reason) throw new ApiError(400,'Enter a reason before rejecting this request');
  if(reason.length>2000) throw new ApiError(400,'Rejection reason must be 2,000 characters or fewer');
  const client=await getClient();
  try {
    await client.query('BEGIN');
    const found=await client.query('SELECT id,status FROM home_care_service_requests WHERE id=$1::uuid AND society_id=$2::uuid FOR UPDATE',[id,societyId]);
    if(!found.rowCount) throw new ApiError(404,'Home Care service request not found');
    const previous=found.rows[0].status;
    if(previous!=='PENDING') throw new ApiError(409,'Only pending requests can be accepted or rejected');
    const rejectionReason=next==='REJECTED'?reason:null;
    const updated=await client.query(`UPDATE home_care_service_requests SET status=$3::varchar,rejection_reason=$4::text,
      status_history=status_history || jsonb_build_array(jsonb_build_object('previousStatus',$2::varchar,'status',$3::varchar,
      'at',now(),'changedBy',$5::uuid,'reason',$4::text)),updated_at=now()
      WHERE id=$1::uuid AND society_id=$6::uuid RETURNING id,status,rejection_reason,updated_at`,
    [id,previous,next,rejectionReason,user.id,societyId]);
    await client.query(`INSERT INTO home_care_service_request_history
      (society_id,request_id,previous_status,new_status,reason,changed_by)
      VALUES ($1::uuid,$2::uuid,$3::varchar,$4::varchar,$5::text,$6::uuid)`,[societyId,id,previous,next,rejectionReason,user.id]);
    await client.query('COMMIT');
    return await getServiceRequest(user,id);
  } catch(error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
};

module.exports={dashboard,listPackages,packageDetail,savePackage,changeStatus,listServices,createService,updateService,history,listServiceRequests,getServiceRequest,getServiceRequestHistory,updateServiceRequestStatus,listAssignableStaff,assignServiceRequest,getMyAssignedServiceRequests,updateMyAssignedServiceRequestStatus,getMyHomeCareTaskDetail,saveMyHomeCareChecklist,submitMyHomeCareReport,uploadMyHomeCareMedia,removeMyHomeCareMedia,resolveMyHomeCareMediaPath,listAdminInspectionReports,reviewInspectionReport,publishInspectionReport,listResidentInspectionReports,resolveReportMediaPath};
