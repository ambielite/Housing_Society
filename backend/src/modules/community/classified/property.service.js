const { query } = require('../../../config/db');
const ApiError = require('../../../common/ApiError');
const { resolveResident } = require('../../resident-context/residentUnitContext.service');
const { notifySocietyAdmins } = require('../../notifications/notification/adminActivityNotification');
const { notifyResidentUser, notifySocietyResidents } = require('../../notifications/notification/residentActivityNotification');
const CommunityClassified = require('./classified.model');
const { validateCreateClassified, validatePropertyListing } = require('./classified.validation');

const adminOnly = (user) => {
  if (!user?.societyId) throw new ApiError(403, 'Select a society to manage property inquiries');
  if (!(user.roles || []).some((role) => ['SOCIETY_ADMIN', 'SUPER_ADMIN', 'PRESIDENT_SECRETARY'].includes(role))) {
    throw new ApiError(403, 'Administrator access is required');
  }
  return user.societyId;
};
const residentContext = async (user) => {
  if (!(user?.roles || []).some((role) => ['RESIDENT_APP', 'RESIDENT'].includes(role))) throw new ApiError(403, 'Resident access is required');
  if (!user.societyId) throw new ApiError(403, 'Your account is not linked to a society');
  // Keep Community ownership resolution consistent with the resident dashboard.
  // Some existing resident accounts are linked by society email until their
  // user_id association is repaired; their admin-assigned owner-unit record is
  // still authoritative for property listing eligibility.
  const resident = await resolveResident(user);
  if (!resident) throw new ApiError(403, 'Your active Resident profile is not linked to this account');
  return resident;
};

const listOwnedUnits = async (user) => {
  if (!(user?.roles || []).some((role) => ['RESIDENT_APP', 'RESIDENT'].includes(role))) throw new ApiError(403, 'Resident access is required');
  if (!user?.societyId) throw new ApiError(403, 'Your account is not linked to a society');
  const normalizedPhone = String(user.phone || '').replace(/\D/g, '');
  const phoneSuffix = normalizedPhone.length >= 10 ? normalizedPhone.slice(-10) : null;
  const result = await query(
    `WITH matching_residents AS (
       SELECT r.id
         FROM residents r
        WHERE r.society_id = $1 AND r.status = 'ACTIVE'
          AND (
            r.user_id = $2
            OR ($3::text IS NOT NULL AND lower(r.email) = lower($3))
            OR ($4::text IS NOT NULL AND (
              right(regexp_replace(COALESCE(r.mobile, ''), '\\D', '', 'g'), 10) = $4
              OR right(regexp_replace(COALESCE(r.alternate_mobile, ''), '\\D', '', 'g'), 10) = $4
            ))
          )
     ), eligible_units AS (
       SELECT mr.id AS resident_id, ou.unit_id
         FROM matching_residents mr
         JOIN owner_units ou ON ou.owner_id = mr.id AND ou.society_id = $1
        WHERE ou.status = 'ACTIVE' AND ou.effective_from <= CURRENT_DATE
          AND (ou.effective_to IS NULL OR ou.effective_to >= CURRENT_DATE)
       UNION ALL
       SELECT mr.id AS resident_id, o.unit_id
         FROM matching_residents mr
         JOIN occupancies o ON o.resident_id = mr.id AND o.society_id = $1
        WHERE o.occupancy_type = 'OWNER' AND o.is_current = true
          AND o.start_date <= CURRENT_DATE AND (o.end_date IS NULL OR o.end_date >= CURRENT_DATE)
     )
     SELECT DISTINCT eligible.resident_id, u.id AS unit_id, u.unit_number,
            t.id AS tower_id, t.name AS tower_name, u.bhk, u.carpet_area
       FROM eligible_units eligible
       -- Unit rows are scoped through their floor and tower; legacy unit rows
       -- can have a NULL society_id even when their tower belongs to this society.
       JOIN units u ON u.id = eligible.unit_id
       JOIN floors f ON f.id = u.floor_id
       JOIN towers t ON t.id = f.tower_id AND t.society_id = $1
      ORDER BY t.name, u.unit_number`,
    [user.societyId, user.id, user.email || null, phoneSuffix],
  );
  const owners = new Set(result.rows.map((unit) => unit.resident_id));
  if (owners.size > 1) {
    throw new ApiError(409, 'More than one resident profile linked to your account has an active owner flat. Ask the administrator to correct the resident account link.');
  }
  return result.rows.map(({ resident_id, ...unit }) => unit);
};

const createResidentProperty = async (user,input={}) => {
  const resident=await residentContext(user);
  if(!user.societyId)throw new ApiError(403,'Your account is not linked to a society');
  const units=await listOwnedUnits(user);
  const unit=units.find((item)=>item.unit_id===input.unitId);
  if(!unit)throw new ApiError(403,'Select a flat that is registered to you as an owner');
  const category=String(input.listingType||'').toUpperCase()==='RENT'?'FOR_RENT':String(input.listingType||'').toUpperCase()==='SALE'?'FOR_SALE':String(input.category||'').toUpperCase();
  if (category === 'FOR_RENT') {
    const existingRental = await query(
      `SELECT id, status
         FROM community_classifieds
        WHERE society_id = $1 AND unit_id = $2 AND is_property_listing = true
          AND category = 'FOR_RENT'
          AND status NOT IN ('REJECTED', 'WITHDRAWN')
        LIMIT 1`,
      [user.societyId, unit.unit_id],
    );
    if (existingRental.rowCount) {
      throw new ApiError(409, 'This flat already has a rent listing under review or currently active. You cannot submit another rent request until the existing listing is rejected or withdrawn.');
    }
  }
  const listing={
    societyId:user.societyId,sellerId:user.id,title:String(input.title||'').trim(),description:String(input.description||'').trim(),category,
    isPropertyListing:true,propertyType:String(input.propertyType||'').toUpperCase(),towerId:unit.tower_id,unitId:unit.unit_id,
    towerName:unit.tower_name,unitNumber:unit.unit_number,bhk:input.bhk||unit.bhk||null,carpetArea:input.carpetArea??unit.carpet_area??null,
    furnishingStatus:input.furnishingStatus||null,monthlyRent:category==='FOR_RENT'?input.monthlyRent??null:null,
    salePrice:category==='FOR_SALE'?input.salePrice??null:null,securityDeposit:category==='FOR_RENT'?input.securityDeposit??null:null,
    availabilityDate:input.availabilityDate||null,ownerAuthorizationStatus:'PENDING',contactPreference:'IN_APP',
    images:Array.isArray(input.images)?input.images:[],amenities:Array.isArray(input.amenities)?input.amenities:[],
    additionalTerms:input.additionalTerms||null,isNegotiable:input.isNegotiable===true,
    status:'PENDING_APPROVAL',
  };
  try { validateCreateClassified(listing); validatePropertyListing(listing); }
  catch(error){throw new ApiError(400,error.message);}
  const created=await CommunityClassified.create(listing);
  await query('INSERT INTO community_classified_history(classified_id,previous_status,new_status,changed_by) VALUES($1,NULL,$2,$3)',[created.id,'PENDING_APPROVAL',user.id]);
  await notifySocietyAdmins({societyId:user.societyId,title:'Property listing submitted for approval',message:`${resident.display_name||'A resident'} submitted a property listing for review.`,referenceType:'COMMUNITY_CLASSIFIED',referenceId:created.id,data:{classifiedId:created.id}});
  return created;
};

const listMyProperties = async (user) => {
  await residentContext(user);
  const result=await query(`SELECT id,unit_id,title,description,category,status,property_type,tower_name,unit_number,bhk,carpet_area,furnishing_status,monthly_rent,sale_price,security_deposit,availability_date,owner_authorization_status,moderation_note,created_at,updated_at FROM community_classifieds WHERE society_id=$1 AND seller_id=$2 AND is_property_listing=true ORDER BY created_at DESC`,[user.societyId,user.id]);
  return result.rows;
};

const listPublicProperties = async (user, filters = {}) => {
  if (!user?.societyId) throw new ApiError(403, 'Your account is not linked to a society');
  const values = [user.societyId];
  // Admin approval or publication makes the listing visible to residents of
  // this society. APPROVED is included for listings approved under the older
  // separate approve/publish workflow.
  const clauses = ["c.society_id=$1", "c.is_property_listing=true", "c.status IN ('APPROVED','PUBLISHED')", "c.owner_authorization_status='VERIFIED'"];
  const add = (sql, value) => { values.push(value); clauses.push(sql.replace('?', `$${values.length}`)); };
  if (filters.type === 'RENT') clauses.push("c.category='FOR_RENT'");
  if (filters.type === 'SALE') clauses.push("c.category='FOR_SALE'");
  if (filters.bhk) add('c.bhk=?', String(filters.bhk).trim());
  if (filters.furnishing) add('c.furnishing_status=?', String(filters.furnishing).trim().toUpperCase());
  const priceColumn = filters.type === 'RENT' ? 'c.monthly_rent' : 'c.sale_price';
  if (filters.minPrice !== undefined && filters.minPrice !== '') {
    const amount = Number(filters.minPrice); if (!Number.isFinite(amount) || amount < 0) throw new ApiError(400,'Minimum price must be a non-negative number');
    values.push(amount); clauses.push(`${priceColumn} >= $${values.length}`);
  }
  if (filters.maxPrice !== undefined && filters.maxPrice !== '') {
    const amount = Number(filters.maxPrice); if (!Number.isFinite(amount) || amount < 0) throw new ApiError(400,'Maximum price must be a non-negative number');
    values.push(amount); clauses.push(`${priceColumn} <= $${values.length}`);
  }
  if (filters.minPrice !== undefined && filters.minPrice !== '' && filters.maxPrice !== undefined && filters.maxPrice !== '' && Number(filters.minPrice) > Number(filters.maxPrice)) throw new ApiError(400,'Maximum price must be greater than or equal to minimum price');
  if (filters.availableFrom) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(filters.availableFrom))) throw new ApiError(400,'Availability filter must use YYYY-MM-DD');
    values.push(filters.availableFrom); clauses.push(`c.availability_date <= $${values.length}::date`);
  }
  if (filters.search) {
    const term = `%${String(filters.search).trim()}%`;
    values.push(term, term, term, term);
    const n = values.length;
    clauses.push(`(c.title ILIKE $${n - 3} OR c.description ILIKE $${n - 2} OR COALESCE(t.name,c.tower_name) ILIKE $${n - 1} OR c.property_type ILIKE $${n})`);
  }
  const result = await query(
    `SELECT c.id,c.title,c.description,c.category,c.images,c.is_negotiable,c.property_type,c.bhk,
            c.carpet_area,c.furnishing_status,c.monthly_rent,c.sale_price,c.security_deposit,
            c.availability_date,c.contact_preference,c.amenities,c.additional_terms,c.created_at,
            COALESCE(NULLIF(owner.display_name,''), NULLIF(concat_ws(' ',owner.first_name,owner.last_name),''), NULLIF(concat_ws(' ',owner_user.first_name,owner_user.last_name),'')) AS owner_name,
            COALESCE(NULLIF(owner.mobile,''), NULLIF(owner_user.phone,'')) AS owner_mobile,
            COALESCE(t.name,c.tower_name) AS tower_name,COALESCE(u.unit_number,c.unit_number) AS unit_number
       FROM community_classifieds c
       LEFT JOIN towers t ON t.id=c.tower_id AND t.society_id=c.society_id
       LEFT JOIN units u ON u.id=c.unit_id
       LEFT JOIN LATERAL (
         SELECT r.id,r.user_id,r.display_name,r.first_name,r.last_name,r.mobile
           FROM residents r
          WHERE r.society_id=c.society_id AND (r.user_id=c.seller_id OR r.id=c.seller_id)
          ORDER BY CASE WHEN r.id=c.seller_id THEN 0 ELSE 1 END, r.created_at DESC
          LIMIT 1
       ) owner ON true
       LEFT JOIN users owner_user ON owner_user.id=COALESCE(owner.user_id,c.seller_id)
                                  AND owner_user.society_id=c.society_id
      WHERE ${clauses.join(' AND ')} ORDER BY c.created_at DESC`, values,
  );
  return result.rows;
};

const getPublicProperty = async (user, id) => {
  const items = await listPublicProperties(user);
  const property = items.find((row) => row.id === id);
  if (!property) throw new ApiError(404, 'Property listing not found or is no longer available');
  return property;
};

const submitInquiry = async (user, listingId, input = {}) => {
  const resident = await residentContext(user);
  if (input.consentGiven !== true) throw new ApiError(400, 'Consent is required before sharing your contact details');
  const property = await getPublicProperty(user, listingId);
  const consentText = 'I agree to share my name and the contact details necessary for this property inquiry with the owner or authorized agent so they can contact me regarding this property.';
  const message = input.message == null ? null : String(input.message).trim();
  if (message && message.length > 2000) throw new ApiError(400, 'Inquiry message must be 2,000 characters or fewer');
  const result = await query(
    `INSERT INTO property_inquiries
       (classified_id,society_id,resident_id,user_id,message,requested_visit,consent_given,consent_text_version,consent_text,consent_timestamp,assigned_user_id)
     VALUES ($1,$2,$3,$4,$5,$6,true,'property-inquiry-v1',$7,now(),
       (SELECT CASE WHEN EXISTS(SELECT 1 FROM users u WHERE u.id=COALESCE((SELECT r.user_id FROM residents r WHERE r.society_id=c.society_id AND (r.id=c.seller_id OR r.user_id=c.seller_id) AND r.user_id IS NOT NULL LIMIT 1),c.seller_id) AND u.society_id=c.society_id AND u.status='ACTIVE') THEN COALESCE((SELECT r.user_id FROM residents r WHERE r.society_id=c.society_id AND (r.id=c.seller_id OR r.user_id=c.seller_id) AND r.user_id IS NOT NULL LIMIT 1),c.seller_id) END FROM community_classifieds c WHERE c.id=$1 AND c.society_id=$2))
     ON CONFLICT (classified_id,user_id) WHERE status NOT IN ('CANCELLED','CLOSED_LOST') DO NOTHING
     RETURNING id,status,created_at`,
    [listingId, user.societyId, resident.id, user.id, message || null, input.requestVisit === true, consentText],
  );
  if (!result.rowCount) throw new ApiError(409, 'You already have an open inquiry for this property');
  const inquiry = result.rows[0];
  await notifySocietyAdmins({ societyId: user.societyId, title: 'New property inquiry', message: `A resident submitted an inquiry for ${property.title}.`, referenceType: 'PROPERTY_INQUIRY', referenceId: inquiry.id, data: { inquiryId: inquiry.id, classifiedId: listingId } });
  return inquiry;
};

const listMyInquiries = async (user) => {
  await residentContext(user);
  const result = await query(
    `SELECT i.id,i.status,i.message,i.requested_visit,i.consent_timestamp,i.created_at,i.updated_at,
            c.id AS classified_id,c.title,c.category,c.property_type,c.images,c.monthly_rent,c.sale_price,c.availability_date
       FROM property_inquiries i JOIN community_classifieds c ON c.id=i.classified_id AND c.society_id=i.society_id
      WHERE i.society_id=$1 AND i.user_id=$2 ORDER BY i.created_at DESC`, [user.societyId,user.id]);
  return result.rows;
};

const cancelInquiry = async (user, id) => {
  await residentContext(user);
  const result = await query(
    `UPDATE property_inquiries SET status='CANCELLED',last_updated_by=$3,updated_at=now()
      WHERE id=$1 AND society_id=$2 AND user_id=$3 AND status IN ('NEW','CONTACTED') RETURNING id,status`,
    [id,user.societyId,user.id]);
  if (!result.rowCount) throw new ApiError(404, 'Inquiry not found or can no longer be cancelled');
  return result.rows[0];
};

const reportProperty = async (user, listingId, input = {}) => {
  const resident = await residentContext(user);
  await getPublicProperty(user, listingId);
  const reason = String(input.reason || '').trim();
  if (!reason || reason.length > 80) throw new ApiError(400, 'Choose a report reason (80 characters maximum)');
  const result = await query(
    `INSERT INTO property_listing_reports(classified_id,society_id,resident_id,user_id,reason,details)
     VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT (classified_id,user_id) WHERE status='OPEN' DO NOTHING RETURNING id,status,created_at`,
    [listingId,user.societyId,resident.id,user.id,reason,input.details ? String(input.details).slice(0,2000) : null]);
  if (!result.rowCount) throw new ApiError(409,'You already reported this property and its report is awaiting review');
  await notifySocietyAdmins({ societyId:user.societyId,title:'Property listing reported',message:'A resident reported a property listing for review.',referenceType:'PROPERTY_REPORT',referenceId:result.rows[0].id,data:{reportId:result.rows[0].id,classifiedId:listingId} });
  return result.rows[0];
};

const listLeads = async (user, filters = {}) => {
  const societyId = adminOnly(user);
  const values = [societyId]; const clauses = ['i.society_id=$1'];
  if (filters.status) { values.push(String(filters.status).toUpperCase()); clauses.push(`i.status=$${values.length}`); }
  if (filters.category && ['FOR_RENT','FOR_SALE'].includes(String(filters.category).toUpperCase())) { values.push(String(filters.category).toUpperCase()); clauses.push(`c.category=$${values.length}`); }
  if (filters.listingId) { values.push(filters.listingId); clauses.push(`c.id=$${values.length}`); }
  const result = await query(
    `SELECT i.id,i.status,i.message,i.requested_visit,i.consent_given,i.consent_timestamp,i.created_at,i.updated_at,i.follow_up_notes,i.assigned_user_id,
            c.id AS classified_id,c.title,c.category,c.seller_id,
            interested.display_name AS interested_name,interested.mobile AS interested_mobile,interested.email AS interested_email,
            owner.display_name AS owner_name,owner.mobile AS owner_mobile,owner.email AS owner_email
       FROM property_inquiries i JOIN community_classifieds c ON c.id=i.classified_id AND c.society_id=i.society_id
       JOIN residents interested ON interested.id=i.resident_id AND interested.society_id=i.society_id
       LEFT JOIN residents owner ON owner.society_id=c.society_id AND (owner.user_id=c.seller_id OR owner.id=c.seller_id)
      WHERE ${clauses.join(' AND ')} ORDER BY i.created_at DESC`, values);
  return result.rows;
};

const listPropertyReports = async (user, filters = {}) => {
  const societyId = adminOnly(user); const values=[societyId]; const clauses=['r.society_id=$1'];
  if (filters.status) { values.push(String(filters.status).toUpperCase()); clauses.push(`r.status=$${values.length}`); }
  const result=await query(`SELECT r.id,r.reason,r.details,r.status,r.created_at,r.reviewed_at,c.id AS classified_id,c.title,c.category FROM property_listing_reports r JOIN community_classifieds c ON c.id=r.classified_id AND c.society_id=r.society_id WHERE ${clauses.join(' AND ')} ORDER BY r.created_at DESC`,values);
  return result.rows;
};

const listingHistory = async (user,id) => {
  const societyId=adminOnly(user);
  const result=await query('SELECT h.* FROM community_classified_history h JOIN community_classifieds c ON c.id=h.classified_id WHERE h.classified_id=$1 AND c.society_id=$2 ORDER BY h.changed_at ASC',[id,societyId]);
  const exists=await query('SELECT 1 FROM community_classifieds WHERE id=$1 AND society_id=$2 AND is_property_listing=true',[id,societyId]);
  if(!exists.rowCount)throw new ApiError(404,'Property listing not found');
  return result.rows;
};

const reviewPropertyReport = async (user,id,status) => {
  const societyId=adminOnly(user); const next=String(status||'').toUpperCase();
  if (!['REVIEWED','DISMISSED'].includes(next)) throw new ApiError(400,'Choose Reviewed or Dismissed');
  const result=await query('UPDATE property_listing_reports SET status=$3,reviewed_by=$4,reviewed_at=now() WHERE id=$1 AND society_id=$2 RETURNING id,status,reviewed_at',[id,societyId,next,user.id]);
  if(!result.rowCount)throw new ApiError(404,'Property listing report not found');
  return result.rows[0];
};

const inquiryHistory = async (user, id) => {
  const societyId = adminOnly(user);
  const result = await query('SELECT h.* FROM property_inquiry_history h JOIN property_inquiries i ON i.id=h.inquiry_id WHERE i.id=$1 AND i.society_id=$2 ORDER BY h.changed_at ASC',[id,societyId]);
  const exists = await query('SELECT 1 FROM property_inquiries WHERE id=$1 AND society_id=$2',[id,societyId]);
  if (!exists.rowCount) throw new ApiError(404,'Property inquiry not found');
  return result.rows;
};

const updateInquiry = async (user, id, input = {}) => {
  const societyId = adminOnly(user);
  const status = String(input.status || '').toUpperCase();
  const statuses = new Set(['NEW','CONTACTED','VISIT_SCHEDULED','NEGOTIATION','CONVERTED','CLOSED_LOST','CANCELLED']);
  if (!statuses.has(status)) throw new ApiError(400,'Choose a valid inquiry status');
  const client = await require('../../../config/db').getClient();
  let updated;
  try {
    await client.query('BEGIN');
    const current = await client.query('SELECT * FROM property_inquiries WHERE id=$1 AND society_id=$2 FOR UPDATE',[id,societyId]);
    if (!current.rowCount) throw new ApiError(404,'Property inquiry not found');
    const previous = current.rows[0].status;
    const transitions = {
      NEW: ['CONTACTED','CANCELLED','CLOSED_LOST'],
      CONTACTED: ['VISIT_SCHEDULED','NEGOTIATION','CLOSED_LOST','CANCELLED'],
      VISIT_SCHEDULED: ['CONTACTED','NEGOTIATION','CLOSED_LOST','CANCELLED'],
      NEGOTIATION: ['CONVERTED','CLOSED_LOST'],
      CONVERTED: [], CLOSED_LOST: [], CANCELLED: [],
    };
    if (status !== previous && !transitions[previous]?.includes(status)) throw new ApiError(409,`Inquiry cannot move from ${previous} to ${status}`);
    const notes = input.followUpNotes == null ? current.rows[0].follow_up_notes : String(input.followUpNotes).trim().slice(0,4000) || null;
    const assigned = input.assignedUserId === undefined ? current.rows[0].assigned_user_id : input.assignedUserId || null;
    if (assigned) {
      const owner = await client.query('SELECT COALESCE((SELECT r.user_id FROM residents r WHERE r.society_id=c.society_id AND (r.id=c.seller_id OR r.user_id=c.seller_id) AND r.user_id IS NOT NULL LIMIT 1),c.seller_id) AS owner_user_id FROM property_inquiries i JOIN community_classifieds c ON c.id=i.classified_id AND c.society_id=i.society_id WHERE i.id=$1 AND i.society_id=$2',[id,societyId]);
      if (!owner.rowCount || owner.rows[0].owner_user_id !== assigned) throw new ApiError(400,'A lead can only be assigned to its listed owner or authorized agent');
      const sameSociety = await client.query('SELECT 1 FROM users WHERE id=$1 AND society_id=$2 AND status=\'ACTIVE\'',[assigned,societyId]);
      if (!sameSociety.rowCount) throw new ApiError(400,'The listed owner must have an active account in this society');
    }
    updated = (await client.query('UPDATE property_inquiries SET status=$3,follow_up_notes=$4,assigned_user_id=$5,last_updated_by=$6,updated_at=now() WHERE id=$1 AND society_id=$2 RETURNING id,status,updated_at',[id,societyId,status,notes,assigned,user.id])).rows[0];
    await client.query('INSERT INTO property_inquiry_history(inquiry_id,previous_status,new_status,note,changed_by) VALUES($1,$2,$3,$4,$5)',[id,previous,status,notes,user.id]);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  const resident = await query('SELECT i.user_id,i.society_id,c.title FROM property_inquiries i JOIN community_classifieds c ON c.id=i.classified_id WHERE i.id=$1',[id]);
  if (resident.rowCount) await notifyResidentUser({ societyId,userId:resident.rows[0].user_id,title:'Property inquiry updated',message:`Your inquiry for ${resident.rows[0].title} is now ${status.toLowerCase().replaceAll('_',' ')}.`,referenceType:'PROPERTY_INQUIRY',referenceId:id,data:{inquiryId:id,status} });
  return updated;
};

module.exports = { listOwnedUnits, createResidentProperty, listMyProperties, listPublicProperties, getPublicProperty, submitInquiry, listMyInquiries, cancelInquiry, reportProperty, listLeads, listPropertyReports, reviewPropertyReport, listingHistory, inquiryHistory, updateInquiry };
