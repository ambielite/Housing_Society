jest.mock('../src/config/database', () => ({
  query: jest.fn(),
  close: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../src/modules/financial/invoice/invoice.repository', () => ({ findAll: jest.fn() }));
jest.mock('../src/modules/financial/billing/billing.model', () => ({}));
jest.mock('../src/modules/societies/unit/unit.model', () => ({}));
jest.mock('../src/modules/financial/invoice/invoice.document.service', () => ({}));
jest.mock('../src/modules/financial/invoice/previousBalance.service', () => ({
  getLivePreviousBalances: jest.fn().mockResolvedValue(new Map()),
}));

const sequelize = require('../src/config/database');
const repository = require('../src/modules/financial/invoice/invoice.repository');
const PreviousBalanceService = require('../src/modules/financial/invoice/previousBalance.service');
const invoiceService = require('../src/modules/financial/invoice/invoice.service');

const invoice = (id, unitId, invoiceNumber, memberId = null) => ({
  id,
  societyId: 'society-a',
  unitId,
  invoiceNumber,
  memberId,
  toJSON: () => ({ id, unitId, invoiceNumber, memberId }),
});

beforeEach(() => jest.clearAllMocks());

test('invoice register maps resident names to the matching invoice across units', async () => {
  const invoices = [
    invoice('invoice-a', 'unit-a', 'INV-A'),
    invoice('invoice-b', 'unit-b', 'INV-B'),
    invoice('invoice-c', 'unit-c', 'INV-C'),
  ];
  repository.findAll.mockResolvedValue(invoices);
  // Deliberately return rows in a different order to ensure the join key is invoice ID.
  sequelize.query.mockResolvedValue([
    { invoiceId: 'invoice-b', residentName: 'Ravi Kumar' },
    { invoiceId: 'invoice-a', residentName: 'Asha Patel' },
  ]);
  PreviousBalanceService.getLivePreviousBalances.mockResolvedValue(new Map());

  const result = await invoiceService.getAll({ societyId: 'society-a' });

  expect(sequelize.query).toHaveBeenCalledWith(
    expect.stringContaining('invoice.member_id'),
    expect.objectContaining({ replacements: { invoiceIds: ['invoice-a', 'invoice-b', 'invoice-c'] } }),
  );
  expect(result.map((row) => [row.invoiceNumber, row.residentName])).toEqual([
    ['INV-A', 'Asha Patel'],
    ['INV-B', 'Ravi Kumar'],
    ['INV-C', null],
  ]);
});

test('empty invoice register does not run resident lookup', async () => {
  repository.findAll.mockResolvedValue([]);
  PreviousBalanceService.getLivePreviousBalances.mockResolvedValue(new Map());

  await expect(invoiceService.getAll({ societyId: 'society-a' })).resolves.toEqual([]);
  expect(sequelize.query).not.toHaveBeenCalled();
});
