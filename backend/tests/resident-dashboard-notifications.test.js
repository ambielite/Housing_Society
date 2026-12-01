jest.mock('../src/config/db', () => ({ query: jest.fn(), pool: { end: jest.fn() } }));
jest.mock('../src/config/database', () => ({ close: jest.fn() }));
jest.mock('../src/modules/notices/notices.service', () => ({
  processSchedule: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../src/modules/resident-context/residentUnitContext.service', () => ({
  resolveResidentUnits: jest.fn(),
  resolveResident: jest.fn(),
}));
jest.mock('../src/modules/amenity-bookings/amenity-bookings.service', () => ({}));
jest.mock('../src/modules/kids-activities/kids-activities.service', () => ({}));
jest.mock('../src/modules/advertisements/advertisements.service', () => ({}));
jest.mock('../src/modules/community/event/eventRsvp.service', () => ({}));
jest.mock('../src/modules/community/event/event.repository', () => ({}));
jest.mock('../src/modules/bulk-purchasing/bulk-purchasing.service', () => ({}));

const { query } = require('../src/config/db');
const noticesService = require('../src/modules/notices/notices.service');
const residentDashboardService = require('../src/modules/resident-dashboard/resident-dashboard.service');

const user = {
  id: '11111111-1111-4111-8111-111111111111',
  societyId: '22222222-2222-4222-8222-222222222222',
};
const notificationId = '33333333-3333-4333-8333-333333333333';

describe('resident dashboard notification actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('lists only unread in-app notifications by default, scoped to the logged-in resident', async () => {
    query.mockResolvedValue({ rows: [{ id: notificationId, is_read: false }] });

    const result = await residentDashboardService.listResidentNotifications(user);

    expect(result).toHaveLength(1);
    expect(noticesService.processSchedule).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0]).toContain('notification.is_read');
    expect(query.mock.calls[0][1]).toEqual([user.societyId, user.id, false]);
  });

  test('lists read and unread notifications when requested', async () => {
    query.mockResolvedValue({ rows: [{ id: notificationId, is_read: true }] });

    const result = await residentDashboardService.listResidentNotifications(user, true);

    expect(result[0].is_read).toBe(true);
    expect(query.mock.calls[0][1]).toEqual([user.societyId, user.id, true]);
  });

  test('marks one notification read only for its owner', async () => {
    query.mockResolvedValue({ rows: [{ id: notificationId }] });

    await residentDashboardService.markResidentNotificationRead(user, notificationId);

    expect(query.mock.calls[0][0]).toContain('id = $1 AND society_id = $2 AND user_id = $3');
    expect(query.mock.calls[0][1]).toEqual([notificationId, user.societyId, user.id]);
  });

  test('marks all unread in-app notifications read only for the logged-in resident', async () => {
    query.mockResolvedValue({ rowCount: 4 });

    await expect(
      residentDashboardService.markAllResidentNotificationsRead(user),
    ).resolves.toEqual({ updatedCount: 4 });
    expect(query.mock.calls[0][0]).toContain("channel = 'IN_APP' AND is_read = false");
    expect(query.mock.calls[0][1]).toEqual([user.societyId, user.id]);
  });

  test('clears only the logged-in resident’s in-app notifications', async () => {
    query.mockResolvedValue({ rowCount: 7 });

    await expect(
      residentDashboardService.clearResidentNotifications(user),
    ).resolves.toEqual({ deletedCount: 7 });
    expect(query.mock.calls[0][0]).toContain(
      "WHERE society_id = $1 AND user_id = $2 AND channel = 'IN_APP'",
    );
    expect(query.mock.calls[0][1]).toEqual([user.societyId, user.id]);
  });
});
