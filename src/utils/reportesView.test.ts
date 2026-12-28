import assert from 'node:assert/strict';
import test from 'node:test';
import type { CreditCard } from '../types/finance';
import type { IncomeRecord, ReserveMovementRecord } from '../types/planning';
import type { LedgerTransaction } from '../types/transaction';
import {
  buildAvailableReportPeriods,
  computeReportesDashboardSummary,
  formatReportPeriodLabel,
  formatShortBarValue,
} from './reportesView';

const SAMPLE_CARDS: CreditCard[] = [
  {
    id: 'c1',
    ownerId: 'u1',
    name: 'Popular Oro',
    bank: 'Banco Popular',
    brand: 'Visa',
    lastFour: '4521',
    currency: 'DOP',
    creditLimit: 100000,
    openingBalance: 0,
    cutoffDay: 15,
    dueDay: 5,
    annualInterestRate: 60,
    color: '#1D4ED8',
    status: 'Activa',
  },
];

const SAMPLE_TXS: LedgerTransaction[] = [
  {
    id: 't1',
    ownerId: 'u1',
    cardId: 'c1',
    date: '2026-12-03',
    billingPeriod: '2026-12',
    merchant: 'Supermercado Nacional',
    description: 'Despensa',
    category: 'Alimentación',
    amountMinor: 850000,
    amountUnit: 'minor',
    currency: 'DOP',
    type: 'Compra',
    direction: 'charge',
    status: 'Contabilizado',
    installmentCount: 1,
    installmentsPaid: 0,
    idempotencyKey: 't1',
    notes: '',
  },
  {
    id: 't2',
    ownerId: 'u1',
    cardId: 'c1',
    date: '2026-12-06',
    billingPeriod: '2026-12',
    merchant: 'Claro',
    description: 'Internet',
    category: 'Servicios',
    amountMinor: 720000,
    amountUnit: 'minor',
    currency: 'DOP',
    type: 'Compra',
    direction: 'charge',
    status: 'Contabilizado',
    installmentCount: 1,
    installmentsPaid: 0,
    idempotencyKey: 't2',
    notes: '',
  },
  {
    id: 't3',
    ownerId: 'u1',
    cardId: 'c1',
    date: '2026-11-10',
    billingPeriod: '2026-11',
    merchant: 'Bravo',
    description: 'Mercado',
    category: 'Alimentación',
    amountMinor: 1000000,
    amountUnit: 'minor',
    currency: 'DOP',
    type: 'Compra',
    direction: 'charge',
    status: 'Contabilizado',
    installmentCount: 1,
    installmentsPaid: 0,
    idempotencyKey: 't3',
    notes: '',
  },
  {
    id: 't4',
    ownerId: 'u1',
    cardId: 'c1',
    date: '2026-12-09',
    billingPeriod: '2026-12',
    merchant: 'Amazon',
    description: 'USD order',
    category: 'Tecnología',
    amountMinor: 12000,
    amountUnit: 'minor',
    currency: 'USD',
    type: 'Compra',
    direction: 'charge',
    status: 'Contabilizado',
    installmentCount: 1,
    installmentsPaid: 0,
    idempotencyKey: 't4',
    notes: '',
  },
];

const SAMPLE_INCOMES: IncomeRecord[] = [
  {
    id: 'i1',
    ownerId: 'u1',
    name: 'Salario',
    category: 'Salario',
    amountMinor: 6500000,
    currency: 'DOP',
    date: '2026-12-01',
    billingPeriod: '2026-12',
    frequency: 'Mensual',
    description: 'Nómina',
    status: 'Recibido',
    reconciled: true,
    idempotencyKey: 'i1',
    amountUnit: 'minor',
  },
  {
    id: 'i2',
    ownerId: 'u1',
    name: 'Salario Nov',
    category: 'Salario',
    amountMinor: 5800000,
    currency: 'DOP',
    date: '2026-11-01',
    billingPeriod: '2026-11',
    frequency: 'Mensual',
    description: 'Nómina',
    status: 'Recibido',
    reconciled: true,
    idempotencyKey: 'i2',
    amountUnit: 'minor',
  },
];

const SAMPLE_RMOVS: ReserveMovementRecord[] = [
  {
    id: 'rm1',
    ownerId: 'u1',
    reserveId: 'r1',
    type: 'contribution',
    amountMinor: 950000,
    currency: 'DOP',
    date: '2026-12-05',
    cardId: 'c1',
    idempotencyKey: 'rm1',
    notes: 'Ahorro',
    amountUnit: 'minor',
  },
];

test('computeReportesDashboardSummary computes KPIs, MoM deltas, savings rate, donut slices, and 5-month series', () => {
  const summary = computeReportesDashboardSummary({
    cards: SAMPLE_CARDS,
    transactions: SAMPLE_TXS,
    payments: [],
    incomes: SAMPLE_INCOMES,
    reserves: [],
    reserveMovements: SAMPLE_RMOVS,
    budgets: [],
    statements: [],
    currency: 'DOP',
    period: '2026-12',
  });

  assert.equal(summary.periodLabel, 'Dic. 2026');
  assert.equal(summary.totalSpentMinor, 1570000);
  assert.equal(summary.spentDeltaPercent, 57);
  assert.equal(summary.totalIncomeMinor, 6500000);
  assert.equal(summary.incomeDeltaPercent, 12);
  assert.equal(summary.balanceMinor, 4930000);
  assert.equal(summary.savingsMinor, 950000);
  assert.equal(summary.savingsRatePercent, 15);
  assert.equal(summary.healthStatus, 'excellent');
  assert.equal(summary.categorySlices.length, 2);
  assert.equal(summary.categorySlices[0].category, 'Alimentación');
  assert.equal(summary.evolutionSeries.length, 5);
  assert.equal(summary.evolutionSeries[4].label, 'Dic');
});

test('formatting helpers and buildAvailableReportPeriods produce crisp sorted periods', () => {
  assert.equal(formatReportPeriodLabel('2026-12'), 'Dic. 2026');
  assert.equal(formatShortBarValue(65000), '65K');
  assert.equal(formatShortBarValue(0), '');

  const periods = buildAvailableReportPeriods({
    transactions: SAMPLE_TXS,
    payments: [],
    incomes: SAMPLE_INCOMES,
    currentPeriod: '2026-12',
  });
  assert.ok(periods.includes('2026-12'));
  assert.ok(periods.includes('2026-11'));
  assert.equal(periods[0], '2026-12');
});
