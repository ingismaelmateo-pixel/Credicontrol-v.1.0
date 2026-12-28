import assert from 'node:assert/strict';
import test from 'node:test';
import type { CreditCard, MonthlyBudget } from '../types/finance';
import type { IncomeRecord, ReserveRecord } from '../types/planning';
import type { StatementRecord } from '../types/statement';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import {
  computeDashboardAnalyticsMinor,
  createDefaultReportFilters,
  filterPaymentsByReport,
  filterTransactionsByReport,
  resolveFilterDateBounds,
} from './analytics';

function makeCard(overrides: Partial<CreditCard> = {}): CreditCard {
  return {
    id: 'c_dop_1',
    ownerId: 'u1',
    name: 'Popular Oro',
    bank: 'Banco Popular',
    brand: 'Visa',
    lastFour: '1111',
    lastFourDigits: '1111',
    creditLimit: 100000,
    openingBalance: 10000,
    creditLimitMinor: 10000000,
    openingBalanceMinor: 1000000,
    amountUnit: 'minor',
    cutoffDay: 15,
    dueDay: 5,
    paymentDueDay: 5,
    currency: 'DOP',
    annualInterestRate: 60,
    color: '#0F172A',
    status: 'Activa',
    ...overrides,
  };
}

function makeTx(overrides: Partial<LedgerTransaction> = {}): LedgerTransaction {
  return {
    id: 'tx_1',
    ownerId: 'u1',
    cardId: 'c_dop_1',
    date: '2026-06-10',
    billingPeriod: '2026-06',
    merchant: 'Supermercado',
    description: 'Compra',
    category: 'Alimentación',
    amountMinor: 500000, // 5,000.00
    currency: 'DOP',
    type: 'Compra',
    direction: 'charge',
    status: 'Contabilizado',
    installmentCount: 1,
    installmentsPaid: 0,
    idempotencyKey: 'tx_1',
    notes: '',
    amountUnit: 'minor',
    ...overrides,
  };
}

function makePay(overrides: Partial<LedgerPayment> = {}): LedgerPayment {
  return {
    id: 'pay_1',
    ownerId: 'u1',
    cardId: 'c_dop_1',
    date: '2026-06-12',
    billingPeriod: '2026-06',
    amountMinor: 400000, // 4,000.00
    currency: 'DOP',
    method: 'Transferencia bancaria',
    sourceAccount: 'Cuenta corriente',
    reference: 'REF1',
    status: 'Contabilizado',
    idempotencyKey: 'pay_1',
    notes: '',
    amountUnit: 'minor',
    ...overrides,
  };
}

test('isolates DOP and USD strictly across KPIs, charts, and validations', () => {
  const dopCard = makeCard({ id: 'c_dop', currency: 'DOP', creditLimitMinor: 10000000, openingBalanceMinor: 1000000 });
  const usdCard = makeCard({
    id: 'c_usd',
    name: 'Infinite USD',
    bank: 'Banreservas',
    currency: 'USD',
    creditLimitMinor: 200000, // 2,000.00
    openingBalanceMinor: 20000, // 200.00
  });

  const txs: LedgerTransaction[] = [
    makeTx({ id: 'tx_d1', idempotencyKey: 'tx_d1', cardId: 'c_dop', currency: 'DOP', amountMinor: 500000, date: '2026-06-05' }),
    makeTx({ id: 'tx_u1', idempotencyKey: 'tx_u1', cardId: 'c_usd', currency: 'USD', amountMinor: 15000, date: '2026-06-06', category: 'Tecnología' }),
  ];
  const pays: LedgerPayment[] = [
    makePay({ id: 'pay_d1', idempotencyKey: 'pay_d1', cardId: 'c_dop', currency: 'DOP', amountMinor: 300000, date: '2026-06-08' }),
    makePay({ id: 'pay_u1', idempotencyKey: 'pay_u1', cardId: 'c_usd', currency: 'USD', amountMinor: 10000, date: '2026-06-09' }),
  ];

  const dopRes = computeDashboardAnalyticsMinor({
    cards: [dopCard, usdCard],
    transactions: txs,
    payments: pays,
    incomes: [],
    reserves: [],
    budgets: [],
    statements: [],
    currency: 'DOP',
    period: '2026-06',
  });

  const usdRes = computeDashboardAnalyticsMinor({
    cards: [dopCard, usdCard],
    transactions: txs,
    payments: pays,
    incomes: [],
    reserves: [],
    budgets: [],
    statements: [],
    currency: 'USD',
    period: '2026-06',
  });

  // DOP: 10,000 + 5,000 - 3,000 = 12,000.00 (1,200,000 minor)
  assert.equal(dopRes.totalDebtMinor, 1200000);
  assert.equal(dopRes.monthlyConsumptionsMinor, 500000);
  assert.equal(dopRes.monthlyPaymentsMinor, 300000);
  assert.equal(dopRes.consistency.debtDeltaMinor, 0);

  // USD: 200 + 150 - 100 = 250.00 (25,000 minor)
  assert.equal(usdRes.totalDebtMinor, 25000);
  assert.equal(usdRes.monthlyConsumptionsMinor, 15000);
  assert.equal(usdRes.monthlyPaymentsMinor, 10000);
  assert.equal(usdRes.consistency.debtDeltaMinor, 0);
});

test('never double-counts installment purchases, excludes Pendiente/Revertido, and subtracts credits', () => {
  const card = makeCard({ openingBalanceMinor: 0, creditLimitMinor: 10000000 });
  const txs: LedgerTransaction[] = [
    // 6-installment purchase of RD$ 12,000.00 (principal counted ONCE)
    makeTx({
      id: 'tx_inst',
      idempotencyKey: 'tx_inst',
      date: '2026-06-05',
      amountMinor: 1200000,
      installmentCount: 6,
      installmentsPaid: 1,
      category: 'Tecnología',
    }),
    // Refund of RD$ 2,000.00 reduces net spend & debt
    makeTx({
      id: 'tx_ref',
      idempotencyKey: 'tx_ref',
      date: '2026-06-07',
      amountMinor: 200000,
      type: 'Devolución',
      direction: 'credit',
      category: 'Tecnología',
    }),
    // Pending charge should NOT affect posted debt or monthly posted spend
    makeTx({
      id: 'tx_pend',
      idempotencyKey: 'tx_pend',
      date: '2026-06-08',
      amountMinor: 900000,
      status: 'Pendiente',
    }),
    // Reversed charge should NOT affect posted debt or monthly posted spend
    makeTx({
      id: 'tx_rev',
      idempotencyKey: 'tx_rev',
      date: '2026-06-09',
      amountMinor: 700000,
      status: 'Revertido',
    }),
  ];

  const analytics = computeDashboardAnalyticsMinor({
    cards: [card],
    transactions: txs,
    payments: [],
    incomes: [],
    reserves: [],
    budgets: [],
    statements: [],
    currency: 'DOP',
    period: '2026-06',
  });

  // 12,000 - 2,000 = 10,000.00 (1,000,000 minor)
  assert.equal(analytics.totalDebtMinor, 1000000);
  assert.equal(analytics.monthlyConsumptionsMinor, 1000000);
  assert.equal(analytics.monthlyChargesMinor, 1200000);
  assert.equal(analytics.monthlyCreditsMinor, 200000);
  assert.equal(analytics.consistency.installmentPurchasesCount, 1);
  assert.equal(analytics.consistency.installmentPrincipalMinor, 1200000);
  assert.equal(analytics.consistency.pendingMovementsCount, 1);
  assert.equal(analytics.consistency.reversedMovementsCount, 1);
  assert.equal(analytics.consistency.debtDeltaMinor, 0);
});

test('computes all 7 Recharts datasets consistently including balance evolution and income vs expense', () => {
  const period = '2026-06';
  const cards: CreditCard[] = [
    makeCard({
      id: 'c_dop_1',
      name: 'Tarjeta DOP 1',
      bank: 'Banco Popular',
      currency: 'DOP',
      creditLimitMinor: 12000000,
      openingBalanceMinor: 1000000,
    }),
    makeCard({
      id: 'c_dop_2',
      name: 'Tarjeta DOP 2',
      bank: 'Banco BHD',
      lastFour: '2222',
      currency: 'DOP',
      creditLimitMinor: 8000000,
      openingBalanceMinor: 0,
    }),
  ];
  const txs: LedgerTransaction[] = [
    makeTx({ id: 'tx_1', idempotencyKey: 'tx_1', cardId: 'c_dop_1', date: '2026-06-05', category: 'Alimentación', amountMinor: 500000 }),
    makeTx({ id: 'tx_2', idempotencyKey: 'tx_2', cardId: 'c_dop_1', date: '2026-06-08', category: 'Transporte', amountMinor: 300000 }),
    makeTx({ id: 'tx_3', idempotencyKey: 'tx_3', cardId: 'c_dop_2', date: '2026-06-10', category: 'Servicios', amountMinor: 250000 }),
  ];
  const pays: LedgerPayment[] = [
    makePay({ id: 'pay_1', idempotencyKey: 'pay_1', cardId: 'c_dop_1', date: '2026-06-12', amountMinor: 400000 }),
  ];
  const incomes: IncomeRecord[] = [
    {
      id: 'inc_1',
      ownerId: 'u_test',
      name: 'Nómina mensual',
      date: '2026-06-01',
      billingPeriod: period,
      amountMinor: 9000000,
      currency: 'DOP',
      category: 'Salario',
      frequency: 'Mensual',
      status: 'Recibido',
      reconciled: false,
      description: 'Ingreso mensual',
      idempotencyKey: 'inc_1',
      amountUnit: 'minor',
    },
  ];
  const reserves: ReserveRecord[] = [
    {
      id: 'res_1',
      ownerId: 'u_test',
      name: 'Fondo pago junio',
      cardId: 'c_dop_1',
      currency: 'DOP',
      targetAmountMinor: 1000000,
      accumulatedAmountMinor: 600000,
      targetDate: '2026-06-30',
      status: 'Activa',
      notes: '',
      amountUnit: 'minor',
    },
  ];
  const budgets: MonthlyBudget[] = [
    {
      id: 'bud_1',
      ownerId: 'u_test',
      month: period,
      currency: 'DOP',
      category: 'Alimentación',
      limitAmount: 10000,
    },
  ];
  const statementRecords: StatementRecord[] = [
    {
      id: 'st_1',
      ownerId: 'u_test',
      cardId: 'c_dop_1',
      period,
      currency: 'DOP',
      cycleStartDate: '2026-05-16',
      cutoffDate: '2026-06-15',
      dueDate: '2026-07-05',
      datesConfirmedFromBank: true,
      previousBalanceMinor: 1000000,
      bankPurchasesMinor: 800000,
      bankPaymentsMinor: 400000,
      bankCreditsMinor: 0,
      bankInterestMinor: 0,
      bankFeesMinor: 0,
      bankBalanceAtCutoffMinor: 1400000,
      minimumPaymentMinor: 140000,
      fullPaymentToAvoidInterestMinor: 1400000,
      reconciliationStatus: 'reconciled',
      unidentifiedItems: [],
      attachment: null,
      reconciledSnapshot: null,
      reconciledAt: '2026-06-16T12:00:00.000Z',
      notes: '',
      amountUnit: 'minor',
    },
    {
      id: 'st_2',
      ownerId: 'u_test',
      cardId: 'c_dop_2',
      period,
      currency: 'DOP',
      cycleStartDate: '2026-05-16',
      cutoffDate: '2026-06-15',
      dueDate: '2026-07-05',
      datesConfirmedFromBank: true,
      previousBalanceMinor: 0,
      bankPurchasesMinor: 250000,
      bankPaymentsMinor: 0,
      bankCreditsMinor: 0,
      bankInterestMinor: 0,
      bankFeesMinor: 0,
      bankBalanceAtCutoffMinor: 315000,
      minimumPaymentMinor: 50000,
      fullPaymentToAvoidInterestMinor: 315000,
      reconciliationStatus: 'in_review',
      unidentifiedItems: [],
      attachment: null,
      reconciledSnapshot: null,
      reconciledAt: null,
      notes: '',
      amountUnit: 'minor',
    },
  ];

  const analytics = computeDashboardAnalyticsMinor({
    cards,
    transactions: txs,
    payments: pays,
    incomes,
    reserves,
    budgets,
    statements: statementRecords,
    currency: 'DOP',
    period,
    monthsWindow: 6,
  });

  assert.equal(analytics.monthlyConsumptionsSeries.length, 6);
  assert.equal(analytics.monthlyPaymentsSeries.length, 6);
  assert.equal(analytics.incomeVsExpenseSeries.length, 6);
  assert.equal(analytics.balanceEvolutionSeries.length, 6);
  assert.ok(analytics.categorySpendSeries.length >= 3);
  assert.equal(analytics.debtByCardSeries.length, 2);
  assert.equal(analytics.creditUtilizationSeries.length, 2);

  const latestBalancePoint = analytics.balanceEvolutionSeries[analytics.balanceEvolutionSeries.length - 1];
  assert.equal(latestBalancePoint.deudaCierreMinor, analytics.totalDebtMinor);

  assert.equal(analytics.consistency.debtDeltaMinor, 0);
  assert.equal(analytics.consistency.statementsCount, 2);
  assert.equal(analytics.consistency.reconciledStatementsCount, 1);
  assert.equal(analytics.consistency.statementsWithDifferenceCount, 1);
  assert.equal(analytics.consistency.totalStatementDifferenceMinor, 65000);
  assert.equal(analytics.consistency.status, 'warning');
});

test('report filters accurately apply month, year, custom range, bank, category, and movement type', () => {
  const cards: CreditCard[] = [
    makeCard({ id: 'c1', bank: 'Banco Popular', currency: 'DOP' }),
    makeCard({ id: 'c2', bank: 'Banco BHD', currency: 'DOP', lastFour: '2222' }),
  ];

  const txs: LedgerTransaction[] = [
    makeTx({ id: 't1', idempotencyKey: 't1', cardId: 'c1', date: '2026-05-10', category: 'Alimentación', type: 'Compra', amountMinor: 100000 }),
    makeTx({ id: 't2', idempotencyKey: 't2', cardId: 'c2', date: '2026-06-15', category: 'Combustible', type: 'Compra', amountMinor: 200000 }),
    makeTx({ id: 't3', idempotencyKey: 't3', cardId: 'c2', date: '2025-12-20', category: 'Combustible', type: 'Comisión', amountMinor: 50000 }),
  ];

  const pays: LedgerPayment[] = [
    makePay({ id: 'p1', idempotencyKey: 'p1', cardId: 'c2', date: '2026-06-18', amountMinor: 150000 }),
  ];

  const base = createDefaultReportFilters('DOP');

  // Custom date bounds sorting safety (swapped start/end handled gracefully)
  const swappedBounds = resolveFilterDateBounds({
    periodMode: 'custom',
    month: '2026-06',
    year: '2026',
    startDate: '2026-06-30',
    endDate: '2026-05-01',
  });
  assert.equal(swappedBounds.startDate, '2026-05-01');
  assert.equal(swappedBounds.endDate, '2026-06-30');

  // Year 2026 + Bank BHD + Category Combustible
  const filteredTx = filterTransactionsByReport(txs, cards, {
    ...base,
    periodMode: 'year',
    year: '2026',
    bank: 'Banco BHD',
    category: 'Combustible',
  });
  assert.equal(filteredTx.length, 1);
  assert.equal(filteredTx[0].id, 't2');

  // Payments excluded when movementType is 'Compra' or category !== 'ALL'
  const filteredPaysByCategory = filterPaymentsByReport(pays, cards, {
    ...base,
    periodMode: 'year',
    year: '2026',
    category: 'Combustible',
  });
  assert.equal(filteredPaysByCategory.length, 0);

  const filteredPaysOnly = filterPaymentsByReport(pays, cards, {
    ...base,
    periodMode: 'year',
    year: '2026',
    movementType: 'Pago',
    category: 'ALL',
  });
  assert.equal(filteredPaysOnly.length, 1);
  assert.equal(filteredPaysOnly[0].id, 'p1');
});
