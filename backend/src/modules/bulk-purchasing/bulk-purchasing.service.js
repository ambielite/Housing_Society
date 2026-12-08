const { query } = require('../../config/db');
const ApiError = require('../../common/ApiError');
const { resolveResident } = require('../resident-context/residentUnitContext.service');
const { notifySocietyResidents } = require('../notifications/notification/residentActivityNotification');
const { notifySocietyAdmins } = require('../notifications/notification/adminActivityNotification');

const ALLOWED_TRANSITIONS = {
  PUBLISHED: new Set(['CLOSED', 'APPROVED', 'NOT_PROCEEDING', 'CANCELLED']),
  CLOSED: new Set(['APPROVED', 'NOT_PROCEEDING', 'CANCELLED']),
  APPROVED: new Set(['COMPLETED']),
};
const isoDateTime = (value, label) => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) throw new ApiError(400, `Enter a valid ${label}`);
  return date.toISOString();
};

const notifyResidents = async (societyId, poll, kind) => {
  const title = kind === 'PUBLISHED' ? `New bulk purchase poll: ${poll.title}` : `Bulk purchase update: ${poll.title}`;
  const message = kind === 'PUBLISHED'
    ? `A new bulk purchase poll is open for your opinion: ${poll.title}.`
    : `The bulk purchase poll “${poll.title}” is now ${kind.toLowerCase().replaceAll('_', ' ')}.`;
  await notifySocietyResidents({
    societyId,
    title,
    message,
    referenceType: 'BULK_PURCHASE_POLL',
    referenceId: poll.id,
    data: { pollId: poll.id, pollTitle: poll.title, status: kind },
  });
};

const listForAdmin = async (user) => {
  if (!user?.societyId) throw new ApiError(403, 'Choose a society before viewing bulk purchase polls');
  const result = await query(
    `SELECT poll.*,
            CASE WHEN poll.status = 'PUBLISHED' AND poll.voting_ends_at <= now() THEN 'CLOSED'
                 ELSE poll.status END AS display_status,
            count(response.id)::int AS response_count,
            count(response.id) FILTER (WHERE response.choice = 'INTERESTED')::int AS interested_count,
            count(response.id) FILTER (WHERE response.choice = 'NOT_INTERESTED')::int AS not_interested_count
       FROM bulk_purchase_polls poll
       LEFT JOIN bulk_purchase_responses response
         ON response.poll_id = poll.id AND response.society_id = poll.society_id
      WHERE poll.society_id = $1
      GROUP BY poll.id
      ORDER BY poll.created_at DESC`,
    [user.societyId],
  );
  return result.rows;
};

const getForAdmin = async (user, pollId) => {
  if (!user?.societyId) throw new ApiError(403, 'Choose a society before viewing bulk purchase polls');
  const pollResult = await query(
    `SELECT poll.*,
            CASE WHEN poll.status = 'PUBLISHED' AND poll.voting_ends_at <= now() THEN 'CLOSED'
                 ELSE poll.status END AS display_status,
            count(response.id)::int AS response_count,
            count(response.id) FILTER (WHERE response.choice = 'INTERESTED')::int AS interested_count,
            count(response.id) FILTER (WHERE response.choice = 'NOT_INTERESTED')::int AS not_interested_count
       FROM bulk_purchase_polls poll
       LEFT JOIN bulk_purchase_responses response ON response.poll_id = poll.id
      WHERE poll.id = $1 AND poll.society_id = $2
      GROUP BY poll.id`,
    [pollId, user.societyId],
  );
  const poll = pollResult.rows[0];
  if (!poll) throw new ApiError(404, 'Bulk purchase poll not found');
  const responses = await query(
    `SELECT response.id, response.choice, response.opinion, response.created_at, response.updated_at,
            resident.display_name AS resident_name, resident.email, resident.mobile, resident.role
       FROM bulk_purchase_responses response
       JOIN residents resident ON resident.id = response.resident_id
      WHERE response.poll_id = $1 AND response.society_id = $2
      ORDER BY response.updated_at DESC, resident.display_name ASC`,
    [pollId, user.societyId],
  );
  return { ...poll, responses: responses.rows };
};

const create = async (user, input) => {
  if (!user?.societyId) throw new ApiError(403, 'Choose a society before publishing a bulk purchase poll');
  const title = String(input.title || '').trim();
  const description = String(input.description || '').trim();
  const price = input.estimatedUnitPrice == null || input.estimatedUnitPrice === '' ? null : Number(input.estimatedUnitPrice);
  const minimumQuantity = input.minimumOrderQuantity == null || input.minimumOrderQuantity === '' ? null : Number(input.minimumOrderQuantity);
  const startsAt = isoDateTime(input.votingStartsAt, 'voting start date');
  const endsAt = isoDateTime(input.votingEndsAt, 'voting end date');
  if (!title || title.length > 200) throw new ApiError(400, 'Enter an item or poll title of up to 200 characters');
  if (!description || description.length > 4000) throw new ApiError(400, 'Add poll details of up to 4000 characters');
  if (price !== null && (!Number.isFinite(price) || price < 0)) throw new ApiError(400, 'Estimated unit price must be zero or greater');
  if (minimumQuantity !== null && (!Number.isInteger(minimumQuantity) || minimumQuantity < 1)) throw new ApiError(400, 'Minimum order quantity must be a positive whole number');
  if (new Date(endsAt) <= new Date(startsAt)) throw new ApiError(400, 'Voting end must be after voting start');
  if (new Date(startsAt).getTime() < Date.now()) throw new ApiError(400, 'Voting start cannot be in the past');
  const result = await query(
    `INSERT INTO bulk_purchase_polls
       (society_id, created_by, title, description, estimated_unit_price, minimum_order_quantity,
        voting_starts_at, voting_ends_at, status, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PUBLISHED', now(), now())
     RETURNING *`,
    [user.societyId, user.id, title, description, price, minimumQuantity, startsAt, endsAt],
  );
  const poll = result.rows[0];
  await notifyResidents(user.societyId, poll, 'PUBLISHED');
  return poll;
};

const updateStatus = async (user, pollId, status) => {
  if (!user?.societyId) throw new ApiError(403, 'Choose a society before updating bulk purchase polls');
  const nextStatus = String(status || '').toUpperCase();
  const current = await query(
    'SELECT status FROM bulk_purchase_polls WHERE id = $1 AND society_id = $2',
    [pollId, user.societyId],
  );
  const currentStatus = current.rows[0]?.status;
  if (!currentStatus) throw new ApiError(404, 'Bulk purchase poll not found');
  if (!ALLOWED_TRANSITIONS[currentStatus]?.has(nextStatus)) {
    throw new ApiError(400, `A poll cannot move from ${currentStatus.toLowerCase().replaceAll('_', ' ')} to ${nextStatus.toLowerCase().replaceAll('_', ' ')}`);
  }
  const result = await query(
    `UPDATE bulk_purchase_polls SET status = $3, updated_at = now()
      WHERE id = $1 AND society_id = $2 AND status = $4
      RETURNING *`,
    [pollId, user.societyId, nextStatus, currentStatus],
  );
  const poll = result.rows[0];
  if (!poll) throw new ApiError(404, 'An active bulk purchase poll was not found');
  await notifyResidents(user.societyId, poll, nextStatus);
  return poll;
};

const listForResident = async (user) => {
  if (!user?.societyId) return [];
  const resident = await resolveResident(user);
  if (!resident) return [];
  const result = await query(
    `SELECT poll.id, poll.title, poll.description, poll.estimated_unit_price,
            poll.minimum_order_quantity, poll.voting_starts_at, poll.voting_ends_at,
            CASE WHEN poll.status = 'PUBLISHED' AND poll.voting_ends_at <= now() THEN 'CLOSED'
                 ELSE poll.status END AS status,
            mine.choice AS my_choice, mine.opinion AS my_opinion,
            count(response.id)::int AS response_count,
            count(response.id) FILTER (WHERE response.choice = 'INTERESTED')::int AS interested_count,
            count(response.id) FILTER (WHERE response.choice = 'NOT_INTERESTED')::int AS not_interested_count
       FROM bulk_purchase_polls poll
       LEFT JOIN bulk_purchase_responses response ON response.poll_id = poll.id
       LEFT JOIN bulk_purchase_responses mine ON mine.poll_id = poll.id AND mine.user_id = $2
      WHERE poll.society_id = $1
        AND poll.status = 'PUBLISHED'
        AND poll.voting_ends_at > now()
      GROUP BY poll.id, mine.choice, mine.opinion
      ORDER BY CASE WHEN poll.status = 'PUBLISHED' AND poll.voting_starts_at <= now() AND poll.voting_ends_at > now() THEN 0 ELSE 1 END,
               poll.voting_starts_at ASC`,
    [user.societyId, user.id],
  );
  return result.rows;
};

const submitResponse = async (user, pollId, input) => {
  if (!user?.societyId) throw new ApiError(403, 'Your account is not linked to a society');
  const resident = await resolveResident(user);
  if (!resident) throw new ApiError(403, 'Your resident profile is not linked to this account');
  const choice = String(input.choice || '').toUpperCase();
  const opinion = String(input.opinion || '').trim() || null;
  if (!['INTERESTED', 'NOT_INTERESTED'].includes(choice)) throw new ApiError(400, 'Choose whether you are interested');
  if (opinion && opinion.length > 2000) throw new ApiError(400, 'Opinion must be 2000 characters or fewer');
  const result = await query(
    `INSERT INTO bulk_purchase_responses (poll_id, society_id, resident_id, user_id, choice, opinion, created_at, updated_at)
     SELECT poll.id, poll.society_id, $3, $2, $4, $5, now(), now()
       FROM bulk_purchase_polls poll
      WHERE poll.id = $1 AND poll.society_id = $6 AND poll.status = 'PUBLISHED'
        AND poll.voting_starts_at <= now() AND poll.voting_ends_at > now()
     ON CONFLICT (poll_id, user_id) DO UPDATE SET
       choice = EXCLUDED.choice, opinion = EXCLUDED.opinion, updated_at = now()
     RETURNING *`,
    [pollId, user.id, resident.id, choice, opinion, user.societyId],
  );
  if (!result.rows[0]) throw new ApiError(400, 'This poll is not accepting responses right now');
  await notifySocietyAdmins({
    societyId: user.societyId,
    title: 'Resident responded to a bulk purchase poll',
    message: `A resident submitted a response to ${result.rows[0].title || 'a bulk purchase poll'}.`,
    referenceType: 'BULK_PURCHASE_RESPONSE',
    referenceId: result.rows[0].id,
    data: { pollId, responseId: result.rows[0].id, choice },
  });
  return result.rows[0];
};

module.exports = { listForAdmin, getForAdmin, create, updateStatus, listForResident, submitResponse };
