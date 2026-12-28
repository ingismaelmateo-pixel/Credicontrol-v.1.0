import assert from 'node:assert/strict';
import test from 'node:test';
import type { Expense, MonthlyBudget } from '../types/finance';
import {
  buildBudgetsCsv,
  buildBudgetSummary,
  computeBudgetRowItems,
  computePresupuestosKpis,
  filterBudgetsForList,
  formatBudgetShortPeriod,
  getBudgetDisplayBadge,
  validateBudgetFormInput,
} from './presupuestosView';

const SAMPLE_BUDGETS: MonthlyBudget[] = [
  {
    id: 'b1',
    ownerId: 'u1',
    category: 'Alimentación',
    month: '2026-12',
    currency: 'DOP',
    limitAmount: 8000,
  },
  {
    id: 'b2',
    ownerId: 'u1',
    category: 'Transporte',
    month: '2026-12',
    currency: 'DOP',
    limitAmount: 6000,
  },
  {
    id: 'b3',
    ownerId: 'u1',
    category: 'Servicios',
    month: '2026-12',
    currency: 'DOP',
    limitAmount: 12000,
  },
  {
    id: 'b4',
    ownerId: 'u1',
    category: 'Alimentación',
    month: '2026-11',
    currency: 'DOP',
    limitAmount: 10000,
  },
  {
    id: 'b5',
    ownerId: 'u1',
    category: 'Tecnología',
    month: '2026-12',
    currency: 'USD',
    limitAmount: 200,
  },
];

const SAMPLE_EXPENSES: Expense[] = [
  {
    id: 'e1',
    ownerId: 'u1',
    cardId: 'c1',
    date: '2026-12-04',
    billingPeriod: '2026-12',
    merchant: 'Supermercado Nacional',
    description: 'Compra semanal',
    category: 'Alimentación',
    amount: 6200,
    currency: 'DOP',
    type: 'Compra',
    installments: 1,
    notes: '',
  },
  {
    id: 'e2',
    ownerId: 'u1',
    cardId: 'c1',
    date: '2026-12-09',
    billingPeriod: '2026-12',
    merchant: 'Uber',
    description: 'Traslados',
    category: 'Transporte',
    amount: 6200,
    currency: 'DOP',
    type: 'Compra',
    installments: 1,
    notes: '',
  },
  {
    id: 'e3',
    ownerId: 'u1',
    cardId: 'c1',
    date: '2026-12-10',
    billingPeriod: '2026-12',
    merchant: 'Claro',
    description: 'Internet hogar',
    category: 'Servicios',
    amount: 10800,
    currency: 'DOP',
    type: 'Compra',
    installments: 1,
    notes: '',
  },
];

test('computePresupuestosKpis isolates currency, computes compliance and real MoM delta', () => {
  const rows = computeBudgetRowItems(SAMPLE_BUDGETS, SAMPLE_EXPENSES);
  const kpi = computePresupuestosKpis({
    rows,
    currency: 'DOP',
    currentPeriod: '2026-12',
  });
  assert.equal(kpi.totalBudgetedMinor, 2600000);
  assert.equal(kpi.totalSpentMinor, 2320000);
  assert.equal(kpi.totalRemainingMinor, 280000);
  assert.equal(kpi.compliancePercent, 89);
  assert.equal(kpi.momDeltaPercent, 160);
  assert.equal(kpi.exceededCount, 1);
  assert.equal(kpi.alertCount, 1);
  assert.equal(getBudgetDisplayBadge('ok').label, 'En rango');
  assert.equal(getBudgetDisplayBadge('warning80').label, 'Alerta 80%');
  assert.equal(getBudgetDisplayBadge('critical100').label, 'Excedido');
});

test('buildBudgetSummary aggregates category slices and handles period switch', () => {
  const rows = computeBudgetRowItems(SAMPLE_BUDGETS, SAMPLE_EXPENSES);
  const summary = buildBudgetSummary({
    rows,
    currency: 'DOP',
    timeframe: 'this_month',
    currentPeriod: '2026-12',
  });
  assert.equal(summary.slices.length, 3);
  assert.equal(summary.slices[0].category, 'Servicios');
  assert.equal(summary.slices[0].spentMinor, 1080000);
  assert.equal(summary.totalRemainingMinor, 280000);
  assert.equal(summary.alertLevel, 'warning80');
});

test('filterBudgetsForList, formatBudgetShortPeriod, CSV export and validator work accurately', () => {
  assert.equal(formatBudgetShortPeriod('2026-12'), 'Dic. 2026');
  const rows = computeBudgetRowItems(SAMPLE_BUDGETS, SAMPLE_EXPENSES);
  const filtered = filterBudgetsForList({
    rows,
    monthFilter: '2026-12',
    categoryFilter: 'Transporte',
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].remainingMinor, -20000);

  const csv = buildBudgetsCsv(filtered);
  assert.ok(csv.includes('Período,Categoría,Moneda'));
  assert.ok(csv.includes('-200.00'));

  const bad = validateBudgetFormInput({
    category: 'Alimentación',
    month: '2026-12',
    currency: 'DOP',
    limitRaw: '0',
  });
  assert.ok(bad.errors.limitAmount);
  const ok = validateBudgetFormInput({
    category: 'Alimentación',
    month: '2026-12',
    currency: 'DOP',
    limitRaw: '15000.50',
  });
  assert.equal(Object.keys(ok.errors).length, 0);
  assert.equal(ok.limitMinor, 1500050);
});
