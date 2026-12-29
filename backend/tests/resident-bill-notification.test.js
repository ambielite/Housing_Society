jest.mock('../src/config/db', () => ({
  query: jest.fn(),
  pool: { end: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock('../src/config/database', () => ({ query: jest.fn(), close: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../src/modules/notifications/notification/notification.model', () => ({
  bulkCreate: jest.fn().mockResolvedValue([]),
}));
jest.mock('../src/modules/resident-dashboard/residentDashboardEvents', () => ({
  publishToUser: jest.fn(),
  publishToUsers: jest.fn(),
}));

const sequelize = require('../src/config/database');
const Notification = require('../src/modules/notifications/notification/notification.model');
const residentDashboardEvents = require('../src/modules/resident-dashboard/residentDashboardEvents');
const { notifyResidentsOfIssuedBill } = require('../src/modules/notifications/notification/residentActivityNotification');

const billing = {
  id: 'bill-a',
  societyId: 'society-a',
  unitId: 'unit-a',
  memberId: null,
  billNumber: 'BILL-2026-001',
  billDate: '2026-12-01',
  dueDate: '2026-12-15',
  totalAmount: '1250.50',
};
const invoice = { id: 'invoice-a' };

beforeEach(() => jest.clearAllMocks());

test('creates bill notifications only for linked residents and publishes refresh after commit', async () => {
  const transaction = { afterCommit: jest.fn() };
  sequelize.query.mockResolvedValue([
    { userId: 'resident-user-a' },
    { userId: 'resident-user-a' },
  ]);

  const users = await notifyResidentsOfIssuedBill({ billing, invoice, transaction });

  expect(sequelize.query).toHaveBeenCalledWith(
    expect.stringContaining('FROM owner_units'),
    expect.objectContaining({
      replacements: {
        societyId: billing.societyId,
        unitId: billing.unitId,
        memberId: null,
        billDate: billing.billDate,
      },
      transaction,
    }),
  );
  expect(users).toEqual(['resident-user-a']);
  expect(Notification.bulkCreate).toHaveBeenCalledWith([
    expect.objectContaining({
      societyId: billing.societyId,
      userId: 'resident-user-a',
      channel: 'IN_APP',
      title: 'New bill issued',
      message: 'Bill BILL-2026-001 for ₹1250.50 is due on 2026-12-15.',
      referenceType: 'BILLING',
      referenceId: billing.id,
      data: {
        billId: billing.id,
        invoiceId: invoice.id,
        billNumber: billing.billNumber,
        billAmount: 1250.5,
        dueDate: billing.dueDate,
      },
      isRead: false,
    }),
  ], { transaction });
  expect(transaction.afterCommit).toHaveBeenCalledTimes(1);
  expect(residentDashboardEvents.publishToUsers).not.toHaveBeenCalled();

  transaction.afterCommit.mock.calls[0][0]();
  expect(residentDashboardEvents.publishToUsers).toHaveBeenCalledWith(
    ['resident-user-a'],
    'resident-updated',
  );
});

test('restricts an explicitly named bill to its resident and skips bills without a linked app user', async () => {
  const transaction = { afterCommit: jest.fn() };
  const namedBill = { ...billing, memberId: 'resident-a' };
  sequelize.query.mockResolvedValueOnce([{ userId: 'resident-user-a' }]);

  await notifyResidentsOfIssuedBill({ billing: namedBill, invoice, transaction });
  expect(sequelize.query.mock.calls[0][1].replacements.memberId).toBe('resident-a');
  expect(Notification.bulkCreate.mock.calls[0][0]).toHaveLength(1);
  expect(Notification.bulkCreate.mock.calls[0][0][0].userId).toBe('resident-user-a');

  sequelize.query.mockResolvedValueOnce([]);
  const noRecipientTransaction = { afterCommit: jest.fn() };
  const users = await notifyResidentsOfIssuedBill({ billing, invoice, transaction: noRecipientTransaction });
  expect(users).toEqual([]);
  expect(Notification.bulkCreate).toHaveBeenCalledTimes(1);
  expect(noRecipientTransaction.afterCommit).not.toHaveBeenCalled();
});
