import assert from 'node:assert/strict';
import test from 'node:test';
import type { CreditCard } from '../types/finance';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import type { StatementRecord } from '../types/statement';
import {
  addDaysIso,
  buildStatementSnapshot,
  calculateStatementCycleMinor,
  classifyCardMovementsForCycle,
  resolveEffectiveCycleDates,
  sanitizeStorageFileName,
  validatePdfFile,
  validateStatementForm,
} from './statements';

const sampleCard: CreditCard = {
  id: 'card_pop',
  ownerId: 'u1',
  name: 'Popular Oro',
  bank: 'Banco Popular',
  brand: 'Visa',
  lastFour: '4821',
  creditLimit: 100000,
  openingBalance: 10000,
  creditLimitMinor: 10000000,
  openingBalanceMinor: 1000000,
  amountUnit: 'minor',
  cutoffDay: 15,
  dueDay: 5,
  currency: 'DOP',
  annualInterestRate: 60,
  color: '#0F172A',
  status: 'Activa',
};

function makeTx(partial: Partial<LedgerTransaction> & { id: string; date: string; amountMinor: number }): LedgerTransaction {
  return {
    ownerId: 'u1',
    cardId: 'card_pop',
    billingPeriod: partial.date.slice(0, 7),
    merchant: 'Comercio',
    description: 'Movimiento prueba',
    category: 'Alimentación',
    currency: 'DOP',
    type: 'Compra',
    direction: 'charge',
    status: 'Contabilizado',
    installmentCount: 1,
    installmentsPaid: 0,
    idempotencyKey: partial.id,
    notes: '',
    amountUnit: 'minor',
    ...partial,
  };
}

function makePay(partial: Partial<LedgerPayment> & { id: string; date: string; amountMinor: number }): LedgerPayment {
  return {
    ownerId: 'u1',
    cardId: 'card_pop',
    billingPeriod: partial.date.slice(0, 7),
    currency: 'DOP',
    method: 'Transferencia',
    sourceAccount: 'Cuenta corriente',
    reference: 'REF-1',
    status: 'Contabilizado',
    idempotencyKey: partial.id,
    notes: '',
    amountUnit: 'minor',
    ...partial,
  };
}

test('addDaysIso advances across month and leap-year boundaries accurately', () => {
  assert.equal(addDaysIso('2024-02-28', 1), '2024-02-29');
  assert.equal(addDaysIso('2024-02-29', 1), '2024-03-01');
  assert.equal(addDaysIso('2026-12-31', 1), '2027-01-01');
});

test('resolveEffectiveCycleDates honors explicit bank cutoff date overrides across cycles', () => {
  const prevStmt: StatementRecord = {
    id: 'stmt_nov',
    ownerId: 'u1',
    cardId: 'card_pop',
    period: '2026-11',
    currency: 'DOP',
    cycleStartDate: '2026-10-16',
    cutoffDate: '2026-11-17', // Moved 2 days later due to weekend/holiday
    dueDate: '2026-12-07',
    datesConfirmedFromBank: true,
    previousBalanceMinor: 1000000,
    bankPurchasesMinor: 0,
    bankPaymentsMinor: 0,
    bankCreditsMinor: 0,
    bankInterestMinor: 0,
    bankFeesMinor: 0,
    bankBalanceAtCutoffMinor: 1000000,
    minimumPaymentMinor: null,
    fullPaymentToAvoidInterestMinor: null,
    reconciliationStatus: 'reconciled',
    unidentifiedItems: [],
    attachment: null,
    reconciledSnapshot: null,
    reconciledAt: null,
    notes: '',
    amountUnit: 'minor',
  };

  const decDates = resolveEffectiveCycleDates(sampleCard, '2026-12', [prevStmt]);
  assert.equal(decDates.cycleStartDate, '2026-11-18'); // Day after real Nov cutoff!
  assert.equal(decDates.cutoffDate, '2026-12-15');
  assert.equal(decDates.isOfficialCycleDates, false);

  const novDates = resolveEffectiveCycleDates(sampleCard, '2026-11', [prevStmt]);
  assert.equal(novDates.cutoffDate, '2026-11-17');
  assert.equal(novDates.isOfficialCycleDates, true);
});

test('classifyCardMovementsForCycle separates pending, posted cycle, post-cutoff charges/payments, and reversed', () => {
  const txs: LedgerTransaction[] = [
    makeTx({ id: 'tx_in', date: '2026-12-10', amountMinor: 500000 }),
    makeTx({ id: 'tx_refund', date: '2026-12-12', amountMinor: 100000, type: 'Devolución', direction: 'credit' }),
    makeTx({ id: 'tx_post', date: '2026-12-16', amountMinor: 300000 }),
    makeTx({ id: 'tx_pend', date: '2026-12-14', amountMinor: 200000, status: 'Pendiente' }),
    makeTx({ id: 'tx_rev', date: '2026-12-11', amountMinor: 150000, status: 'Revertido' }),
  ];
  const pays: LedgerPayment[] = [
    makePay({ id: 'pay_in', date: '2026-12-05', amountMinor: 400000 }),
    makePay({ id: 'pay_post', date: '2026-12-20', amountMinor: 250000 }),
    makePay({ id: 'pay_pend', date: '2026-12-13', amountMinor: 100000, status: 'Pendiente' }),
    makePay({ id: 'pay_rev', date: '2026-12-08', amountMinor: 50000, status: 'Revertido' }),
  ];

  const classified = classifyCardMovementsForCycle(
    'card_pop',
    '2026-11-16',
    '2026-12-15',
    '2027-01-05',
    false,
    txs,
    pays,
  );

  assert.deepEqual(classified.postedCycleTransactions.map((t) => t.id), ['tx_refund', 'tx_in']);
  assert.deepEqual(classified.postCutoffTransactions.map((t) => t.id), ['tx_post']);
  assert.deepEqual(classified.pendingTransactions.map((t) => t.id), ['tx_pend']);
  assert.deepEqual(classified.reversedTransactions.map((t) => t.id), ['tx_rev']);

  assert.deepEqual(classified.postedCyclePayments.map((p) => p.id), ['pay_in']);
  assert.deepEqual(classified.postCutoffPayments.map((p) => p.id), ['pay_post']);
  assert.deepEqual(classified.pendingPayments.map((p) => p.id), ['pay_pend']);
  assert.deepEqual(classified.reversedPayments.map((p) => p.id), ['pay_rev']);
});

test('calculateStatementCycleMinor distinguishes live balance from cutoff balance and tracks bank differences + unidentified items', () => {
  const txs: LedgerTransaction[] = [
    makeTx({ id: 'tx_1', date: '2026-12-03', amountMinor: 1000000 }), // +10,000
    makeTx({ id: 'tx_int', date: '2026-12-15', amountMinor: 120000, type: 'Interés', direction: 'charge' }), // +1,200
    makeTx({ id: 'tx_fee', date: '2026-12-15', amountMinor: 50000, type: 'Comisión', direction: 'charge' }), // +500
    makeTx({ id: 'tx_cred', date: '2026-12-14', amountMinor: 200000, type: 'Devolución', direction: 'credit' }), // -2,000
    makeTx({ id: 'tx_after', date: '2026-12-18', amountMinor: 600000 }), // +6,000 post-cutoff
    makeTx({ id: 'tx_pend', date: '2026-12-10', amountMinor: 990000, status: 'Pendiente' }), // excluded
  ];
  const pays: LedgerPayment[] = [
    makePay({ id: 'pay_1', date: '2026-12-04', amountMinor: 400000 }), // -4,000 in cycle
    makePay({ id: 'pay_after', date: '2026-12-22', amountMinor: 300000 }), // -3,000 post-cutoff
  ];
  const stmt: StatementRecord = {
    id: 'stmt_dec',
    ownerId: 'u1',
    cardId: 'card_pop',
    period: '2026-12',
    currency: 'DOP',
    cycleStartDate: '2026-11-16',
    cutoffDate: '2026-12-15',
    dueDate: '2027-01-05',
    datesConfirmedFromBank: true,
    previousBalanceMinor: 1000000, // 10,000
    bankPurchasesMinor: 1075000, // 10,750 (+750 unidentified bank charge)
    bankPaymentsMinor: 400000,
    bankCreditsMinor: 200000,
    bankInterestMinor: 120000,
    bankFeesMinor: 50000,
    bankBalanceAtCutoffMinor: 1645000, // 16,450 vs 15,700 computed -> diff = +750
    minimumPaymentMinor: 210000, // Official bank value
    fullPaymentToAvoidInterestMinor: 1645000,
    reconciliationStatus: 'in_review',
    unidentifiedItems: [
      {
        id: 'ui_1',
        description: 'Cargo seguro no identificado',
        date: '2026-12-14',
        amountMinor: 75000,
        direction: 'charge',
        status: 'pending_investigation',
        notes: 'Verificar con banco',
      },
    ],
    attachment: null,
    reconciledSnapshot: null,
    reconciledAt: null,
    notes: '',
    amountUnit: 'minor',
  };

  const calc = calculateStatementCycleMinor(sampleCard, '2026-12', txs, pays, [stmt]);

  // Cutoff computed = 10,000 + 10,000 + 1,200 + 500 - 2,000 - 4,000 = 15,700.00
  assert.equal(calc.computedBalanceAtCutoffMinor, 1570000);
  // Live balance = 15,700 + 6,000 (post-cutoff) - 3,000 (post-cutoff payment) = 18,700.00
  assert.equal(calc.liveCardBalanceMinor, 1870000);
  assert.equal(calc.postCutoffNetChargesMinor, 600000);
  assert.equal(calc.postCutoffPaymentsMinor, 300000);
  // Bank diff = 16,450 - 15,700 = +750.00
  assert.equal(calc.differenceMinor, 75000);
  // Explained by unidentified charge of 750.00 -> unexplained = 0
  assert.equal(calc.unidentifiedNetMinor, 75000);
  assert.equal(calc.unresolvedUnidentifiedCount, 1);
  assert.equal(calc.unexplainedDifferenceMinor, 0);

  // Snapshot preserves exact figures
  const snap = buildStatementSnapshot(stmt, calc.computedBalanceAtCutoffMinor);
  assert.equal(snap.bankBalanceAtCutoffMinor, 1645000);
  assert.equal(snap.systemBalanceAtCutoffMinor, 1570000);
  assert.equal(snap.differenceMinor, 75000);
  assert.equal(snap.minimumPaymentMinor, 210000);
});

test('validateStatementForm leaves optional official payments null when blank and rejects invalid dates', () => {
  const ok = validateStatementForm({
    cardId: 'card_pop',
    period: '2026-12',
    cycleStartDate: '2026-11-16',
    cutoffDate: '2026-12-15',
    dueDate: '2027-01-05',
    previousBalance: '1000',
    bankPurchases: '500',
    bankPayments: '200',
    bankCredits: '0',
    bankInterest: '0',
    bankFees: '0',
    bankBalanceAtCutoff: '1300',
    minimumPayment: '',
    fullPaymentToAvoidInterest: '',
    notes: '',
  });
  assert.equal(Object.keys(ok.errors).length, 0);
  assert.equal(ok.parsed?.minimumPaymentMinor, null);
  assert.equal(ok.parsed?.fullPaymentToAvoidInterestMinor, null);

  const badDates = validateStatementForm({
    cardId: 'card_pop',
    period: '2026-12',
    cycleStartDate: '2026-12-20',
    cutoffDate: '2026-12-15',
    dueDate: '2026-12-10',
    previousBalance: '0',
    bankPurchases: '0',
    bankPayments: '0',
    bankCredits: '0',
    bankInterest: '0',
    bankFees: '0',
    bankBalanceAtCutoff: '0',
    minimumPayment: '',
    fullPaymentToAvoidInterest: '',
    notes: '',
  });
  assert.ok(badDates.errors.cycleStartDate);
  assert.ok(badDates.errors.dueDate);
});

test('validatePdfFile accepts PDF under 15MB and rejects non-PDF or oversized files', () => {
  assert.equal(validatePdfFile({ name: 'estado.pdf', type: 'application/pdf', size: 1024 }), null);
  assert.ok(validatePdfFile({ name: 'foto.png', type: 'image/png', size: 1024 }));
  assert.ok(validatePdfFile({ name: 'grande.pdf', type: 'application/pdf', size: 20 * 1024 * 1024 }));
  assert.equal(sanitizeStorageFileName('Estado Dic 2026 (Popular).PDF'), 'Estado_Dic_2026_Popular_.PDF');
});
