import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBudgetStatus,
  calculateCardMetrics,
  calculateStatementSummary,
  computeBillingPeriod,
  getCycleDateRange,
  getDueDateForPeriod,
  summarizeByCurrency,
  validateCardInput,
  validateExpenseInput,
  validatePaymentInput,
} from './finance';
import type { BankStatement, CreditCard, Expense, MonthlyBudget, Payment } from '../types/finance';

const baseCardDOP: CreditCard = {
  id: 'card_dop_1',
  ownerId: 'user_1',
  name: 'Popular Oro',
  bank: 'Banco Popular',
  brand: 'Visa',
  lastFour: '4821',
  creditLimit: 100000,
  openingBalance: 10000,
  cutoffDay: 15,
  dueDay: 5,
  currency: 'DOP',
  annualInterestRate: 60,
  color: '#0F172A',
  status: 'Activa',
};

const baseCardUSD: CreditCard = {
  id: 'card_usd_1',
  ownerId: 'user_1',
  name: 'BHD Platinum USD',
  bank: 'Banco BHD',
  brand: 'Mastercard',
  lastFour: '9034',
  creditLimit: 5000,
  openingBalance: 200,
  cutoffDay: 20,
  dueDay: 10,
  currency: 'USD',
  annualInterestRate: 24,
  color: '#1E3A8A',
  status: 'Activa',
};

test('computeBillingPeriod assigns post-cutoff expenses to the next period', () => {
  assert.equal(computeBillingPeriod('2026-12-15', 15), '2026-12');
  assert.equal(computeBillingPeriod('2026-12-16', 15), '2027-01');
  assert.equal(computeBillingPeriod('2026-02-28', 31), '2026-02');
  assert.equal(computeBillingPeriod('2026-03-01', 31), '2026-03');
});

test('getCycleDateRange returns exact inclusive cycle boundaries', () => {
  assert.deepEqual(getCycleDateRange('2026-12', 15), {
    startDate: '2026-11-16',
    endDate: '2026-12-15',
  });
  assert.deepEqual(getCycleDateRange('2027-01', 15), {
    startDate: '2026-12-16',
    endDate: '2027-01-15',
  });
});

test('getDueDateForPeriod rolls into next month when dueDay <= cutoffDay', () => {
  assert.equal(getDueDateForPeriod('2026-12', 15, 5), '2027-01-05');
  assert.equal(getDueDateForPeriod('2026-12', 5, 25), '2026-12-25');
});

test('calculateCardMetrics applies exact financial equations', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      ownerId: 'user_1',
      cardId: 'card_dop_1',
      date: '2026-12-10',
      billingPeriod: '2026-12',
      merchant: 'Supermercado Nacional',
      description: 'Compra mensual',
      category: 'Alimentación',
      amount: 15000,
      currency: 'DOP',
      type: 'Compra',
      installments: 1,
      notes: '',
    },
    {
      id: 'e2',
      ownerId: 'user_1',
      cardId: 'card_dop_1',
      date: '2026-12-12',
      billingPeriod: '2026-12',
      merchant: 'Banco',
      description: 'Cargo interés',
      category: 'Otros',
      amount: 1000,
      currency: 'DOP',
      type: 'Interés',
      installments: 1,
      notes: '',
    },
    {
      id: 'e3',
      ownerId: 'user_1',
      cardId: 'card_dop_1',
      date: '2026-12-13',
      billingPeriod: '2026-12',
      merchant: 'Banco',
      description: 'Comisión emisión',
      category: 'Otros',
      amount: 500,
      currency: 'DOP',
      type: 'Comisión',
      installments: 1,
      notes: '',
    },
    {
      id: 'e4',
      ownerId: 'user_1',
      cardId: 'card_dop_1',
      date: '2026-12-14',
      billingPeriod: '2026-12',
      merchant: 'Tienda',
      description: 'Devolución parcial',
      category: 'Compras personales',
      amount: 1500,
      currency: 'DOP',
      type: 'Crédito/Devolución',
      installments: 1,
      notes: '',
    },
  ];
  const payments: Payment[] = [
    {
      id: 'p1',
      ownerId: 'user_1',
      cardId: 'card_dop_1',
      date: '2026-12-14',
      billingPeriod: '2026-12',
      amount: 5000,
      currency: 'DOP',
      method: 'Transferencia',
      reference: 'REF-100',
      notes: '',
    },
  ];

  // Expected: 10000 + 15000 + 1000 + 500 - 1500 - 5000 = 20000
  const m = calculateCardMetrics(baseCardDOP, expenses, payments, '2026-12-10');
  assert.equal(m.usedBalance, 20000);
  assert.equal(m.availableCredit, 80000);
  assert.equal(m.utilizationPercent, 20);
  assert.equal(m.totalPayments, 5000);
  assert.equal(m.totalCredits, 1500);
  assert.equal(m.totalInterest, 1000);
  assert.equal(m.totalFees, 500);
});

test('calculateStatementSummary reconciles against bank statement and separates periods', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      ownerId: 'user_1',
      cardId: 'card_dop_1',
      date: '2026-12-10',
      billingPeriod: '2026-12',
      merchant: 'Shell',
      description: 'Gasolina',
      category: 'Combustible',
      amount: 3000,
      currency: 'DOP',
      type: 'Compra',
      installments: 1,
      notes: '',
    },
    {
      id: 'e2',
      ownerId: 'user_1',
      cardId: 'card_dop_1',
      date: '2026-12-17',
      billingPeriod: '2027-01', // post-cutoff!
      merchant: 'Sirena',
      description: 'Compra posterior al corte',
      category: 'Alimentación',
      amount: 4500,
      currency: 'DOP',
      type: 'Compra',
      installments: 1,
      notes: '',
    },
  ];
  const payments: Payment[] = [
    {
      id: 'p1',
      ownerId: 'user_1',
      cardId: 'card_dop_1',
      date: '2026-12-11',
      billingPeriod: '2026-12',
      amount: 2000,
      currency: 'DOP',
      method: 'Transferencia',
      reference: '123',
      notes: '',
    },
  ];
  const statements: BankStatement[] = [
    {
      id: 's1',
      ownerId: 'user_1',
      cardId: 'card_dop_1',
      period: '2026-12',
      currency: 'DOP',
      previousBalance: 10000,
      bankBalanceAtCutoff: 11250,
      minimumPayment: 1500,
      fullPaymentToAvoidInterest: 11250,
      bankInterest: 250,
      bankFees: 0,
      bankCredits: 0,
      cutoffDate: '2026-12-15',
      dueDate: '2027-01-05',
      notes: '',
    },
  ];

  const st = calculateStatementSummary(baseCardDOP, '2026-12', expenses, payments, statements);
  assert.equal(st.purchases, 3000); // post-cutoff e2 excluded!
  assert.equal(st.payments, 2000);
  assert.equal(st.computedBalanceAtCutoff, 11000);
  assert.equal(st.reconciliationDifference, 250);
});

test('summarizeByCurrency strictly separates DOP and USD totals', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      ownerId: 'user_1',
      cardId: 'card_dop_1',
      date: '2026-12-10',
      billingPeriod: '2026-12',
      merchant: 'Claro',
      description: 'Internet',
      category: 'Servicios',
      amount: 2500,
      currency: 'DOP',
      type: 'Compra',
      installments: 1,
      notes: '',
    },
    {
      id: 'e2',
      ownerId: 'user_1',
      cardId: 'card_usd_1',
      date: '2026-12-11',
      billingPeriod: '2026-12',
      merchant: 'Amazon',
      description: 'Libro técnico',
      category: 'Educación',
      amount: 50,
      currency: 'USD',
      type: 'Compra',
      installments: 1,
      notes: '',
    },
  ];
  const payments: Payment[] = [
    {
      id: 'p1',
      ownerId: 'user_1',
      cardId: 'card_dop_1',
      date: '2026-12-12',
      billingPeriod: '2026-12',
      amount: 1000,
      currency: 'DOP',
      method: 'Transferencia',
      reference: '',
      notes: '',
    },
  ];

  const summary = summarizeByCurrency([baseCardDOP, baseCardUSD], expenses, payments, '2026-12', '2026-12-15');
  assert.equal(summary.DOP.totalLimit, 100000);
  assert.equal(summary.DOP.totalDebt, 11500);
  assert.equal(summary.DOP.monthlySpent, 2500);
  assert.equal(summary.DOP.monthlyPaid, 1000);
  assert.equal(summary.USD.totalLimit, 5000);
  assert.equal(summary.USD.totalDebt, 250);
  assert.equal(summary.USD.monthlySpent, 50);
  assert.equal(summary.USD.monthlyPaid, 0);
});

test('calculateBudgetStatus triggers 80% warning and 100% critical alerts', () => {
  const budget: MonthlyBudget = {
    id: 'b1',
    ownerId: 'user_1',
    category: 'Alimentación',
    month: '2026-12',
    currency: 'DOP',
    limitAmount: 10000,
  };
  const exp80: Expense[] = [
    {
      id: 'e1',
      ownerId: 'user_1',
      cardId: 'card_dop_1',
      date: '2026-12-05',
      billingPeriod: '2026-12',
      merchant: 'Bravo',
      description: 'Compra',
      category: 'Alimentación',
      amount: 8200,
      currency: 'DOP',
      type: 'Compra',
      installments: 1,
      notes: '',
    },
  ];
  assert.equal(calculateBudgetStatus(budget, exp80).alertLevel, 'warning80');

  const exp100: Expense[] = [
    ...exp80,
    {
      id: 'e2',
      ownerId: 'user_1',
      cardId: 'card_dop_1',
      date: '2026-12-08',
      billingPeriod: '2026-12',
      merchant: 'Jumbo',
      description: 'Compra 2',
      category: 'Alimentación',
      amount: 2000,
      currency: 'DOP',
      type: 'Compra',
      installments: 1,
      notes: '',
    },
  ];
  const s100 = calculateBudgetStatus(budget, exp100);
  assert.equal(s100.alertLevel, 'critical100');
  assert.equal(s100.percentUsed, 102);
  assert.equal(s100.remaining, -200);
});

test('validators reject full PANs, negative amounts, and empty fields', () => {
  const cardErrs = validateCardInput({
    name: '',
    bank: 'Banco',
    brand: 'Visa',
    lastFour: '4111111111111111',
    creditLimit: 0,
    openingBalance: -1,
    cutoffDay: 35,
    dueDay: 0,
    currency: 'DOP',
    annualInterestRate: 50,
    color: '#0F172A',
    status: 'Activa',
  });
  assert.ok(cardErrs.name);
  assert.ok(cardErrs.lastFour);
  assert.ok(cardErrs.creditLimit);
  assert.ok(cardErrs.openingBalance);
  assert.ok(cardErrs.cutoffDay);
  assert.ok(cardErrs.dueDay);

  const expErrs = validateExpenseInput({
    cardId: 'card_1',
    date: '2026-12-10',
    merchant: '',
    description: 'test',
    category: 'Alimentación',
    amount: -50,
    currency: 'DOP',
    type: 'Compra',
    installments: 1,
    notes: '',
  });
  assert.ok(expErrs.merchant);
  assert.ok(expErrs.amount);

  const payErrs = validatePaymentInput({
    cardId: '',
    date: 'bad-date',
    amount: 0,
    currency: 'DOP',
    method: '',
    reference: '',
    notes: '',
  });
  assert.ok(payErrs.cardId);
  assert.ok(payErrs.date);
  assert.ok(payErrs.amount);
  assert.ok(payErrs.method);
});
