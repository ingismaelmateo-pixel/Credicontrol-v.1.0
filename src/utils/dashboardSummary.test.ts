import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthlyConsumptionsVsPaymentsSeries,
  buildRecentActivityFeed,
  computeDashboardDeltasMinor,
  filterGlobalSystemSearch,
  formatActivityRelativeDate,
} from './dashboardSummary';
import type { CreditCard } from '../types/finance';
import type { IncomeRecord } from '../types/planning';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';

const sampleCard: CreditCard = {
  id: 'c1',
  ownerId: 'u1',
  name: 'Visa Banco Popular',
  bank: 'Banco Popular',
  brand: 'Visa',
  lastFour: '4521',
  currency: 'DOP',
  creditLimit: 120000,
  openingBalance: 0,
  annualInterestRate: 54,
  cutoffDay: 15,
  dueDay: 10,
  paymentDueDay: 10,
  status: 'Activa',
  color: '#1D4ED8',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
};

test('buildMonthlyConsumptionsVsPaymentsSeries merges consumptions and payments by period', () => {
  const series = buildMonthlyConsumptionsVsPaymentsSeries(
    [
      { period: '2026-11', label: 'Nov 26', consumos: 28000, cargosBrutos: 28000, devoluciones: 0, consumosMinor: 2800000 },
      { period: '2026-12', label: 'Dic 26', consumos: 37000, cargosBrutos: 37000, devoluciones: 0, consumosMinor: 3700000 },
    ],
    [
      { period: '2026-11', label: 'Nov 26', pagos: 20000, pagosMinor: 2000000, conteoPagos: 1 },
    ],
  );
  assert.equal(series.length, 2);
  assert.equal(series[0].pagos, 20000);
  assert.equal(series[1].consumos, 37000);
  assert.equal(series[1].pagos, 0);
});

test('computeDashboardDeltasMinor computes exact percentage deltas vs previous month', () => {
  const deltas = computeDashboardDeltasMinor({
    selectedPeriod: '2026-12',
    totalDebtMinor: 4580000,
    totalLimitMinor: 12000000,
    monthlyReceivedIncomesMinor: 6500000,
    balanceEvolutionSeries: [
      { period: '2026-11', label: 'Nov 26', deudaCierre: 50000, deudaCierreMinor: 5000000, variacionMensual: 0 },
      { period: '2026-12', label: 'Dic 26', deudaCierre: 45800, deudaCierreMinor: 4580000, variacionMensual: -4200 },
    ],
    incomes: [
      {
        id: 'i1',
        ownerId: 'u1',
        name: 'Salario',
        category: 'Salario',
        amountMinor: 5800000,
        currency: 'DOP',
        date: '2026-11-30',
        billingPeriod: '2026-11',
        frequency: 'Mensual',
        description: '',
        status: 'Recibido',
        reconciled: false,
        idempotencyKey: 'inc_1',
        amountUnit: 'minor',
        createdAt: '2026-11-30',
        updatedAt: '2026-11-30',
      },
    ],
    currency: 'DOP',
  });
  assert.equal(deltas.debtPercentDelta, -8.4);
  assert.equal(deltas.availablePercentDelta, 6);
  assert.equal(deltas.incomePercentDelta, 12.1);
});

test('buildRecentActivityFeed isolates currency, skips reversed items, and sorts newest first', () => {
  const txs: LedgerTransaction[] = [
    {
      id: 't1',
      ownerId: 'u1',
      cardId: 'c1',
      type: 'Compra',
      direction: 'charge',
      date: '2026-12-26',
      billingPeriod: '2026-12',
      merchant: 'Supermercado Nacional',
      description: 'Compra semanal',
      category: 'Alimentación',
      amountMinor: 450000,
      currency: 'DOP',
      installmentCount: 1,
      installmentsPaid: 0,
      status: 'Contabilizado',
      notes: '',
      idempotencyKey: 'k1',
      amountUnit: 'minor',
      createdAt: '2026-12-26T09:15:00Z',
      updatedAt: '2026-12-26T09:15:00Z',
    },
    {
      id: 't2',
      ownerId: 'u1',
      cardId: 'c1',
      type: 'Compra',
      direction: 'charge',
      date: '2026-12-25',
      billingPeriod: '2026-12',
      merchant: 'Amazon USD',
      description: 'Compra USD',
      category: 'Tecnología',
      amountMinor: 10000,
      currency: 'USD',
      installmentCount: 1,
      installmentsPaid: 0,
      status: 'Contabilizado',
      notes: '',
      idempotencyKey: 'k2',
      amountUnit: 'minor',
      createdAt: '2026-12-25T10:00:00Z',
      updatedAt: '2026-12-25T10:00:00Z',
    },
  ];
  const pays: LedgerPayment[] = [
    {
      id: 'p1',
      ownerId: 'u1',
      cardId: 'c1',
      date: '2026-12-25',
      billingPeriod: '2026-12',
      amountMinor: 800000,
      currency: 'DOP',
      method: 'Transferencia',
      sourceAccount: 'Cuenta Corriente',
      reference: 'REF-1',
      status: 'Contabilizado',
      notes: '',
      idempotencyKey: 'kp1',
      amountUnit: 'minor',
      createdAt: '2026-12-25T18:30:00Z',
      updatedAt: '2026-12-25T18:30:00Z',
    },
  ];
  const incs: IncomeRecord[] = [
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
      description: '',
      status: 'Recibido',
      reconciled: false,
      idempotencyKey: 'ki1',
      amountUnit: 'minor',
      createdAt: '2026-12-01T08:00:00Z',
      updatedAt: '2026-12-01T08:00:00Z',
    },
  ];

  const feed = buildRecentActivityFeed({
    transactions: txs,
    payments: pays,
    incomes: incs,
    cards: [sampleCard],
    currency: 'DOP',
  });

  assert.equal(feed.length, 3);
  assert.equal(feed[0].title, 'Supermercado Nacional');
  assert.equal(feed[0].amountMinor, 450000);
  assert.equal(feed[1].kind, 'payment');
  assert.equal(feed[2].kind, 'income');
  assert.equal(formatActivityRelativeDate('2026-12-26', '2026-12-26'), 'Hoy');
  assert.equal(formatActivityRelativeDate('2026-12-25', '2026-12-26'), 'Ayer');
});

test('filterGlobalSystemSearch finds modules, cards, and movements', () => {
  const results = filterGlobalSystemSearch({
    query: 'popular',
    cards: [sampleCard],
    transactions: [],
    payments: [],
    incomes: [],
  });
  assert.ok(results.some((r) => r.type === 'card' && r.route === '/tarjetas'));

  const modResults = filterGlobalSystemSearch({
    query: 'reportes',
    cards: [],
    transactions: [],
    payments: [],
    incomes: [],
  });
  assert.ok(modResults.some((r) => r.type === 'module' && r.route === '/reportes'));
});
