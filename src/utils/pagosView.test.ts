import assert from 'node:assert/strict';
import test from 'node:test';
import type { CreditCard } from '../types/finance';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import {
  buildMonthlyPaymentsBarSeries,
  computePagosKpisMinor,
  filterPagosHistory,
  formatLongSpanishDueDate,
  formatPaymentAxisTick,
  getNextUpcomingDueDateForCard,
  getShortPaymentMethodLabel,
} from './pagosView';

const cards: CreditCard[] = [
  {
    id: 'c_dop_1',
    ownerId: 'u1',
    name: 'Visa Popular',
    bank: 'Banco Popular',
    brand: 'Visa',
    lastFour: '4521',
    creditLimit: 100000,
    openingBalance: 25000,
    cutoffDay: 15,
    dueDay: 10,
    currency: 'DOP',
    annualInterestRate: 60,
    color: '#1D4ED8',
    status: 'Activa',
  },
  {
    id: 'c_usd_1',
    ownerId: 'u1',
    name: 'MC USD',
    bank: 'BHD',
    brand: 'Mastercard',
    lastFour: '7832',
    creditLimit: 5000,
    openingBalance: 500,
    cutoffDay: 20,
    dueDay: 15,
    currency: 'USD',
    annualInterestRate: 24,
    color: '#0F172A',
    status: 'Activa',
  },
];

const payments: LedgerPayment[] = [
  {
    id: 'p1',
    ownerId: 'u1',
    cardId: 'c_dop_1',
    date: '2026-12-20',
    billingPeriod: '2026-12',
    amountMinor: 1200000, // RD$ 12,000
    currency: 'DOP',
    method: 'Transferencia bancaria',
    sourceAccount: 'Cuenta de ahorros principal',
    reference: 'TRX-1',
    status: 'Contabilizado',
    idempotencyKey: 'p1',
    notes: '',
    amountUnit: 'minor',
  },
  {
    id: 'p2',
    ownerId: 'u1',
    cardId: 'c_dop_1',
    date: '2026-11-18',
    billingPeriod: '2026-11',
    amountMinor: 1000000, // RD$ 10,000
    currency: 'DOP',
    method: 'Depósito en sucursal',
    sourceAccount: 'Efectivo',
    reference: 'DEP-2',
    status: 'Contabilizado',
    idempotencyKey: 'p2',
    notes: '',
    amountUnit: 'minor',
  },
  {
    id: 'p3',
    ownerId: 'u1',
    cardId: 'c_dop_1',
    date: '2026-12-22',
    billingPeriod: '2026-12',
    amountMinor: 500000, // pending — excluded from totals & savings
    currency: 'DOP',
    method: 'Transferencia bancaria',
    sourceAccount: 'Cuenta corriente principal',
    reference: 'PEN-3',
    status: 'Pendiente',
    idempotencyKey: 'p3',
    notes: '',
    amountUnit: 'minor',
  },
  {
    id: 'p4',
    ownerId: 'u1',
    cardId: 'c_usd_1',
    date: '2026-12-10',
    billingPeriod: '2026-12',
    amountMinor: 20000, // US$ 200
    currency: 'USD',
    method: 'Pago en línea / App bancaria',
    sourceAccount: 'Cuenta en dólares (USD)',
    reference: 'USD-4',
    status: 'Contabilizado',
    idempotencyKey: 'p4',
    notes: '',
    amountUnit: 'minor',
  },
];

const txs: LedgerTransaction[] = [
  {
    id: 't1',
    ownerId: 'u1',
    cardId: 'c_dop_1',
    date: '2026-12-05',
    billingPeriod: '2026-12',
    merchant: 'Supermercado',
    description: 'Compra',
    category: 'Alimentación',
    amountMinor: 1000000, // RD$ 10,000
    currency: 'DOP',
    type: 'Compra',
    direction: 'charge',
    status: 'Contabilizado',
    installmentCount: 1,
    installmentsPaid: 0,
    idempotencyKey: 't1',
    notes: '',
    amountUnit: 'minor',
  },
];

test('computePagosKpisMinor isolates currencies, computes delta, pending balance, next due, and APR savings', () => {
  const dop = computePagosKpisMinor({
    cards,
    transactions: txs,
    ledgerPayments: payments,
    currency: 'DOP',
    period: '2026-12',
    todayIso: '2026-12-27',
  });

  assert.equal(dop.totalPaidCurrentMinor, 1200000);
  assert.equal(dop.totalPaidPreviousMinor, 1000000);
  assert.equal(dop.momDeltaPercent, 20);
  assert.equal(dop.paidCount, 1);
  // opening 25,000 + charge 10,000 - posted payments (12,000 + 10,000) = 13,000
  assert.equal(dop.pendingBalanceMinor, 1300000);
  // 12,000 * (60% / 12) = 12,000 * 5% = 600.00 -> 60000 minor
  assert.equal(dop.estimatedInterestSavingsMinor, 60000);
  assert.equal(dop.nextDue?.dueDate, '2027-01-10');
  assert.equal(dop.nextDue?.formattedDate, '10 de Enero, 2027');
});

test('getNextUpcomingDueDateForCard rolls across month and year boundaries safely', () => {
  assert.equal(getNextUpcomingDueDateForCard(10, '2026-12-27'), '2027-01-10');
  assert.equal(getNextUpcomingDueDateForCard(28, '2026-12-27'), '2026-12-28');
  assert.equal(getNextUpcomingDueDateForCard(31, '2026-01-31'), '2026-01-31');
  assert.equal(getNextUpcomingDueDateForCard(31, '2026-02-01'), '2026-02-28');
});

test('buildMonthlyPaymentsBarSeries builds exact 5-month series strictly by currency and posted status', () => {
  const series = buildMonthlyPaymentsBarSeries({
    payments,
    currency: 'DOP',
    currentPeriod: '2026-12',
    monthsCount: 5,
  });
  assert.equal(series.length, 5);
  assert.equal(series[0].period, '2026-08');
  assert.equal(series[3].period, '2026-11');
  assert.equal(series[3].amountMinor, 1000000);
  assert.equal(series[4].period, '2026-12');
  assert.equal(series[4].amountMinor, 1200000);
  assert.equal(series[4].formattedValue, 'RD$ 12,000');
});

test('filterPagosHistory filters by currency, method, status, and search text newest first', () => {
  const map = new Map(cards.map((c) => [c.id, c]));
  const res = filterPagosHistory(
    payments,
    {
      currency: 'DOP',
      period: 'ALL',
      cardId: 'ALL',
      method: 'ALL',
      status: 'Contabilizado',
      search: 'dep-2',
    },
    map,
  );
  assert.equal(res.length, 1);
  assert.equal(res[0].id, 'p2');
});

test('formatting helpers shorten payment methods, format Spanish due dates, and axis ticks', () => {
  assert.equal(getShortPaymentMethodLabel('Transferencia bancaria'), 'Transferencia');
  assert.equal(getShortPaymentMethodLabel('Depósito en sucursal'), 'Depósito');
  assert.equal(getShortPaymentMethodLabel('Pago en línea / App bancaria'), 'Pago en Línea');
  assert.equal(formatLongSpanishDueDate('2027-01-10'), '10 de Enero, 2027');
  assert.equal(formatPaymentAxisTick(0, 'DOP'), 'RD$ 0');
  assert.equal(formatPaymentAxisTick(20000, 'DOP'), 'RD$ 20K');
  assert.equal(formatPaymentAxisTick(1500, 'USD'), 'US$ 1.5K');
});
