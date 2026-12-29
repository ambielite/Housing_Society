jest.mock('../src/config/database', () => ({ query: jest.fn(), close: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../src/modules/financial/payment/payment.repository', () => ({ findAll: jest.fn() }));
jest.mock('../src/modules/financial/invoice/invoice.model', () => ({ findAll: jest.fn() }));
jest.mock('../src/modules/financial/invoice/invoiceItem.model', () => ({ findAll: jest.fn() }));
jest.mock('../src/modules/financial/billing-config/billingConfig.model', () => ({ findAll: jest.fn() }));
jest.mock('../src/modules/financial/invoice/invoice.repository', () => ({}));
jest.mock('../src/modules/financial/billing/billing.model', () => ({}));
jest.mock('../src/modules/resident-finance/razorpay.service', () => ({}));
jest.mock('../src/modules/financial/ledger-account/ledgerAccount.model', () => ({}));
jest.mock('../src/modules/financial/account/account.model', () => ({}));
jest.mock('../src/modules/financial/accounting-period/accountingPeriod.model', () => ({}));
jest.mock('../src/modules/financial/journal/journal.model', () => ({}));
jest.mock('../src/modules/financial/journal/journalLine.model', () => ({}));
jest.mock('../src/modules/financial/payment/payment.validation', () => ({}));

const sequelize = require('../src/config/database');
const PaymentRepository = require('../src/modules/financial/payment/payment.repository');
const Invoice = require('../src/modules/financial/invoice/invoice.model');
const InvoiceItem = require('../src/modules/financial/invoice/invoiceItem.model');
const BillingConfig = require('../src/modules/financial/billing-config/billingConfig.model');
const paymentService = require('../src/modules/financial/payment/payment.service');

const payment = (id, invoiceId, paymentReference) => ({
  id,
  societyId: 'society-a',
  invoiceId,
  paymentReference,
  toJSON: () => ({ id, invoiceId, paymentReference }),
});

beforeEach(() => jest.clearAllMocks());

test('payment ledger maps resident names by payment record across invoice units', async () => {
  const payments = [
    payment('payment-a', 'invoice-a', 'PAY-A'),
    payment('payment-b', 'invoice-b', 'PAY-B'),
    payment('payment-c', 'invoice-c', 'PAY-C'),
  ];
  PaymentRepository.findAll.mockResolvedValue(payments);
  sequelize.query.mockResolvedValue([
    { paymentId: 'payment-b', residentName: 'Ravi Kumar' },
    { paymentId: 'payment-a', residentName: 'Asha Patel' },
  ]);
  Invoice.findAll.mockResolvedValue([
    { id: 'invoice-a', unitId: 'unit-a', description: 'Monthly Fixed Maintenance' },
    { id: 'invoice-b', unitId: 'unit-b', description: 'Amenities Booking' },
    { id: 'invoice-c', unitId: 'unit-c', description: 'Water bill' },
  ]);
  InvoiceItem.findAll.mockResolvedValue([]);
  BillingConfig.findAll.mockResolvedValue([]);

  const result = await paymentService.getAll({ societyId: 'society-a' });

  expect(sequelize.query).toHaveBeenCalledWith(
    expect.stringContaining('COALESCE(invoice.unit_id, pay.unit_id)'),
    expect.objectContaining({ replacements: { paymentIds: ['payment-a', 'payment-b', 'payment-c'] } }),
  );
  expect(result.map((row) => [row.paymentReference, row.paymentName, row.residentName])).toEqual([
    ['PAY-A', 'Monthly Fixed Maintenance', 'Asha Patel'],
    ['PAY-B', 'Amenities Booking', 'Ravi Kumar'],
    ['PAY-C', 'Water bill', null],
  ]);
});

test('general payments preserve their label and show a blank resident when no match exists', async () => {
  const payments = [payment('payment-general', null, 'PAY-GENERAL')];
  PaymentRepository.findAll.mockResolvedValue(payments);
  sequelize.query.mockResolvedValue([]);

  const result = await paymentService.getAll({ societyId: 'society-a' });

  expect(result).toEqual([
    expect.objectContaining({
      id: 'payment-general',
      paymentName: 'General Payment',
      residentName: null,
    }),
  ]);
  expect(Invoice.findAll).not.toHaveBeenCalled();
});
