import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCardAvailabilityMinor,
  filterAndSortCards,
  fromMinorUnits,
  getCardTotalsByCurrencyMinor,
  getUtilizationWarnings,
  parseMoneyInputToMinor,
  toMinorUnits,
  validateAdjustmentReasonAndAmount,
  validateCardForm,
} from './calculations.ts';
import type { CreditCard } from '../types/finance.ts';

test('minor unit conversion avoids floating-point drift', () => {
  assert.equal(toMinorUnits(1000.1 + 0.2), 100030);
  assert.equal(fromMinorUnits(100030), 1000.3);
  assert.equal(parseMoneyInputToMinor('12500.50'), 1250050);
  assert.equal(parseMoneyInputToMinor('12500,5'), 1250050);
  assert.equal(parseMoneyInputToMinor('999'), 99900);
  assert.equal(parseMoneyInputToMinor('abc'), null);
  assert.equal(parseMoneyInputToMinor('12.345'), null);
});

test('calculateCardAvailabilityMinor uses exact integer arithmetic', () => {
  const res = calculateCardAvailabilityMinor(10000000, 3250050); // 100,000.00 limit, 32,500.50 used
  assert.equal(res.availableMinor, 6749950);
  assert.equal(res.utilizationPercent, 32.5);
  assert.equal(res.availablePercent, 67.5);
});

test('getUtilizationWarnings triggers >50%, >80%, and <10% available thresholds', () => {
  assert.equal(getUtilizationWarnings(100000, 50000).length, 0);

  const over50 = getUtilizationWarnings(100000, 55000);
  assert.equal(over50.length, 1);
  assert.equal(over50[0].level, 'warning50');

  const over80 = getUtilizationWarnings(100000, 85000);
  assert.equal(over80.some((w) => w.level === 'warning80'), true);
  assert.equal(over80.some((w) => w.level === 'critical10'), false);

  const lowAvail = getUtilizationWarnings(100000, 92000);
  assert.equal(lowAvail.some((w) => w.level === 'critical10'), true);
  assert.equal(lowAvail.some((w) => w.level === 'warning80'), true);
});

test('validateCardForm enforces limit > 0, opening <= limit, numeric 4 digits, days 1-31, rate >= 0', () => {
  const bad = validateCardForm({
    name: '',
    bank: '',
    brand: 'Visa',
    lastFourDigits: '12ab',
    creditLimitRaw: '0',
    openingBalanceRaw: '500',
    currency: 'DOP',
    cutoffDayRaw: '35',
    paymentDueDayRaw: '0',
    annualInterestRateRaw: '-5',
    color: 'invalid',
    status: 'Activa',
  });
  assert.ok(bad.errors.name);
  assert.ok(bad.errors.bank);
  assert.ok(bad.errors.lastFourDigits);
  assert.ok(bad.errors.creditLimit);
  assert.ok(bad.errors.cutoffDay);
  assert.ok(bad.errors.paymentDueDay);
  assert.ok(bad.errors.annualInterestRate);
  assert.ok(bad.errors.color);

  const exceedsLimit = validateCardForm({
    name: 'Popular Oro',
    bank: 'Banco Popular',
    brand: 'Visa',
    lastFourDigits: '4821',
    creditLimitRaw: '50000',
    openingBalanceRaw: '50000.01',
    currency: 'DOP',
    cutoffDayRaw: '15',
    paymentDueDayRaw: '5',
    annualInterestRateRaw: '60',
    color: '#0F172A',
    status: 'Activa',
  });
  assert.ok(exceedsLimit.errors.openingBalance);

  const valid = validateCardForm({
    name: 'Popular Oro',
    bank: 'Banco Popular',
    brand: 'Visa',
    lastFourDigits: '4821',
    creditLimitRaw: '120000.50',
    openingBalanceRaw: '18500.25',
    currency: 'DOP',
    cutoffDayRaw: '15',
    paymentDueDayRaw: '5',
    annualInterestRateRaw: '58.5',
    color: '#0F172A',
    status: 'Inactiva',
  });
  assert.equal(Object.keys(valid.errors).length, 0);
  assert.equal(valid.creditLimitMinor, 12000050);
  assert.equal(valid.openingBalanceMinor, 1850025);
});

test('validateAdjustmentReasonAndAmount requires reason and respects credit limit', () => {
  const bad = validateAdjustmentReasonAndAmount('8000', 'ok', 1000000);
  assert.ok(bad.errors.reason);
  assert.equal(bad.errors.targetBalance, undefined);

  const tooHigh = validateAdjustmentReasonAndAmount('15000', 'Ajuste por conciliación bancaria', 1000000);
  assert.ok(tooHigh.errors.targetBalance);

  const ok = validateAdjustmentReasonAndAmount('8500.50', 'Ajuste por conciliación bancaria', 1000000);
  assert.equal(Object.keys(ok.errors).length, 0);
  assert.equal(ok.targetBalanceMinor, 850050);
});

test('filterAndSortCards and currency totals strictly isolate DOP and USD', () => {
  const makeCard = (
    id: string,
    name: string,
    bank: string,
    currency: 'DOP' | 'USD',
    status: CreditCard['status'],
    limitMinor: number,
    usedMinor: number,
  ) => ({
    card: {
      id,
      ownerId: 'u1',
      name,
      bank,
      brand: 'Visa' as const,
      lastFour: '1234',
      lastFourDigits: '1234',
      creditLimit: fromMinorUnits(limitMinor),
      openingBalance: fromMinorUnits(usedMinor),
      creditLimitMinor: limitMinor,
      openingBalanceMinor: usedMinor,
      cutoffDay: 15,
      dueDay: 5,
      paymentDueDay: 5,
      currency,
      annualInterestRate: 50,
      color: '#0F172A',
      status,
    },
    limitMinor,
    usedMinor,
    availableMinor: limitMinor - usedMinor,
    utilizationPercent: calculateCardAvailabilityMinor(limitMinor, usedMinor).utilizationPercent,
  });

  const list = [
    makeCard('1', 'Popular Oro', 'Banco Popular', 'DOP', 'Activa', 12000000, 3000000),
    makeCard('2', 'BHD Platinum', 'Banco BHD', 'DOP', 'Inactiva', 8000000, 5000000),
    makeCard('3', 'Reservas USD', 'Banreservas', 'USD', 'Activa', 500000, 100000),
  ];

  const dopOnly = filterAndSortCards(list, {
    search: '',
    bank: 'ALL',
    status: 'ALL',
    currency: 'DOP',
    sortBy: 'balance_desc',
  });
  assert.deepEqual(dopOnly.map((i) => i.card.id), ['2', '1']);

  const searchHit = filterAndSortCards(list, {
    search: 'bhd',
    bank: 'ALL',
    status: 'Inactiva',
    currency: 'ALL',
    sortBy: 'name_asc',
  });
  assert.equal(searchHit.length, 1);
  assert.equal(searchHit[0].card.id, '2');

  const totals = getCardTotalsByCurrencyMinor(list);
  assert.equal(totals.DOP.cardCount, 2);
  assert.equal(totals.DOP.activeCount, 1);
  assert.equal(totals.DOP.totalLimitMinor, 20000000);
  assert.equal(totals.DOP.totalBalanceMinor, 8000000);
  assert.equal(totals.DOP.totalAvailableMinor, 12000000);
  assert.equal(totals.DOP.utilizationPercent, 40);

  assert.equal(totals.USD.cardCount, 1);
  assert.equal(totals.USD.totalLimitMinor, 500000);
  assert.equal(totals.USD.totalBalanceMinor, 100000);
  assert.equal(totals.USD.totalAvailableMinor, 400000);
  assert.equal(totals.USD.utilizationPercent, 20);
});
