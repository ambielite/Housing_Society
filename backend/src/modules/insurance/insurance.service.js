const { query, getClient } = require('../../config/db');
const ApiError = require('../../common/ApiError');
const { resolveResident } = require('../resident-context/residentUnitContext.service');
const { notifySocietyResidents, notifyResidentUser } = require('../notifications/notification/residentActivityNotification');

const CATEGORIES = new Set(['HOME', 'HOUSEHOLD_CONTENTS', 'PERSONAL_ACCIDENT', 'HEALTH', 'OTHER']);
const statuses = new Set(['DRAFT', 'PUBLISHED', 'PAUSED', 'EXPIRED', 'ARCHIVED']);
const consentVersion = 'insurance-contact-v1';
const text = (value, max, label, required = false) => {
  const result = value == null ? '' : String(value).trim();
  if (required && !result) throw new ApiError(400, `${label} is required`);
  if (result.length > max) throw new ApiError(400, `${label} must be ${max} characters or fewer`);
  return result || null;
};
const businessPhone = (value) => {
  const phone = text(value, 32, 'Business phone');
  if (phone && !/^\d{10}$/.test(phone)) {
    throw new ApiError(400, 'Business phone must contain exactly 10 digits');
  }
  return phone;
};
const date = (value, label) => {
  const result = new Date(value);
  if (!value || Number.isNaN(result.getTime())) throw new ApiError(400, `Enter a valid ${label}`);
  return result.toISOString();
};
const adminScope = (user) => {
  if (!user?.societyId) throw new ApiError(403, 'Select a society to manage insurance offers');
  return user.societyId;
};

const listPartners = async (user, filters = {}) => {
  const values = [adminScope(user)];
  const terms = ['p.society_id = $1'];
  if (filters.search) { values.push(`%${String(filters.search).trim()}%`); terms.push(`(p.name ILIKE $${values.length} OR p.official_email ILIKE $${values.length})`); }
  if (filters.active === 'true' || filters.active === 'false') { values.push(filters.active === 'true'); terms.push(`p.is_active = $${values.length}`); }
  const result = await query(
    `SELECT p.*, count(DISTINCT o.id)::int AS offer_count,
            count(DISTINCT r.id)::int AS referral_count
       FROM insurance_partners p
       LEFT JOIN insurance_offers o ON o.partner_id = p.id AND o.society_id = p.society_id
       LEFT JOIN insurance_referrals r ON r.partner_id = p.id AND r.society_id = p.society_id
      WHERE ${terms.join(' AND ')} GROUP BY p.id ORDER BY p.created_at DESC`, values,
  );
  return result.rows;
};

const createPartner = async (user, input) => {
  const societyId = adminScope(user);
  const name = text(input.name, 200, 'Partner name', true);
  const partnerType = String(input.partnerType || '').toUpperCase();
  if (!['INSURER', 'BROKER'].includes(partnerType)) throw new ApiError(400, 'Choose INSURER or BROKER as partner type');
  const email = text(input.officialEmail, 255, 'Business email');
  if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new ApiError(400, 'Enter a valid business email');
  const website = text(input.website, 1000, 'Website');
  const logo = text(input.providerLogoUrl, 1000, 'Provider logo URL');
  for (const [value,label] of [[website,'Website'],[logo,'Provider logo URL']]) if(value && !/^https:\/\//i.test(value)) throw new ApiError(400, `${label} must use HTTPS`);
  const categories = Array.isArray(input.categories) ? [...new Set(input.categories.map((x) => String(x).toUpperCase()))] : [];
  if (categories.some((x) => !CATEGORIES.has(x))) throw new ApiError(400, 'Choose valid insurance categories');
  const result = await query(
    `INSERT INTO insurance_partners
       (society_id, name, partner_type, contact_person_name, official_email, official_phone,
        website, provider_logo_url, categories, verification_status, is_active, disclosure_text, commission_disclosure,
        created_by, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'PENDING',true,$10,$11,$12,now(),now()) RETURNING *`,
    [societyId, name, partnerType, text(input.contactPersonName, 160, 'Contact name'), email,
      businessPhone(input.officialPhone), website, logo, categories,
      text(input.disclosureText, 3000, 'Partnership disclosure') || '',
      text(input.commissionDisclosure, 2000, 'Commission disclosure'), user.id],
  );
  return result.rows[0];
};

const updatePartner = async (user, id, input) => {
  const societyId = adminScope(user);
  const current = await query('SELECT * FROM insurance_partners WHERE id=$1 AND society_id=$2', [id, societyId]);
  if (!current.rows[0]) throw new ApiError(404, 'Insurance partner not found');
  const old = current.rows[0];
  const name = input.name == null ? old.name : text(input.name, 200, 'Partner name', true);
  const type = input.partnerType == null ? old.partner_type : String(input.partnerType).toUpperCase();
  const verification = input.verificationStatus == null ? old.verification_status : String(input.verificationStatus).toUpperCase();
  if (!['INSURER', 'BROKER'].includes(type) || !['PENDING', 'VERIFIED', 'REJECTED'].includes(verification)) throw new ApiError(400, 'Partner type or verification status is invalid');
  const email = text(input.officialEmail ?? old.official_email, 255, 'Business email');
  if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new ApiError(400, 'Enter a valid business email');
  const website = text(input.website ?? old.website, 1000, 'Website');
  const logo = text(input.providerLogoUrl ?? old.provider_logo_url, 1000, 'Provider logo URL');
  for (const [value,label] of [[website,'Website'],[logo,'Provider logo URL']]) if(value && !/^https:\/\//i.test(value)) throw new ApiError(400, `${label} must use HTTPS`);
  const categories = input.categories == null ? old.categories : [...new Set(input.categories.map((x) => String(x).toUpperCase()))];
  if (categories.some((x) => !CATEGORIES.has(x))) throw new ApiError(400, 'Choose valid insurance categories');
  const result = await query(
    `UPDATE insurance_partners SET name=$3, partner_type=$4, contact_person_name=$5,
      official_email=$6, official_phone=$7, website=$8, provider_logo_url=$9, categories=$10, verification_status=$11,
      is_active=$12, disclosure_text=$13, commission_disclosure=$14, updated_at=now()
     WHERE id=$1 AND society_id=$2 RETURNING *`,
    [id, societyId, name, type, text(input.contactPersonName ?? old.contact_person_name, 160, 'Contact name'),
      email,
      businessPhone(input.officialPhone ?? old.official_phone),
      website, logo, categories, verification,
      input.isActive == null ? old.is_active : Boolean(input.isActive),
      text(input.disclosureText ?? old.disclosure_text, 3000, 'Partnership disclosure') || '',
      text(input.commissionDisclosure ?? old.commission_disclosure, 2000, 'Commission disclosure')],
  );
  if (!result.rows[0].is_active) await query("UPDATE insurance_offers SET status='PAUSED',updated_at=now() WHERE partner_id=$1 AND society_id=$2 AND status='PUBLISHED'",[id,societyId]);
  return result.rows[0];
};

const listOffers = async (user, { resident = false, search = '', status = '' } = {}) => {
  const societyId = adminScope(user);
  if (!resident) await query("UPDATE insurance_offers SET status='EXPIRED',updated_at=now() WHERE society_id=$1 AND status='PUBLISHED' AND expiry_date<=now()",[societyId]);
  const values = [societyId];
  const terms = ['o.society_id=$1'];
  if (resident) terms.push("o.status='PUBLISHED'", 'p.is_active=true', "p.verification_status='VERIFIED'", 'o.start_date <= now()', 'o.expiry_date > now()');
  else if (status && statuses.has(String(status).toUpperCase())) { values.push(String(status).toUpperCase()); terms.push(`o.status=$${values.length}`); }
  if (search) { values.push(`%${String(search).trim()}%`); terms.push(`(o.title ILIKE $${values.length} OR p.name ILIKE $${values.length})`); }
  const result = await query(
    `SELECT o.*, p.name AS partner_name,
      concat_ws(E'\n',p.partner_type,p.contact_person_name,p.official_phone,p.official_email,p.website) AS partner_type,
      p.official_email AS provider_email,
      p.official_phone AS provider_phone, p.website AS provider_website, p.provider_logo_url,
            p.verification_status AS partner_verification_status, p.disclosure_text AS partnership_disclosure,
            p.commission_disclosure
       FROM insurance_offers o JOIN insurance_partners p ON p.id=o.partner_id AND p.society_id=o.society_id
      WHERE ${terms.join(' AND ')} ORDER BY o.created_at DESC LIMIT 200`, values,
  );
  return resident ? result.rows.map((row) => ({ ...row,
    pricing_details: row.pricing_verified ? row.pricing_details : null,
    discount_details: row.discount_verified ? row.discount_details : null,
  })) : result.rows;
};

const createOffer = async (user, input) => {
  const societyId = adminScope(user);
  const partner = await query('SELECT id, is_active, verification_status, categories FROM insurance_partners WHERE id=$1 AND society_id=$2', [input.partnerId, societyId]);
  if (!partner.rows[0]) throw new ApiError(404, 'Insurance partner not found in the selected society');
  const status = String(input.status || 'DRAFT').toUpperCase();
  const category = String(input.insuranceCategory || '').toUpperCase();
  if (!['DRAFT','PUBLISHED'].includes(status) || !CATEGORIES.has(category)) throw new ApiError(400, 'New offers must be a draft or published with a valid category');
  if (!partner.rows[0].categories.includes(category)) throw new ApiError(400, 'This partner is not registered for the selected insurance category');
  if (status === 'PUBLISHED' && (!partner.rows[0].is_active || partner.rows[0].verification_status !== 'VERIFIED')) throw new ApiError(400, 'Only an active, verified partner can publish an offer');
  const start = date(input.startDate, 'offer start date');
  const expiry = date(input.expiryDate, 'offer expiry date');
  if (new Date(expiry) <= new Date(start)) throw new ApiError(400, 'Offer expiry must be after its start date');
  const documentUrl = text(input.policyDocumentUrl, 1500, 'Policy document URL');
  if (documentUrl && !/^https:\/\//i.test(documentUrl)) throw new ApiError(400, 'Policy document URL must use HTTPS');
  const values = [societyId, input.partnerId, text(input.title, 200, 'Offer title', true),
    text(input.description, 8000, 'Offer description', true), category,
    text(input.coverageDetails, 5000, 'Coverage details') || '', text(input.benefits, 5000, 'Benefits') || '',
    text(input.eligibilityCriteria, 5000, 'Eligibility criteria') || '', text(input.exclusions, 5000, 'Exclusions') || '',
    text(input.pricingDetails, 2000, 'Pricing details'), input.pricingVerified === true || ['true','on'].includes(String(input.pricingVerified)),
    text(input.discountDetails, 1000, 'Discount details'), input.discountVerified === true || ['true','on'].includes(String(input.discountVerified)),
    text(input.policyTerm, 500, 'Policy term'), start, expiry, documentUrl,
    text(input.termsAndConditions, 8000, 'Terms and conditions') || '',
    text(input.residentDisclosure, 3000, 'Resident disclosure') ||
      'Insurance information is provided by the named provider. Review official policy wording, exclusions, eligibility, and terms. This is not personalized financial advice and a referral does not require a purchase.', status, user.id];
  const result = await query(
    `INSERT INTO insurance_offers (society_id,partner_id,title,description,insurance_category,coverage_details,
      benefits,eligibility_criteria,exclusions,pricing_details,pricing_verified,discount_details,discount_verified,policy_term,start_date,expiry_date,
      policy_document_url,terms_and_conditions,resident_disclosure,status,created_by,created_at,updated_at)
     VALUES (${values.map((_, i) => `$${i + 1}`).join(',')},now(),now()) RETURNING *`, values,
  );
  const offer = result.rows[0];
  if (status === 'PUBLISHED') await notifySocietyResidents({ societyId, title: `New insurance offer: ${offer.title}`, message: `A new insurance information offer from ${partner.rows[0].name} is available. Review its details in Insurance Offers.`, referenceType: 'INSURANCE_OFFER', referenceId: offer.id, data: { offerId: offer.id } });
  return offer;
};

const updateOfferStatus = async (user, offerId, requested) => {
  const societyId = adminScope(user);
  const next = String(requested || '').toUpperCase();
  if (!statuses.has(next)) throw new ApiError(400, 'Invalid insurance offer status');
  const result = await query(
    `UPDATE insurance_offers o SET status=$3, updated_at=now()
      WHERE o.id=$1 AND o.society_id=$2 AND (
       (o.status='DRAFT' AND $3 IN ('PUBLISHED','ARCHIVED')) OR
       (o.status='PUBLISHED' AND $3 IN ('PAUSED','EXPIRED','ARCHIVED')) OR
       (o.status='PAUSED' AND $3 IN ('PUBLISHED','ARCHIVED')) OR
       (o.status='EXPIRED' AND $3='ARCHIVED'))
       AND ($3 <> 'PUBLISHED' OR (o.expiry_date>now() AND EXISTS (SELECT 1 FROM insurance_partners p WHERE p.id=o.partner_id AND p.society_id=o.society_id AND p.is_active AND p.verification_status='VERIFIED')))
      RETURNING o.*`, [offerId, societyId, next],
  );
  if (!result.rows[0]) throw new ApiError(400, 'Offer not found or this status change is not allowed');
  if (next === 'PUBLISHED') await notifySocietyResidents({ societyId, title: `Insurance offer available: ${result.rows[0].title}`, message: 'An insurance offer is now available for review. A callback request is optional.', referenceType: 'INSURANCE_OFFER', referenceId: offerId, data: { offerId } });
  return result.rows[0];
};

const listMyReferrals = async (user) => {
  const resident = await resolveResident(user);
  if (!resident) throw new ApiError(403, 'Your active Resident profile is not linked to this account');
  const result = await query(
    `SELECT r.id,r.status,r.requested_at,r.last_status_updated_at,r.cancelled_at,r.follow_up_at,
            o.id AS offer_id,o.title AS offer_title,p.id AS partner_id,p.name AS partner_name
       FROM insurance_referrals r JOIN insurance_offers o ON o.id=r.offer_id AND o.society_id=r.society_id
       JOIN insurance_partners p ON p.id=r.partner_id AND p.society_id=r.society_id
      WHERE r.user_id=$1 AND r.resident_id=$2 AND r.society_id=$3 ORDER BY r.requested_at DESC LIMIT 100`,
    [user.id, resident.id, user.societyId],
  );
  return result.rows;
};

const submitContactRequest = async (user, offerId, input, req) => {
  const resident = await resolveResident(user);
  if (!resident) throw new ApiError(403, 'Your active Resident profile is not linked to this account');
  if (input.consentGiven !== true) throw new ApiError(400, 'Explicit consent is required before requesting provider contact');
  const client = await getClient();
  let created;
  try {
    await client.query('BEGIN');
    const offer = await client.query(
      `SELECT o.id,o.society_id,o.partner_id,o.title,p.name AS partner_name
         FROM insurance_offers o JOIN insurance_partners p ON p.id=o.partner_id AND p.society_id=o.society_id
        WHERE o.id=$1 AND o.society_id=$2 AND o.status='PUBLISHED' AND o.start_date<=now() AND o.expiry_date>now()
          AND p.is_active=true AND p.verification_status='VERIFIED' FOR SHARE OF o,p`, [offerId, user.societyId],
    );
    if (!offer.rows[0]) throw new ApiError(404, 'This insurance offer is not currently accepting requests');
    const consentText = `I voluntarily request contact from ${offer.rows[0].partner_name} regarding this insurance offer. I consent to sharing my name and mobile number with this provider for this purpose. Submitting this request does not require me to purchase insurance.`;
    const inserted = await client.query(
      `INSERT INTO insurance_referrals (offer_id,partner_id,resident_id,user_id,society_id,status,consent_given,
        consent_text_version,consent_text,consent_metadata,consent_timestamp,requested_at,last_status_updated_at,created_at,updated_at)
       VALUES ($1,$2,$3,$4,$5,'REQUESTED',true,$6,$7,$8::jsonb,now(),now(),now(),now(),now()) RETURNING id,status,requested_at,last_status_updated_at`,
      [offerId, offer.rows[0].partner_id, resident.id, user.id, user.societyId, consentVersion, consentText,
        JSON.stringify({ ipAddress: req.ip || null, userAgent: String(req.get('user-agent') || '').slice(0, 500) })],
    );
    created = { ...inserted.rows[0], offer_title: offer.rows[0].title, partner_name: offer.rows[0].partner_name };
    await client.query('INSERT INTO insurance_referral_history (referral_id,previous_status,new_status,changed_by,administrative_note) VALUES ($1,NULL,\'REQUESTED\',$2,NULL)', [created.id, user.id]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') throw new ApiError(409, 'You already have an active contact request for this offer');
    throw error;
  } finally { client.release(); }
  const adminUsers = await query(
    `SELECT DISTINCT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id
       JOIN roles ro ON ro.id=ur.role_id AND ro.code IN ('SOCIETY_ADMIN','SUPER_ADMIN') AND ro.status='ACTIVE'
      WHERE u.status='ACTIVE' AND (u.society_id=$1 OR ro.code='SUPER_ADMIN') AND (ur.society_id=$1 OR ur.society_id IS NULL)`, [user.societyId],
  );
  await Promise.all(adminUsers.rows.map((row) => notifyResidentUser({ societyId: user.societyId, userId: row.id,
    title: 'New insurance contact request', message: `${resident.display_name || 'A resident'} requested contact about ${created.offer_title}.`,
    referenceType: 'INSURANCE_REFERRAL', referenceId: created.id, data: { referralId: created.id } })));
  return created;
};

const listReferrals = async (user, filters = {}) => {
  const societyId = adminScope(user);
  const values = [societyId]; const terms = ['r.society_id=$1'];
  for (const [key, column] of [['status','r.status'],['partnerId','r.partner_id'],['offerId','r.offer_id']]) {
    if (filters[key]) { values.push(filters[key]); terms.push(`${column}=$${values.length}`); }
  }
  if (filters.from) { values.push(date(filters.from, 'start date')); terms.push(`r.requested_at >= $${values.length}`); }
  if (filters.to) { values.push(date(filters.to, 'end date')); terms.push(`r.requested_at < ($${values.length}::timestamptz + interval '1 day')`); }
  const page = Math.max(1, Math.min(10000, Number(filters.page) || 1)); const limit = Math.max(1, Math.min(100, Number(filters.limit) || 25));
  values.push(limit, (page - 1) * limit);
  const totalResult = await query(`SELECT count(*)::int AS total FROM insurance_referrals r WHERE ${terms.join(' AND ')}`, values.slice(0,-2));
  const result = await query(
    `SELECT r.id,r.status,r.requested_at,r.last_status_updated_at,r.consent_given,r.consent_text_version,
            r.consent_timestamp,r.contact_information_shared_at,r.consent_text,r.follow_up_at,r.administrative_notes,
            o.id AS offer_id,o.title AS offer_title,p.id AS partner_id,p.name AS partner_name,
            resident.display_name AS resident_name,
            CASE WHEN r.status IN ('SHARED_WITH_PARTNER','CONTACTED','COMPLETED') THEN resident.mobile END AS resident_mobile,
            CASE WHEN r.status IN ('SHARED_WITH_PARTNER','CONTACTED','COMPLETED') THEN resident.id END AS resident_id
       FROM insurance_referrals r JOIN insurance_offers o ON o.id=r.offer_id AND o.society_id=r.society_id
       JOIN insurance_partners p ON p.id=r.partner_id AND p.society_id=r.society_id
       JOIN residents resident ON resident.id=r.resident_id AND resident.society_id=r.society_id
      WHERE ${terms.join(' AND ')} ORDER BY r.requested_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`, values,
  );
  return { items: result.rows, page, limit, total: totalResult.rows[0].total };
};

const referralHistory = async (user, id) => {
  const societyId = adminScope(user);
  const result = await query(`SELECT h.* FROM insurance_referral_history h JOIN insurance_referrals r ON r.id=h.referral_id WHERE h.referral_id=$1 AND r.society_id=$2 ORDER BY h.changed_at ASC`, [id, societyId]);
  if (!result.rowCount) { const exists = await query('SELECT 1 FROM insurance_referrals WHERE id=$1 AND society_id=$2', [id,societyId]); if (!exists.rowCount) throw new ApiError(404,'Referral not found'); }
  return result.rows;
};

const setReferralStatus = async (user, id, requested, note, followUpAt) => {
  const societyId = adminScope(user); const next = String(requested || '').toUpperCase();
  const allowed = { REQUESTED: ['SHARED_WITH_PARTNER','CANCELLED'], SHARED_WITH_PARTNER: ['CONTACTED','CANCELLED'], CONTACTED: ['COMPLETED','CANCELLED'] };
  if (!allowed[next] && !['SHARED_WITH_PARTNER','CONTACTED','COMPLETED','CANCELLED'].includes(next)) throw new ApiError(400,'Invalid referral status');
  const noteText = text(note, 2000, 'Administrative note');
  const followUp = followUpAt ? date(followUpAt, 'follow-up date') : null;
  const client = await getClient(); let item;
  try {
    await client.query('BEGIN');
    const current = await client.query('SELECT * FROM insurance_referrals WHERE id=$1 AND society_id=$2 FOR UPDATE',[id,societyId]);
    if (!current.rows[0]) throw new ApiError(404,'Referral not found');
    const previous = current.rows[0].status;
    if (!allowed[previous]?.includes(next)) throw new ApiError(400,`Referral cannot move from ${previous} to ${next}`);
    if (next === 'SHARED_WITH_PARTNER' && !current.rows[0].consent_given) throw new ApiError(403,'Valid resident consent is required before sharing contact details');
    const updated = await client.query(
      `UPDATE insurance_referrals SET status=$3,last_status_updated_at=now(),updated_at=now(),updated_by=$4,
        contact_information_shared_at=CASE WHEN $3='SHARED_WITH_PARTNER' THEN now() ELSE contact_information_shared_at END,
        cancelled_at=CASE WHEN $3='CANCELLED' THEN now() ELSE cancelled_at END,
        administrative_notes=COALESCE($5,administrative_notes),follow_up_at=COALESCE($6,follow_up_at)
       WHERE id=$1 AND society_id=$2 RETURNING id,user_id,status,requested_at,last_status_updated_at`,
      [id,societyId,next,user.id,noteText,followUp]);
    item = updated.rows[0];
    await client.query('INSERT INTO insurance_referral_history (referral_id,previous_status,new_status,changed_by,administrative_note) VALUES ($1,$2,$3,$4,$5)',[id,previous,next,user.id,noteText]);
    await client.query('COMMIT');
  } catch(error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  const offer = await query('SELECT o.title,p.name AS partner_name FROM insurance_referrals r JOIN insurance_offers o ON o.id=r.offer_id JOIN insurance_partners p ON p.id=r.partner_id WHERE r.id=$1',[id]);
  await notifyResidentUser({ societyId,userId:item.user_id,title:'Insurance request updated',message:`Your request for ${offer.rows[0]?.title || 'an insurance offer'} is now ${next.toLowerCase().replaceAll('_',' ')}.`,referenceType:'INSURANCE_REFERRAL',referenceId:id,data:{referralId:id,status:next}});
  return item;
};

const cancelMyReferral = async (user,id) => {
  const resident = await resolveResident(user); if (!resident) throw new ApiError(403,'Your Resident profile is not linked to this account');
  const client=await getClient(); let updated;
  try { await client.query('BEGIN'); const current=await client.query('SELECT id,status FROM insurance_referrals WHERE id=$1 AND user_id=$2 AND resident_id=$3 AND society_id=$4 FOR UPDATE',[id,user.id,resident.id,user.societyId]);
    if(!current.rows[0]) throw new ApiError(404,'Request not found'); if(!['REQUESTED','SHARED_WITH_PARTNER'].includes(current.rows[0].status)) throw new ApiError(400,'This request can no longer be cancelled');
    updated=(await client.query("UPDATE insurance_referrals SET status='CANCELLED',cancelled_at=now(),last_status_updated_at=now(),updated_at=now() WHERE id=$1 RETURNING id,status,last_status_updated_at",[id])).rows[0];
    await client.query("INSERT INTO insurance_referral_history (referral_id,previous_status,new_status,changed_by) VALUES ($1,$2,'CANCELLED',$3)",[id,current.rows[0].status,user.id]); await client.query('COMMIT');
  } catch(error){await client.query('ROLLBACK');throw error;} finally{client.release();}
  const admins=await query(`SELECT DISTINCT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles ro ON ro.id=ur.role_id AND ro.code IN ('SOCIETY_ADMIN','SUPER_ADMIN') AND ro.status='ACTIVE' WHERE u.status='ACTIVE' AND (u.society_id=$1 OR ro.code='SUPER_ADMIN') AND (ur.society_id=$1 OR ur.society_id IS NULL)`,[user.societyId]);
  await Promise.all(admins.rows.map((row)=>notifyResidentUser({societyId:user.societyId,userId:row.id,title:'Insurance request cancelled',message:'A resident cancelled an insurance contact request.',referenceType:'INSURANCE_REFERRAL',referenceId:id,data:{referralId:id,status:'CANCELLED'}})));
  return updated;
};

module.exports = { listPartners, createPartner, updatePartner, listOffers, createOffer, updateOfferStatus,
  listMyReferrals, submitContactRequest, listReferrals, referralHistory, setReferralStatus, cancelMyReferral, consentVersion };
