import assert from 'node:assert/strict';
import test from 'node:test';
import type { CreditCard } from '../types/finance';
import type { ReserveRecord } from '../types/planning';
import {
  buildReserveCalendarDays,
  buildReservesCsv,
  computeReservasKpis,
  computeReservePlanSummary,
  filterReservesForView,
  formatReserveMonthTitle,
  getReserveDisplayBadge,
} from './reservasView';

const SAMPLE_CARDS: CreditCard[] = [
  {
    id: 'c1',
    ownerId: 'u1',
    name: 'Popular Oro',
    bank: 'Banco Popular',
    brand: 'Visa',
    lastFour: '4521',
    currency: 'DOP',
    creditLimit: 100000,
    openingBalance: 18500,
    cutoffDay: 15,
    dueDay: 5,
    annualInterestRate: 60,
    color: '#1D4ED8',
    status: 'Activa',
  },
];

const SAMPLE_RESERVES: ReserveRecord[] = [
  {
    id: 'r1',
    ownerId: 'u1',
    name: 'Pago Tarjeta Visa',
    cardId: 'c1',
    targetAmountMinor: 1000000,
    accumulatedAmountMinor: 1000000,
    currency: 'DOP',
    targetDate: '2027-01-05',
    status: 'Activa',
    notes: 'Total corte',
    amountUnit: 'minor',
  },
  {
    id: 'r2',
    ownerId: 'u1',
    name: 'Pago Tarjeta BHD',
    cardId: 'c1',
    targetAmountMinor: 1400000,
    accumulatedAmountMinor: 850000,
    currency: 'DOP',
    targetDate: '2027-01-15',
    status: 'Activa',
    notes: 'Parcial',
    amountUnit: 'minor',
  },
  {
    id: 'r3',
    ownerId: 'u1',
    name: 'Reserva USD',
    cardId: 'c1',
    targetAmountMinor: 40000,
    accumulatedAmountMinor: 25000,
    currency: 'USD',
    targetDate: '2027-01-18',
    status: 'Activa',
    notes: 'Dólares',
    amountUnit: 'minor',
  },
];

test('computeReservasKpis separates currency and computes covered counts + next payment date', () => {
  const kpi = computeReservasKpis({
    reserves: SAMPLE_RESERVES,
    currency: 'DOP',
    availableMinor: 2150000,
    todayIso: '2026-12-27',
  });
  assert.equal(kpi.totalReservedMinor, 1850000);
  assert.equal(kpi.plannedTotalMinor, 2400000);
  assert.equal(kpi.overallCoveragePercent, 77);
  assert.equal(kpi.coveredCount, 1);
  assert.equal(kpi.totalCount, 2);
  assert.equal(kpi.nextPayment?.formattedDate, '05/01/2027');
  assert.equal(kpi.nextPayment?.daysUntil, 9);
  assert.equal(kpi.availableMinor, 2150000);
});

test('computeReservePlanSummary computes planned, reserved, pending and percent accurately', () => {
  const plan = computeReservePlanSummary({
    reserves: SAMPLE_RESERVES,
    currency: 'DOP',
    timeframe: 'next_month',
    currentPeriod: '2026-12',
  });
  assert.equal(plan.plannedMinor, 2400000);
  assert.equal(plan.reservedMinor, 1850000);
  assert.equal(plan.pendingMinor, 550000);
  assert.equal(plan.completionPercent, 77);
  assert.equal(getReserveDisplayBadge(SAMPLE_RESERVES[0]).label, 'Reservado');
  assert.equal(getReserveDisplayBadge(SAMPLE_RESERVES[1]).label, 'Programado');
});

test('buildReserveCalendarDays highlights covered and scheduled dates cleanly', () => {
  assert.equal(formatReserveMonthTitle('2027-01'), 'Enero 2027');
  const days = buildReserveCalendarDays({
    period: '2027-01',
    reserves: SAMPLE_RESERVES,
    currency: 'DOP',
  });
  const day5 = days.find((d) => d.isCurrentMonth && d.day === 5);
  const day15 = days.find((d) => d.isCurrentMonth && d.day === 15);
  assert.equal(day5?.reserves.length, 1);
  assert.equal(day5?.allCovered, true);
  assert.equal(day15?.reserves.length, 1);
  assert.equal(day15?.allCovered, false);
});

test('filterReservesForView and buildReservesCsv handle search, state filter, and CSV export', () => {
  const cardMap = new Map(SAMPLE_CARDS.map((c) => [c.id, c]));
  const filtered = filterReservesForView({
    reserves: SAMPLE_RESERVES,
    currency: 'DOP',
    stateFilter: 'covered',
    timeframe: 'all',
    currentPeriod: '2026-12',
    search: 'visa',
    cardMap,
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'r1');

  const csv = buildReservesCsv(filtered, cardMap);
  assert.ok(csv.includes('Fecha Objetivo,Nombre,Tarjeta'));
  assert.ok(csv.includes('10000.00'));
});
