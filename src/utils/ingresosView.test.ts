import assert from 'node:assert/strict';
import test from 'node:test';
import type { IncomeRecord } from '../types/planning';
import {
  buildIncomeDistributionByCategory,
  buildIncomesCsv,
  buildMonthlyIncomeSeries,
  computeIncomeAxisScale,
  computeIngresosKpis,
  filterIncomesForView,
  formatIncomeSlashDate,
} from './ingresosView';

const SAMPLE_INCOMES: IncomeRecord[] = [
  {
    id: 'i1',
    ownerId: 'u1',
    name: 'Salario mensual',
    category: 'Salario',
    amountMinor: 4000000,
    currency: 'DOP',
    date: '2026-12-26',
    billingPeriod: '2026-12',
    frequency: 'Mensual',
    description: 'Sueldo mensual',
    status: 'Recibido',
    reconciled: true,
    idempotencyKey: 'k1',
    amountUnit: 'minor',
  },
  {
    id: 'i2',
    ownerId: 'u1',
    name: 'Honorarios',
    category: 'Honorarios',
    amountMinor: 1200000,
    currency: 'DOP',
    date: '2026-12-20',
    billingPeriod: '2026-12',
    frequency: 'Único',
    description: 'Servicios profesionales',
    status: 'Recibido',
    reconciled: false,
    idempotencyKey: 'k2',
    amountUnit: 'minor',
  },
  {
    id: 'i3',
    ownerId: 'u1',
    name: 'Bono pendiente',
    category: 'Otros',
    amountMinor: 800000,
    currency: 'DOP',
    date: '2027-01-15',
    billingPeriod: '2027-01',
    frequency: 'Único',
    description: 'Bonificación especial',
    status: 'Pendiente',
    reconciled: false,
    idempotencyKey: 'k3',
    amountUnit: 'minor',
  },
  {
    id: 'i4',
    ownerId: 'u1',
    name: 'Nómina noviembre',
    category: 'Salario',
    amountMinor: 4000000,
    currency: 'DOP',
    date: '2026-11-26',
    billingPeriod: '2026-11',
    frequency: 'Mensual',
    description: 'Sueldo noviembre',
    status: 'Recibido',
    reconciled: true,
    idempotencyKey: 'k4',
    amountUnit: 'minor',
  },
  {
    id: 'i5',
    ownerId: 'u1',
    name: 'Consultoría USD',
    category: 'Honorarios',
    amountMinor: 95000,
    currency: 'USD',
    date: '2026-12-10',
    billingPeriod: '2026-12',
    frequency: 'Mensual',
    description: 'Cliente exterior',
    status: 'Recibido',
    reconciled: false,
    idempotencyKey: 'k5',
    amountUnit: 'minor',
  },
];

test('computeIngresosKpis separates currency, computes real MoM delta, goal progress, and next upcoming date', () => {
  const kpi = computeIngresosKpis({
    incomes: SAMPLE_INCOMES,
    currency: 'DOP',
    period: '2026-12',
    customGoalMinor: 6500000,
    todayIso: '2026-12-27',
  });
  assert.equal(kpi.receivedThisMonthMinor, 5200000);
  assert.equal(kpi.receivedPrevMonthMinor, 4000000);
  assert.equal(kpi.momDeltaPercent, 30);
  assert.equal(kpi.goalMinor, 6500000);
  assert.equal(kpi.goalPercent, 80);
  assert.equal(kpi.pendingTotalMinor, 800000);
  assert.equal(kpi.pendingCount, 1);
  assert.equal(kpi.nextIncome?.formattedDate, '15/01/2027');
  assert.equal(kpi.nextIncome?.daysUntil, 19);
});

test('buildMonthlyIncomeSeries returns exact monthly totals strictly by currency and received status', () => {
  const series = buildMonthlyIncomeSeries({
    incomes: SAMPLE_INCOMES,
    currency: 'DOP',
    endPeriod: '2026-12',
    monthCount: 3,
  });
  assert.equal(series.length, 3);
  assert.equal(series[0].period, '2026-10');
  assert.equal(series[0].amountMinor, 0);
  assert.equal(series[1].period, '2026-11');
  assert.equal(series[1].amountMinor, 4000000);
  assert.equal(series[2].period, '2026-12');
  assert.equal(series[2].amountMinor, 5200000);
});

test('buildIncomeDistributionByCategory groups received totals descending with integer percentages', () => {
  const slices = buildIncomeDistributionByCategory({
    incomes: SAMPLE_INCOMES,
    currency: 'DOP',
    periodFilter: 'this_month',
    currentPeriod: '2026-12',
  });
  assert.equal(slices.length, 2);
  assert.equal(slices[0].category, 'Salario');
  assert.equal(slices[0].amountMinor, 4000000);
  assert.equal(slices[0].percent, 77);
  assert.equal(slices[1].category, 'Honorarios');
  assert.equal(slices[1].percent, 23);
});

test('filterIncomesForView, axis scale, slash date, and CSV export work accurately', () => {
  assert.equal(formatIncomeSlashDate('2026-12-26'), '26/12/2026');
  const scale = computeIncomeAxisScale(70000);
  assert.ok(scale.domainMax >= 70000);
  assert.equal(scale.ticks[0], 0);

  const filtered = filterIncomesForView({
    incomes: SAMPLE_INCOMES,
    currency: 'DOP',
    category: 'ALL',
    timeframe: 'this_month',
    currentPeriod: '2026-12',
    search: 'profesionales',
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'i2');

  const csv = buildIncomesCsv(filtered);
  assert.ok(csv.includes('Fecha,Tipo,Nombre'));
  assert.ok(csv.includes('12000.00'));
});
