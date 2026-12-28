import assert from 'node:assert/strict';
import test from 'node:test';
import type { Expense, MonthlyBudget } from '../types/finance';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import type { IncomeRecord, ReserveRecord } from '../types/planning';
import {
  calculateBudgetStatusMinor,
  calculateReserveProgress,
  computeInternalFundsLedgerMinor,
  validateIncomeForm,
  validateReserveForm,
  validateReserveMovementAmount,
} from './planning';

test('computeInternalFundsLedgerMinor isolates currencies, pending incomes, and avoids double deduction on reserve payments', () => {
  const incomes: IncomeRecord[] = [
    {
      id: 'inc_1',
      ownerId: 'u1',
      name: 'Salario',
      category: 'Salario',
      amountMinor: 10000000, // RD$ 100,000.00
      currency: 'DOP',
      date: '2026-12-01',
      billingPeriod: '2026-12',
      frequency: 'Mensual',
      description: 'Nómina',
      status: 'Recibido',
      reconciled: true,
      idempotencyKey: 'inc_1',
      amountUnit: 'minor',
    },
    {
      id: 'inc_2',
      ownerId: 'u1',
      name: 'Bono pendiente',
      category: 'Ingresos extraordinarios',
      amountMinor: 2500000, // RD$ 25,000.00 pending — must NOT affect available
      currency: 'DOP',
      date: '2026-12-20',
      billingPeriod: '2026-12',
      frequency: 'Único',
      description: 'Pendiente',
      status: 'Pendiente',
      reconciled: false,
      idempotencyKey: 'inc_2',
      amountUnit: 'minor',
    },
    {
      id: 'inc_3',
      ownerId: 'u1',
      name: 'Freelance USD',
      category: 'Honorarios',
      amountMinor: 50000, // US$ 500.00 — different currency
      currency: 'USD',
      date: '2026-12-05',
      billingPeriod: '2026-12',
      frequency: 'Único',
      description: '',
      status: 'Recibido',
      reconciled: false,
      idempotencyKey: 'inc_3',
      amountUnit: 'minor',
    },
    // Duplicate idempotencyKey retry must be ignored
    {
      id: 'inc_1_dup',
      ownerId: 'u1',
      name: 'Salario dup',
      category: 'Salario',
      amountMinor: 10000000,
      currency: 'DOP',
      date: '2026-12-01',
      billingPeriod: '2026-12',
      frequency: 'Mensual',
      description: '',
      status: 'Recibido',
      reconciled: true,
      idempotencyKey: 'inc_1',
      amountUnit: 'minor',
    },
  ];

  const txs: LedgerTransaction[] = [
    {
      id: 'tx_1',
      ownerId: 'u1',
      cardId: 'c1',
      date: '2026-12-03',
      billingPeriod: '2026-12',
      merchant: 'Supermercado',
      description: '',
      category: 'Alimentación',
      amountMinor: 1500000, // RD$ 15,000.00
      currency: 'DOP',
      type: 'Compra',
      direction: 'charge',
      status: 'Contabilizado',
      installmentCount: 1,
      installmentsPaid: 0,
      idempotencyKey: 'tx_1',
      notes: '',
      amountUnit: 'minor',
    },
    {
      id: 'tx_2',
      ownerId: 'u1',
      cardId: 'c1',
      date: '2026-12-04',
      billingPeriod: '2026-12',
      merchant: 'Devolución',
      description: '',
      category: 'Alimentación',
      amountMinor: 200000, // -RD$ 2,000.00
      currency: 'DOP',
      type: 'Devolución',
      direction: 'credit',
      status: 'Contabilizado',
      installmentCount: 1,
      installmentsPaid: 0,
      idempotencyKey: 'tx_2',
      notes: '',
      amountUnit: 'minor',
    },
    {
      id: 'tx_pending',
      ownerId: 'u1',
      cardId: 'c1',
      date: '2026-12-10',
      billingPeriod: '2026-12',
      merchant: 'Pendiente',
      description: '',
      category: 'Alimentación',
      amountMinor: 900000,
      currency: 'DOP',
      type: 'Compra',
      direction: 'charge',
      status: 'Pendiente',
      installmentCount: 1,
      installmentsPaid: 0,
      idempotencyKey: 'tx_pending',
      notes: '',
      amountUnit: 'minor',
    },
  ];

  // Scenario A: User puts RD$ 30,000 in reserve, no payments yet
  const reservesBefore: ReserveRecord[] = [
    {
      id: 'res_1',
      ownerId: 'u1',
      name: 'Fondo Popular',
      cardId: 'c1',
      targetAmountMinor: 5000000,
      accumulatedAmountMinor: 3000000, // RD$ 30,000.00
      currency: 'DOP',
      targetDate: '2027-01-05',
      status: 'Activa',
      notes: '',
      amountUnit: 'minor',
    },
  ];
  const budgets: MonthlyBudget[] = [
    {
      id: 'b1',
      ownerId: 'u1',
      category: 'Alimentación',
      month: '2026-12',
      currency: 'DOP',
      limitAmount: 20000,
    },
  ];

  const ledgerA = computeInternalFundsLedgerMinor('DOP', '2026-12', incomes, txs, [], reservesBefore, budgets);
  assert.equal(ledgerA.receivedIncomesMinor, 10000000);
  assert.equal(ledgerA.pendingIncomesMinor, 2500000);
  assert.equal(ledgerA.monthlyExpensesMinor, 1300000); // 15,000 - 2,000
  assert.equal(ledgerA.reservedMinor, 3000000);
  assert.equal(ledgerA.availableMinor, 7000000); // 100,000 - 30,000
  assert.equal(ledgerA.totalBudgetedMinor, 2000000);
  assert.equal(ledgerA.totalBudgetRemainingMinor, 700000); // 20,000 - 13,000

  // Scenario B: User utilizes RD$ 10,000 from reserve to pay card c1
  const reservesAfter: ReserveRecord[] = [
    { ...reservesBefore[0], accumulatedAmountMinor: 2000000 }, // 30,000 -> 20,000
  ];
  const paymentsAfter: LedgerPayment[] = [
    {
      id: 'pay_res_1',
      ownerId: 'u1',
      cardId: 'c1',
      date: '2026-12-15',
      billingPeriod: '2026-12',
      amountMinor: 1000000, // 10,000 paid from reserve
      currency: 'DOP',
      method: 'Reserva financiera',
      sourceAccount: 'Reserva: Fondo Popular',
      reference: 'RES-001',
      status: 'Contabilizado',
      idempotencyKey: 'pay_res_1',
      notes: '',
      amountUnit: 'minor',
    },
  ];
  const ledgerB = computeInternalFundsLedgerMinor(
    'DOP',
    '2026-12',
    incomes,
    txs,
    paymentsAfter,
    reservesAfter,
    budgets,
  );
  assert.equal(ledgerB.reservedMinor, 2000000);
  assert.equal(ledgerB.totalPostedPaymentsMinor, 1000000);
  // Available MUST stay 70,000 (zero double deduction!)
  assert.equal(ledgerB.availableMinor, 7000000);

  // USD remains completely isolated
  const usdLedger = computeInternalFundsLedgerMinor('USD', '2026-12', incomes, txs, paymentsAfter, reservesAfter, budgets);
  assert.equal(usdLedger.receivedIncomesMinor, 50000);
  assert.equal(usdLedger.availableMinor, 50000);
  assert.equal(usdLedger.reservedMinor, 0);
});

test('calculateBudgetStatusMinor triggers 80% warning and 100% critical alerts accurately', () => {
  const budget: MonthlyBudget = {
    id: 'b1',
    ownerId: 'u1',
    category: 'Alimentación',
    month: '2026-12',
    currency: 'DOP',
    limitAmount: 10000,
  };
  const makeExp = (amount: number, type: Expense['type'] = 'Compra'): Expense => ({
    id: `e_${amount}_${type}`,
    ownerId: 'u1',
    cardId: 'c1',
    date: '2026-12-05',
    billingPeriod: '2026-12',
    merchant: 'M',
    description: 'D',
    category: 'Alimentación',
    amount,
    currency: 'DOP',
    type,
    installments: 1,
    notes: '',
  });

  const sOk = calculateBudgetStatusMinor(budget, [makeExp(5000)]);
  assert.equal(sOk.alertLevel, 'ok');
  assert.equal(sOk.percentUsed, 50);

  const s80 = calculateBudgetStatusMinor(budget, [makeExp(8000)]);
  assert.equal(s80.alertLevel, 'warning80');
  assert.equal(s80.remainingMinor, 200000);

  const s100 = calculateBudgetStatusMinor(budget, [makeExp(10500)]);
  assert.equal(s100.alertLevel, 'critical100');
  assert.equal(s100.remainingMinor, -50000);
});

test('calculateReserveProgress clamps bar percentage and handles reached goals', () => {
  const half = calculateReserveProgress({ targetAmountMinor: 500000, accumulatedAmountMinor: 250000 });
  assert.equal(half.percentComplete, 50);
  assert.equal(half.barPercent, 50);
  assert.equal(half.remainingMinor, 250000);
  assert.equal(half.isGoalReached, false);

  const over = calculateReserveProgress({ targetAmountMinor: 500000, accumulatedAmountMinor: 600000 });
  assert.equal(over.percentComplete, 120);
  assert.equal(over.barPercent, 100);
  assert.equal(over.remainingMinor, 0);
  assert.equal(over.isGoalReached, true);
});

test('validators reject invalid income, reserve, and over-limit contribution/withdrawal movements', () => {
  const badInc = validateIncomeForm({
    name: '',
    category: 'Salario',
    amountRaw: '0',
    currency: 'DOP',
    date: 'bad',
    frequency: 'Mensual',
    status: 'Recibido',
    description: '',
  });
  assert.ok(badInc.errors.name);
  assert.ok(badInc.errors.amount);
  assert.ok(badInc.errors.date);

  const badRes = validateReserveForm({
    name: '',
    cardId: '',
    targetAmountRaw: '-10',
    currency: 'DOP',
    targetDate: '2026-13-01',
    status: 'Activa',
    notes: '',
  });
  assert.ok(badRes.errors.name);
  assert.ok(badRes.errors.cardId);
  assert.ok(badRes.errors.targetAmount);

  const overContrib = validateReserveMovementAmount({
    type: 'contribution',
    amountRaw: '15000.00',
    availableFundsMinor: 1000000, // RD$ 10,000
    reserveAccumulatedMinor: 0,
  });
  assert.ok(overContrib.error);

  const overWithdraw = validateReserveMovementAmount({
    type: 'utilization',
    amountRaw: '6000.00',
    availableFundsMinor: 5000000,
    reserveAccumulatedMinor: 500000, // RD$ 5,000
  });
  assert.ok(overWithdraw.error);

  const okUtil = validateReserveMovementAmount({
    type: 'utilization',
    amountRaw: '5000.00',
    availableFundsMinor: 5000000,
    reserveAccumulatedMinor: 500000,
  });
  assert.equal(okUtil.error, null);
  assert.equal(okUtil.amountMinor, 500000);
});
