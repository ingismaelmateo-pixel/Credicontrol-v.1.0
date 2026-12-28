import test from 'node:test';
import assert from 'node:assert/strict';
import type { CreditCard, MonthlyBudget } from '../types/finance';
import type { ReserveRecord } from '../types/planning';
import type { StatementRecord } from '../types/statement';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import {
  buildAlertDedupeKey,
  daysBetweenIso,
  evaluateFinancialAlerts,
  getSantoDomingoNow,
  isWithinAllowedHours,
  resolveAlertPreferences,
} from './alerts';

const baseCard: CreditCard = {
  id: 'card_pop',
  ownerId: 'uid_1',
  name: 'Popular Oro',
  bank: 'Banco Popular',
  brand: 'Visa',
  lastFour: '4821',
  creditLimit: 100000,
  openingBalance: 0,
  creditLimitMinor: 10000000,
  openingBalanceMinor: 0,
  amountUnit: 'minor',
  cutoffDay: 15,
  dueDay: 5,
  currency: 'DOP',
  annualInterestRate: 60,
  color: '#0F172A',
  status: 'Activa',
};

test('getSantoDomingoNow converts UTC timestamps strictly to AST (UTC-4)', () => {
  // 2026-12-27 02:30 UTC is 2026-12-26 22:30 in America/Santo_Domingo!
  const dt = new Date('2026-12-27T02:30:00.000Z');
  const local = getSantoDomingoNow(dt);
  assert.equal(local.isoDate, '2026-12-26');
  assert.equal(local.period, '2026-12');
  assert.equal(local.hour, 22);
  assert.equal(local.minute, 30);
});

test('isWithinAllowedHours handles daytime and overnight windows', () => {
  assert.equal(isWithinAllowedHours(9, 0, '08:00', '21:00'), true);
  assert.equal(isWithinAllowedHours(21, 0, '08:00', '21:00'), false);
  assert.equal(isWithinAllowedHours(23, 30, '22:00', '07:00'), true);
  assert.equal(isWithinAllowedHours(12, 0, '22:00', '07:00'), false);
  assert.equal(isWithinAllowedHours(3, 0, '08:00', '08:00'), true); // 24h
});

test('daysBetweenIso calculates exact day deltas across month and year boundaries', () => {
  assert.equal(daysBetweenIso('2026-12-30', '2027-01-05'), 6);
  assert.equal(daysBetweenIso('2026-12-15', '2026-12-15'), 0);
  assert.equal(daysBetweenIso('2026-12-20', '2026-12-15'), -5);
});

test('buildAlertDedupeKey produces deterministic Firestore-safe IDs', () => {
  const k1 = buildAlertDedupeKey('uid_1', 'due_today', 'card_pop', '2027-01-05');
  const k2 = buildAlertDedupeKey('uid_1', 'due_today', 'card_pop', '2027-01-05');
  const k3 = buildAlertDedupeKey('uid_1', 'due_today', 'card_pop', '2027-02-05');
  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
  assert.match(k1, /^[a-zA-Z0-9_-]{1,128}$/);
});

test('evaluateFinancialAlerts triggers all required alert categories and deduplicates', () => {
  const referenceDate = new Date('2026-12-15T14:00:00.000Z'); // 2026-12-15 10:00 AST

  const cardDueToday: CreditCard = {
    ...baseCard,
    id: 'card_due',
    name: 'Card Due',
    cutoffDay: 15,
    dueDay: 15,
    openingBalance: 85000,
    openingBalanceMinor: 8500000, // 85% utilization & 15% available (<= 25%)
  };

  const cardUtil50: CreditCard = {
    ...baseCard,
    id: 'card_50',
    name: 'Card 50',
    cutoffDay: 18, // 3 days away
    dueDay: 20, // 5 days away (<= 7)
    openingBalance: 60000,
    openingBalanceMinor: 6000000, // 60% utilization
  };

  const budgets: MonthlyBudget[] = [
    { id: 'bud_80', ownerId: 'uid_1', category: 'Alimentación', month: '2026-12', currency: 'DOP', limitAmount: 10000 },
    { id: 'bud_100', ownerId: 'uid_1', category: 'Tecnología', month: '2026-12', currency: 'DOP', limitAmount: 5000 },
  ];

  const transactions: LedgerTransaction[] = [
    {
      id: 'tx_1', ownerId: 'uid_1', cardId: 'card_due', date: '2026-12-05', billingPeriod: '2026-12',
      merchant: 'Super', description: 'Alimentos', category: 'Alimentación', amountMinor: 850000,
      currency: 'DOP', type: 'Compra', direction: 'charge', status: 'Contabilizado',
      installmentCount: 1, installmentsPaid: 0, idempotencyKey: 'tx_1', notes: '', amountUnit: 'minor',
    },
    {
      id: 'tx_2', ownerId: 'uid_1', cardId: 'card_due', date: '2026-12-06', billingPeriod: '2026-12',
      merchant: 'Tech', description: 'Laptop', category: 'Tecnología', amountMinor: 520000,
      currency: 'DOP', type: 'Compra', direction: 'charge', status: 'Contabilizado',
      installmentCount: 1, installmentsPaid: 0, idempotencyKey: 'tx_2', notes: '', amountUnit: 'minor',
    },
  ];

  const payments: LedgerPayment[] = [
    {
      id: 'pay_pending', ownerId: 'uid_1', cardId: 'card_50', date: '2026-12-14', billingPeriod: '2026-12',
      amountMinor: 1000000, currency: 'DOP', method: 'Transferencia', sourceAccount: 'Banco',
      reference: 'REF-1', status: 'Pendiente', idempotencyKey: 'pay_pending', notes: '', amountUnit: 'minor',
    },
  ];

  const reserves: ReserveRecord[] = [
    {
      id: 'res_1', ownerId: 'uid_1', name: 'Reserva Popular', cardId: 'card_due',
      targetAmountMinor: 5000000, accumulatedAmountMinor: 2000000, currency: 'DOP',
      targetDate: '2026-12-20', status: 'Activa', notes: '', amountUnit: 'minor',
    },
  ];

  const statements: StatementRecord[] = [];
  const alerts = evaluateFinancialAlerts({
    userId: 'uid_1',
    cards: [cardDueToday, cardUtil50],
    transactions,
    payments,
    statements,
    budgets,
    reserves,
    referenceDate,
    preferences: resolveAlertPreferences({ alertDaysBeforeDue: 7, alertDaysBeforeCutoff: 5, lowAvailabilityThreshold: 25 }),
  });

  const types = new Set(alerts.map((a) => a.type));
  assert.ok(types.has('due_today'), 'Expected due_today alert');
  assert.ok(types.has('due_soon'), 'Expected due_soon alert');
  assert.ok(types.has('cutoff_soon'), 'Expected cutoff_soon alert');
  assert.ok(types.has('utilization_80'), 'Expected utilization_80 alert');
  assert.ok(types.has('utilization_50'), 'Expected utilization_50 alert');
  assert.ok(types.has('low_availability'), 'Expected low_availability alert');
  assert.ok(types.has('budget_80'), 'Expected budget_80 alert');
  assert.ok(types.has('budget_100'), 'Expected budget_100 alert');
  assert.ok(types.has('reserve_incomplete'), 'Expected reserve_incomplete alert');
  assert.ok(types.has('pending_payment'), 'Expected pending_payment alert');

  // Verify every ID is unique (no duplicates)
  assert.equal(new Set(alerts.map((a) => a.id)).size, alerts.length);

  // Re-running with exact same inputs yields identical dedupe keys
  const alerts2 = evaluateFinancialAlerts({
    userId: 'uid_1',
    cards: [cardDueToday, cardUtil50],
    transactions,
    payments,
    statements,
    budgets,
    reserves,
    referenceDate,
  });
  assert.deepEqual(
    alerts.map((a) => a.id),
    alerts2.map((a) => a.id),
  );
});

test('evaluateFinancialAlerts honors disabled toggles cleanly', () => {
  const alerts = evaluateFinancialAlerts({
    userId: 'uid_1',
    cards: [{ ...baseCard, openingBalance: 90000, openingBalanceMinor: 9000000, cutoffDay: 15, dueDay: 15 }],
    transactions: [],
    payments: [],
    statements: [],
    budgets: [],
    reserves: [],
    referenceDate: new Date('2026-12-15T14:00:00.000Z'),
    preferences: {
      notifyDueDate: false,
      notifyCutoffDate: false,
      notifyUtilization80: false,
      notifyUtilization50: false,
      notifyLowAvailability: false,
      notifyBudget80: false,
      notifyBudget100: false,
      notifyReserveIncomplete: false,
      notifyPendingPayment: false,
    },
  });
  assert.equal(alerts.length, 0);
});
