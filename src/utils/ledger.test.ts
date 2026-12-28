import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInstallmentSchedule,
  buildUnifiedLedgerEntries,
  computeCardLedgerBalanceMinor,
  validatePaymentForm,
  validateTransactionForm,
} from './ledger.ts';
import type { CreditCard } from '../types/finance.ts';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction.ts';

const SAMPLE_CARD: CreditCard = {
  id: 'card_1',
  ownerId: 'user_a',
  name: 'Popular Oro',
  bank: 'Banco Popular',
  brand: 'Visa',
  lastFour: '4821',
  lastFourDigits: '4821',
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
};

function makeTx(partial: Partial<LedgerTransaction>): LedgerTransaction {
  return {
    id: partial.id || 'tx_1',
    ownerId: 'user_a',
    cardId: 'card_1',
    date: '2026-12-10',
    billingPeriod: '2026-12',
    merchant: 'Supermercado Nacional',
    description: 'Compra',
    category: 'Alimentación',
    amountMinor: 100000,
    currency: 'DOP',
    type: 'Compra',
    direction: 'charge',
    status: 'Contabilizado',
    installmentCount: 1,
    installmentsPaid: 0,
    idempotencyKey: partial.idempotencyKey || partial.id || 'k_1',
    notes: '',
    amountUnit: 'minor',
    ...partial,
  };
}

function makePay(partial: Partial<LedgerPayment>): LedgerPayment {
  return {
    id: partial.id || 'pay_1',
    ownerId: 'user_a',
    cardId: 'card_1',
    date: '2026-12-12',
    billingPeriod: '2026-12',
    amountMinor: 500000,
    currency: 'DOP',
    method: 'Transferencia bancaria',
    sourceAccount: 'Cuenta corriente principal',
    reference: 'TRF-100',
    status: 'Contabilizado',
    idempotencyKey: partial.idempotencyKey || partial.id || 'pk_1',
    notes: '',
    amountUnit: 'minor',
    ...partial,
  };
}

test('computeCardLedgerBalanceMinor computes exact equation and isolates pending/reversed/other currency', () => {
  const txs: LedgerTransaction[] = [
    makeTx({ id: 't1', amountMinor: 500000, type: 'Compra', direction: 'charge', status: 'Contabilizado' }),
    makeTx({ id: 't2', amountMinor: 100000, type: 'Interés', direction: 'charge', status: 'Contabilizado' }),
    makeTx({ id: 't3', amountMinor: 50000, type: 'Comisión', direction: 'charge', status: 'Contabilizado' }),
    makeTx({ id: 't4', amountMinor: 200000, type: 'Avance de efectivo', direction: 'charge', status: 'Contabilizado' }),
    makeTx({ id: 't5', amountMinor: 150000, type: 'Devolución', direction: 'credit', status: 'Contabilizado' }),
    makeTx({ id: 't6', amountMinor: 25000, type: 'Ajuste bancario', direction: 'credit', status: 'Contabilizado' }),
    // Pending charge MUST NOT alter postedBalance
    makeTx({ id: 't_pend', amountMinor: 999900, type: 'Compra', direction: 'charge', status: 'Pendiente' }),
    // Reversed charge MUST NOT alter postedBalance
    makeTx({ id: 't_rev', amountMinor: 777700, type: 'Compra', direction: 'charge', status: 'Revertido' }),
    // USD charge on a DOP card MUST be ignored
    makeTx({ id: 't_usd', amountMinor: 10000, currency: 'USD', type: 'Compra', direction: 'charge', status: 'Contabilizado' }),
  ];

  const pays: LedgerPayment[] = [
    makePay({ id: 'p1', amountMinor: 300000, status: 'Contabilizado' }),
    // Pending payment MUST NOT reduce posted debt until confirmed
    makePay({ id: 'p_pend', amountMinor: 400000, status: 'Pendiente' }),
  ];

  const summary = computeCardLedgerBalanceMinor(SAMPLE_CARD, txs, pays);

  // opening (1,000,000) + charges (850,000) - payments (300,000) - credits (175,000) = 1,375,000
  assert.equal(summary.postedChargesMinor, 850000);
  assert.equal(summary.postedCreditsMinor, 175000);
  assert.equal(summary.postedPaymentsMinor, 300000);
  assert.equal(summary.postedBalanceMinor, 1375000);
  assert.equal(summary.availableCreditMinor, 10000000 - 1375000);
  assert.equal(summary.pendingChargesMinor, 999900);
  assert.equal(summary.pendingPaymentsMinor, 400000);
  assert.equal(summary.projectedBalanceMinor, 1375000 + 999900 - 400000);
  assert.equal(summary.reversedCount, 1);
});

test('idempotencyKey prevents duplicate charges or payments on Firebase retries', () => {
  const duplicateTx = makeTx({ id: 't1', idempotencyKey: 'retry_key_1', amountMinor: 250000 });
  const retriedTx = makeTx({ id: 't1_dup', idempotencyKey: 'retry_key_1', amountMinor: 250000 });
  const duplicatePay = makePay({ id: 'p1', idempotencyKey: 'pay_retry_1', amountMinor: 100000 });
  const retriedPay = makePay({ id: 'p1_dup', idempotencyKey: 'pay_retry_1', amountMinor: 100000 });

  const summary = computeCardLedgerBalanceMinor(
    SAMPLE_CARD,
    [duplicateTx, retriedTx],
    [duplicatePay, retriedPay],
  );
  // Applied strictly ONCE
  assert.equal(summary.postedChargesMinor, 250000);
  assert.equal(summary.postedPaymentsMinor, 100000);
  assert.equal(summary.postedBalanceMinor, 1000000 + 250000 - 100000);
});

test('buildInstallmentSchedule sums identically to purchase total and never double-counts debt', () => {
  const installmentTx = makeTx({
    id: 't_inst',
    amountMinor: 100000, // 1,000.00 in 3 cuotas -> 333.34 + 333.33 + 333.33
    installmentCount: 3,
    installmentsPaid: 1,
    billingPeriod: '2026-12',
  });

  const schedule = buildInstallmentSchedule(installmentTx, SAMPLE_CARD);
  assert.equal(schedule.length, 3);
  assert.equal(schedule[0].amountMinor, 33334);
  assert.equal(schedule[1].amountMinor, 33333);
  assert.equal(schedule[2].amountMinor, 33333);
  assert.equal(schedule.reduce((s, r) => s + r.amountMinor, 0), 100000);
  assert.equal(schedule[0].paid, true);
  assert.equal(schedule[1].paid, false);
  assert.equal(schedule[0].period, '2026-12');
  assert.equal(schedule[1].period, '2027-01');
  assert.equal(schedule[2].period, '2027-02');

  // Debt reflects the purchase ONCE (not purchase + schedule)
  const summary = computeCardLedgerBalanceMinor(SAMPLE_CARD, [installmentTx], []);
  assert.equal(summary.postedChargesMinor, 100000);
});

test('buildUnifiedLedgerEntries merges transactions and payments sorted by date', () => {
  const entries = buildUnifiedLedgerEntries(
    [makeTx({ id: 't1', date: '2026-12-10' })],
    [makePay({ id: 'p1', date: '2026-12-15' })],
  );
  assert.equal(entries.length, 2);
  assert.equal(entries[0].kind, 'payment');
  assert.equal(entries[0].signedEffectMinor, -500000);
  assert.equal(entries[1].kind, 'transaction');
  assert.equal(entries[1].signedEffectMinor, 100000);
});

test('validators check transaction fields and optional source account available limit on payments', () => {
  const badTx = validateTransactionForm({
    cardId: 'card_1',
    date: '2026-12-10',
    merchant: '',
    description: '',
    category: 'Alimentación',
    amountRaw: '0',
    currency: 'DOP',
    type: 'Compra',
    status: 'Contabilizado',
    installmentsRaw: '0',
    notes: '',
  });
  assert.ok(badTx.errors.merchant);
  assert.ok(badTx.errors.description);
  assert.ok(badTx.errors.amount);
  assert.ok(badTx.errors.installments);

  const overAccount = validatePaymentForm({
    cardId: 'card_1',
    date: '2026-12-10',
    amountRaw: '5000.01',
    currency: 'DOP',
    method: 'Transferencia bancaria',
    sourceAccount: 'Cuenta corriente principal',
    reference: 'TRF-1',
    status: 'Contabilizado',
    notes: '',
    sourceAccountAvailableMinor: 500000,
  });
  assert.ok(overAccount.errors.amount);
});
