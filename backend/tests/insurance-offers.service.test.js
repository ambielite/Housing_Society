jest.mock('../src/config/db', () => ({ query: jest.fn(), getClient: jest.fn(), pool: { end: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('../src/config/database', () => ({ close: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../src/modules/resident-context/residentUnitContext.service', () => ({ resolveResident: jest.fn() }));
jest.mock('../src/modules/notifications/notification/residentActivityNotification', () => ({
  notifySocietyResidents: jest.fn().mockResolvedValue(undefined),
  notifyResidentUser: jest.fn().mockResolvedValue(undefined),
}));

const db = require('../src/config/db');
const { resolveResident } = require('../src/modules/resident-context/residentUnitContext.service');
const { notifyResidentUser } = require('../src/modules/notifications/notification/residentActivityNotification');
const service = require('../src/modules/insurance/insurance.service');

const user = { id: 'user-1', email: 'resident@example.test', societyId: 'society-1', roles: ['RESIDENT_APP'] };
const resident = { id: 'resident-1', display_name: 'Resident One' };
const offer = { id: 'offer-1', society_id: 'society-1', partner_id: 'partner-1', title: 'Home cover', partner_name: 'Verified Partner' };
const makeClient = () => {
  const client = { query: jest.fn().mockResolvedValue({ rows: [], rowCount: 1 }), release: jest.fn() };
  db.getClient.mockResolvedValue(client);
  return client;
};

beforeEach(() => {
  jest.clearAllMocks();
  resolveResident.mockResolvedValue(resident);
});

test('rejects callback requests unless explicit consent is true', async () => {
  await expect(service.submitContactRequest(user, 'offer-1', { consentGiven: false }, {}))
    .rejects.toMatchObject({ statusCode: 400 });
  expect(db.getClient).not.toHaveBeenCalled();
});

test('creates a consent-backed request and status history atomically for the linked resident', async () => {
  const client = makeClient();
  client.query
    .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // BEGIN
    .mockResolvedValueOnce({ rows: [offer], rowCount: 1 })
    .mockResolvedValueOnce({ rows: [{ id: 'referral-1', status: 'REQUESTED', requested_at: new Date(), last_status_updated_at: new Date() }], rowCount: 1 })
    .mockResolvedValueOnce({ rows: [], rowCount: 1 }) // initial history
    .mockResolvedValueOnce({ rows: [], rowCount: 0 }); // COMMIT
  db.query.mockResolvedValueOnce({ rows: [], rowCount: 0 }); // admin notifications

  const result = await service.submitContactRequest(user, 'offer-1', { consentGiven: true }, {
    ip: '127.0.0.1', get: () => 'test-agent',
  });

  expect(result.id).toBe('referral-1');
  expect(client.query).toHaveBeenNthCalledWith(2, expect.stringContaining("o.status='PUBLISHED'"), ['offer-1', 'society-1']);
  const insert = client.query.mock.calls[2];
  expect(insert[0]).toContain('consent_text_version');
  expect(insert[0]).toContain('consent_timestamp');
  expect(insert[1][2]).toBe(resident.id);
  expect(insert[1][5]).toBe('insurance-contact-v1');
  expect(insert[1][6]).toContain('name and mobile number');
  expect(insert[1][6]).toContain('does not require me to purchase insurance');
  expect(JSON.parse(insert[1][7])).toMatchObject({ ipAddress: '127.0.0.1', userAgent: 'test-agent' });
  expect(client.query.mock.calls.some(([sql]) => sql.includes('insurance_referral_history'))).toBe(true);
  expect(client.query.mock.calls.at(-1)[0]).toBe('COMMIT');
  expect(client.release).toHaveBeenCalled();
});

test('rejects cross-society or unpublished offers without inserting a referral', async () => {
  const client = makeClient();
  client.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [] });

  await expect(service.submitContactRequest(user, 'offer-outside-society', { consentGiven: true }, {}))
    .rejects.toMatchObject({ statusCode: 404 });
  expect(client.query.mock.calls[1][1]).toEqual(['offer-outside-society', user.societyId]);
  expect(client.query.mock.calls.some(([sql]) => sql.includes('INSERT INTO insurance_referrals'))).toBe(false);
  expect(client.query.mock.calls.at(-1)[0]).toBe('ROLLBACK');
});

test('concurrent duplicate active requests return a conflict and roll back', async () => {
  const client = makeClient();
  const duplicate = new Error('unique violation');
  duplicate.code = '23505';
  client.query.mockImplementation(async (sql) => {
    if (sql === 'BEGIN' || sql === 'ROLLBACK') return { rows: [] };
    if (sql.includes('SELECT o.id')) return { rows: [offer] };
    if (sql.includes('INSERT INTO insurance_referrals')) throw duplicate;
    return { rows: [] };
  });

  await expect(service.submitContactRequest(user, 'offer-1', { consentGiven: true }, { get: () => 'test-agent' }))
    .rejects.toMatchObject({ statusCode: 409 });
  expect(client.query.mock.calls.at(-1)[0]).toBe('ROLLBACK');
});

test('records referral status transitions and only publishes the permitted status update', async () => {
  const client = makeClient();
  client.query
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [{ id: 'referral-1', status: 'REQUESTED', consent_given: true }] })
    .mockResolvedValueOnce({ rows: [{ id: 'referral-1', user_id: user.id, status: 'SHARED_WITH_PARTNER' }] })
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [] });
  db.query.mockResolvedValueOnce({ rows: [{ title: 'Home cover', partner_name: 'Partner' }] });

  const result = await service.setReferralStatus({ ...user, societyId: 'society-1' }, 'referral-1', 'SHARED_WITH_PARTNER', 'Consent confirmed', null);
  expect(result.status).toBe('SHARED_WITH_PARTNER');
  expect(client.query.mock.calls[2][0]).toContain("CASE WHEN $3='SHARED_WITH_PARTNER' THEN now()");
  expect(client.query.mock.calls[3][1]).toEqual(['referral-1', 'REQUESTED', 'SHARED_WITH_PARTNER', user.id, 'Consent confirmed']);
  expect(notifyResidentUser).toHaveBeenCalledWith(expect.objectContaining({ userId: user.id, referenceId: 'referral-1' }));
});

test('rejects invalid referral transitions and rolls back', async () => {
  const client = makeClient();
  client.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ status: 'COMPLETED' }] }).mockResolvedValueOnce({ rows: [] });
  await expect(service.setReferralStatus(user, 'referral-1', 'CONTACTED', null, null))
    .rejects.toMatchObject({ statusCode: 400 });
  expect(client.query.mock.calls.at(-1)[0]).toBe('ROLLBACK');
});
