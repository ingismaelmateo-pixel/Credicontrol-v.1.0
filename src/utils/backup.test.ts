import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUserBackupPayload,
  parseAndValidateBackupJson,
} from './backup';
import type { CreditCard, MonthlyBudget, UserPreferences } from '../types/finance';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import type { IncomeRecord, ReserveRecord } from '../types/planning';
import type { StatementRecord } from '../types/statement';

const PREFS: UserPreferences = {
  ownerId: 'uid_secret_123',
  displayName: 'María Pérez',
  primaryCurrency: 'DOP',
  alertDaysBeforeDue: 5,
  lowAvailabilityThreshold: 20,
  notifyBudget80: true,
  notifyBudget100: true,
  notifyDueDate: true,
};

const CARDS: CreditCard[] = [
  {
    id: 'card_1',
    ownerId: 'uid_secret_123',
    name: 'Popular Oro',
    bank: 'Banco Popular',
    brand: 'Visa',
    lastFour: '4821',
    lastFourDigits: '4821',
    creditLimit: 100000,
    openingBalance: 0,
    creditLimitMinor: 10000000,
    openingBalanceMinor: 0,
    amountUnit: 'minor',
    cutoffDay: 15,
    dueDay: 5,
    paymentDueDay: 5,
    currency: 'DOP',
    annualInterestRate: 48,
    color: '#0F172A',
    status: 'Activa',
  },
];

const TRANSACTIONS: LedgerTransaction[] = [
  {
    id: 'tx_1',
    ownerId: 'uid_secret_123',
    cardId: 'card_1',
    date: '2026-04-10',
    billingPeriod: '2026-04',
    merchant: 'Supermercado Nacional',
    description: 'Compra semanal',
    category: 'Alimentación',
    amountMinor: 350000,
    currency: 'DOP',
    type: 'Compra',
    direction: 'charge',
    status: 'Contabilizado',
    installmentCount: 1,
    installmentsPaid: 0,
    idempotencyKey: 'tx_1',
    notes: '',
    amountUnit: 'minor',
    sourceCollection: 'transactions',
  },
];

const PAYMENTS: LedgerPayment[] = [
  {
    id: 'pay_1',
    ownerId: 'uid_secret_123',
    cardId: 'card_1',
    date: '2026-04-18',
    billingPeriod: '2026-04',
    amountMinor: 200000,
    currency: 'DOP',
    method: 'Transferencia bancaria',
    sourceAccount: 'Cuenta de ahorros',
    reference: 'TRF-8821',
    status: 'Contabilizado',
    idempotencyKey: 'pay_1',
    notes: '',
    amountUnit: 'minor',
  },
];

const STATEMENTS: StatementRecord[] = [
  {
    id: 'stmt_1',
    ownerId: 'uid_secret_123',
    cardId: 'card_1',
    period: '2026-04',
    currency: 'DOP',
    cycleStartDate: '2026-03-16',
    cutoffDate: '2026-04-15',
    dueDate: '2026-05-05',
    datesConfirmedFromBank: true,
    previousBalanceMinor: 0,
    bankPurchasesMinor: 350000,
    bankPaymentsMinor: 0,
    bankCreditsMinor: 0,
    bankInterestMinor: 0,
    bankFeesMinor: 0,
    bankBalanceAtCutoffMinor: 350000,
    minimumPaymentMinor: 25000,
    fullPaymentToAvoidInterestMinor: 350000,
    reconciliationStatus: 'pending',
    unidentifiedItems: [],
    attachment: null,
    reconciledSnapshot: null,
    reconciledAt: null,
    notes: '',
    amountUnit: 'minor',
  },
];

const BUDGETS: MonthlyBudget[] = [
  {
    id: 'bud_1',
    ownerId: 'uid_secret_123',
    category: 'Alimentación',
    month: '2026-04',
    currency: 'DOP',
    limitAmount: 18000,
  },
];

const INCOMES: IncomeRecord[] = [
  {
    id: 'inc_1',
    ownerId: 'uid_secret_123',
    name: 'Salario mensual',
    category: 'Salario',
    amountMinor: 8500000,
    currency: 'DOP',
    date: '2026-04-01',
    billingPeriod: '2026-04',
    frequency: 'Mensual',
    description: 'Nómina',
    status: 'Recibido',
    reconciled: false,
    idempotencyKey: 'inc_1',
    amountUnit: 'minor',
  },
];

const RESERVES: ReserveRecord[] = [
  {
    id: 'res_1',
    ownerId: 'uid_secret_123',
    name: 'Pago Popular Oro',
    cardId: 'card_1',
    targetAmountMinor: 500000,
    accumulatedAmountMinor: 250000,
    currency: 'DOP',
    targetDate: '2026-05-05',
    status: 'Activa',
    notes: '',
    amountUnit: 'minor',
  },
];

describe('backup export & restore validation', () => {
  it('strips ownerId and roundtrips complete v2 backup JSON safely', () => {
    const payload = buildUserBackupPayload({
      preferences: PREFS,
      cards: CARDS,
      transactions: TRANSACTIONS,
      payments: PAYMENTS,
      statementRecords: STATEMENTS,
      budgets: BUDGETS,
      incomes: INCOMES,
      reserves: RESERVES,
      exportedAt: '2026-04-20T12:00:00.000Z',
    });

    const json = JSON.stringify(payload);
    assert.equal(json.includes('uid_secret_123'), false);

    const result = parseAndValidateBackupJson(json);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.summary.cards, 1);
    assert.equal(result.summary.transactions, 1);
    assert.equal(result.summary.payments, 1);
    assert.equal(result.summary.statements, 1);
    assert.equal(result.summary.budgets, 1);
    assert.equal(result.summary.incomes, 1);
    assert.equal(result.summary.reserves, 1);
    assert.equal(result.data.cards[0].lastFourDigits, '4821');
    assert.equal(result.data.reserves[0].accumulatedAmountMinor, 250000);
  });

  it('rejects malformed JSON and backups containing sensitive card PANs or CVVs', () => {
    const badJson = parseAndValidateBackupJson('{not valid json');
    assert.equal(badJson.ok, false);

    const malicious = JSON.stringify({
      version: 2,
      app: 'CrediControl',
      cards: [
        {
          id: 'card_bad',
          name: 'Visa 4532-0151-1283-0366',
          bank: 'Banco Demo',
          brand: 'Visa',
          lastFourDigits: '0366',
          creditLimitMinor: 1000000,
          openingBalanceMinor: 0,
          currency: 'DOP',
          cutoffDay: 15,
          paymentDueDay: 5,
        },
      ],
    });
    const panResult = parseAndValidateBackupJson(malicious);
    assert.equal(panResult.ok, false);
  });
});
