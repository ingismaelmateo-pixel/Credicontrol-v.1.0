import test from 'node:test';
import assert from 'node:assert/strict';
import type { MonthlyBudget } from '../types/finance';
import type { GeneralExpenseRecord } from '../types/workspace';
import {
  buildExpenseCategorySlices,
  buildExpenseEvolutionSeries,
  buildGeneralExpensesCsv,
  computeGastosKpis,
  filterGeneralExpenses,
  validateGeneralExpenseForm,
} from './gastosView';

const sampleExpenses: GeneralExpenseRecord[] = [
  {
    id: 'ge_1',
    ownerId: 'u1',
    date: '2026-12-26',
    billingPeriod: '2026-12',
    description: 'Almuerzo en restaurante',
    merchant: 'Restaurante',
    category: 'Alimentación',
    amountMinor: 120000,
    currency: 'DOP',
    paymentMethod: 'Efectivo',
    recurrence: 'Único',
    status: 'Pagado',
    notes: '',
    idempotencyKey: 'ge_1',
    amountUnit: 'minor',
  },
  {
    id: 'ge_2',
    ownerId: 'u1',
    date: '2026-12-25',
    billingPeriod: '2026-12',
    description: 'Pasaje Metro',
    merchant: 'Metro SD',
    category: 'Transporte',
    amountMinor: 580000,
    currency: 'DOP',
    paymentMethod: 'Tarjeta de Débito',
    recurrence: 'Semanal',
    status: 'Pagado',
    notes: '',
    idempotencyKey: 'ge_2',
    amountUnit: 'minor',
  },
  {
    id: 'ge_3',
    ownerId: 'u1',
    date: '2026-12-22',
    billingPeriod: '2026-12',
    description: 'Pago internet',
    merchant: 'Claro',
    category: 'Servicios',
    amountMinor: 780000,
    currency: 'DOP',
    paymentMethod: 'Transferencia bancaria',
    recurrence: 'Mensual',
    status: 'Pagado',
    notes: '',
    idempotencyKey: 'ge_3',
    amountUnit: 'minor',
  },
  {
    id: 'ge_4',
    ownerId: 'u1',
    date: '2026-11-18',
    billingPeriod: '2026-11',
    description: 'Supermercado noviembre',
    merchant: 'Nacional',
    category: 'Alimentación',
    amountMinor: 1600000,
    currency: 'DOP',
    paymentMethod: 'Efectivo',
    recurrence: 'Único',
    status: 'Pagado',
    notes: '',
    idempotencyKey: 'ge_4',
    amountUnit: 'minor',
  },
];

const sampleBudgets: MonthlyBudget[] = [
  {
    id: 'b_1',
    ownerId: 'u1',
    category: 'Servicios',
    month: '2026-12',
    currency: 'DOP',
    limitAmount: 10000,
  },
  {
    id: 'b_2',
    ownerId: 'u1',
    category: 'Alimentación',
    month: '2026-12',
    currency: 'DOP',
    limitAmount: 10000,
  },
];

test('computeGastosKpis calculates total, daily average, highest expense and MoM insight', () => {
  const kpis = computeGastosKpis({
    expenses: sampleExpenses,
    budgets: sampleBudgets,
    currency: 'DOP',
    period: '2026-12',
    referenceDateIso: '2026-12-26',
  });

  assert.equal(kpis.totalSpentMinor, 1480000);
  assert.equal(kpis.prevMonthSpentMinor, 1600000);
  assert.equal(kpis.momDeltaPercent, -7);
  assert.equal(kpis.highestExpenseMinor, 780000);
  assert.equal(kpis.highestExpenseCategory, 'Servicios');
  assert.equal(kpis.budgetUtilizationPercent, 74);
  assert.equal(kpis.insightState, 'excellent');
  assert.equal(kpis.dailyAverageMinor, Math.round(1480000 / 26));
});

test('buildExpenseCategorySlices and buildExpenseEvolutionSeries produce expected totals', () => {
  const slices = buildExpenseCategorySlices({
    expenses: sampleExpenses,
    currency: 'DOP',
    period: '2026-12',
  });
  assert.equal(slices.length, 3);
  assert.equal(slices[0].category, 'Servicios');
  assert.equal(slices.reduce((sum, s) => sum + s.amountMinor, 0), 1480000);

  const series = buildExpenseEvolutionSeries({
    expenses: sampleExpenses,
    currency: 'DOP',
    endPeriod: '2026-12',
    monthCount: 6,
  });
  assert.equal(series.length, 6);
  assert.equal(series[4].period, '2026-11');
  assert.equal(series[4].compactLabel, '16K');
  assert.equal(series[5].period, '2026-12');
  assert.equal(series[5].compactLabel, '14.8K');
});

test('filterGeneralExpenses filters by category, timeframe and search query', () => {
  const filtered = filterGeneralExpenses({
    expenses: sampleExpenses,
    currency: 'DOP',
    category: 'Servicios',
    timeframe: 'this_month',
    currentPeriod: '2026-12',
    search: 'internet',
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'ge_3');

  const csv = buildGeneralExpensesCsv(filtered);
  assert.ok(csv.includes('Pago internet'));
  assert.ok(csv.includes('7800.00'));
});

test('validateGeneralExpenseForm blocks missing cardId when paymentMethod is Tarjeta de Crédito', () => {
  const res = validateGeneralExpenseForm({
    description: 'Compra electrónica',
    merchant: 'Tienda X',
    category: 'Tecnología',
    amountRaw: '2500',
    currency: 'DOP',
    date: '2026-12-26',
    paymentMethod: 'Tarjeta de Crédito',
    cardId: '',
    recurrence: 'Único',
    status: 'Pagado',
    notes: '',
  });
  assert.ok(res.errors.cardId);

  const okRes = validateGeneralExpenseForm({
    description: 'Compra electrónica',
    merchant: 'Tienda X',
    category: 'Tecnología',
    amountRaw: '2500',
    currency: 'DOP',
    date: '2026-12-26',
    paymentMethod: 'Efectivo',
    cardId: '',
    recurrence: 'Único',
    status: 'Pagado',
    notes: '',
  });
  assert.equal(Object.keys(okRes.errors).length, 0);
  assert.equal(okRes.amountMinor, 250000);
});
