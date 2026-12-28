import test from 'node:test';
import assert from 'node:assert/strict';
import type { CreditCard } from '../types/finance';
import type { LedgerTransaction, UnifiedLedgerEntry } from '../types/transaction';
import {
  buildCategoryDistribution,
  buildVisiblePageNumbers,
  computeConsumosKpisMinor,
  filterConsumosHistory,
  formatConsumoCompactMoney,
  formatShortSlashDate,
  paginateItems,
  projectCardUtilizationAfterChangeMinor,
} from './consumosView';

const cards: CreditCard[] = [
  {
    id: 'c1',
    ownerId: 'u1',
    name: 'Popular Oro',
    bank: 'Banco Popular',
    brand: 'Visa',
    lastFour: '4521',
    lastFourDigits: '4521',
    creditLimit: 100000,
    openingBalance: 0,
    creditLimitMinor: 10000000,
    openingBalanceMinor: 0,
    cutoffDay: 15,
    dueDay: 5,
    paymentDueDay: 5,
    currency: 'DOP',
    annualInterestRate: 60,
    color: '#0F172A',
    status: 'Activa',
  },
  {
    id: 'c2',
    ownerId: 'u1',
    name: 'BHD Platinum',
    bank: 'Banco BHD',
    brand: 'Mastercard',
    lastFour: '7832',
    lastFourDigits: '7832',
    creditLimit: 80000,
    openingBalance: 0,
    creditLimitMinor: 8000000,
    openingBalanceMinor: 0,
    cutoffDay: 22,
    dueDay: 12,
    paymentDueDay: 12,
    currency: 'DOP',
    annualInterestRate: 58,
    color: '#065F46',
    status: 'Activa',
  },
];

function makeTx(overrides: Partial<LedgerTransaction>): LedgerTransaction {
  return {
    id: 'tx1',
    ownerId: 'u1',
    cardId: 'c1',
    date: '2026-12-10',
    billingPeriod: '2026-12',
    merchant: 'Supermercado',
    description: 'Compra',
    category: 'Alimentación',
    amountMinor: 1000000,
    currency: 'DOP',
    type: 'Compra',
    direction: 'charge',
    status: 'Contabilizado',
    installmentCount: 1,
    installmentsPaid: 0,
    idempotencyKey: 'tx1',
    notes: '',
    amountUnit: 'minor',
    ...overrides,
  };
}

test('computeConsumosKpisMinor computes totals, MoM delta, top category, top card, and daily average isolated by currency', () => {
  const txs: LedgerTransaction[] = [
    makeTx({ id: '1', idempotencyKey: '1', cardId: 'c1', category: 'Alimentación', amountMinor: 1500000, date: '2026-12-04' }),
    makeTx({ id: '2', idempotencyKey: '2', cardId: 'c2', category: 'Combustible', amountMinor: 900000, date: '2026-12-08' }),
    makeTx({ id: '3', idempotencyKey: '3', cardId: 'c1', category: 'Salud', amountMinor: 700000, date: '2026-12-12' }),
    // Previous month DOP
    makeTx({ id: '4', idempotencyKey: '4', cardId: 'c1', category: 'Alimentación', amountMinor: 2000000, date: '2026-11-12' }),
    // Reversed and credit and USD must be excluded from DOP charge KPIs
    makeTx({ id: '5', idempotencyKey: '5', cardId: 'c1', amountMinor: 500000, status: 'Revertido' }),
    makeTx({ id: '6', idempotencyKey: '6', cardId: 'c1', amountMinor: 300000, direction: 'credit', type: 'Devolución' }),
    makeTx({ id: '7', idempotencyKey: '7', cardId: 'c1', amountMinor: 10000, currency: 'USD' }),
  ];

  const kpis = computeConsumosKpisMinor({
    transactions: txs,
    cards,
    currency: 'DOP',
    period: '2026-12',
  });

  assert.equal(kpis.totalCurrentMinor, 3100000);
  assert.equal(kpis.totalPreviousMinor, 2000000);
  assert.equal(kpis.momDeltaPercent, 55);
  assert.equal(kpis.topCategory?.category, 'Alimentación');
  assert.equal(kpis.topCard?.cardName, 'Popular Oro');
  assert.equal(kpis.dailyAverageMinor, Math.round(3100000 / 31));
  assert.equal(kpis.chargeCount, 3);
});

test('buildCategoryDistribution sorts descending and groups overflow into Otros', () => {
  const txs: LedgerTransaction[] = [
    makeTx({ id: '1', category: 'Alimentación', amountMinor: 400000 }),
    makeTx({ id: '2', category: 'Combustible', amountMinor: 300000 }),
    makeTx({ id: '3', category: 'Transporte', amountMinor: 200000 }),
    makeTx({ id: '4', category: 'Salud', amountMinor: 150000 }),
    makeTx({ id: '5', category: 'Tecnología', amountMinor: 100000 }),
    makeTx({ id: '6', category: 'Educación', amountMinor: 50000 }),
    makeTx({ id: '7', category: 'Entretenimiento', amountMinor: 50000 }),
  ];

  const dist = buildCategoryDistribution({
    transactions: txs,
    currency: 'DOP',
    period: '2026-12',
    maxSlices: 6,
  });

  assert.equal(dist.totalMinor, 1250000);
  assert.equal(dist.items.length, 6);
  assert.equal(dist.items[0].category, 'Alimentación');
  assert.equal(dist.items[5].category, 'Otros');
  assert.equal(dist.items[5].amountMinor, 100000);
});

test('filterConsumosHistory excludes payments by default and filters by tab, search, and category', () => {
  const entries: UnifiedLedgerEntry[] = [
    {
      key: 'tx_1',
      id: '1',
      kind: 'transaction',
      cardId: 'c1',
      date: '2026-12-10',
      billingPeriod: '2026-12',
      merchant: 'Supermercado Nacional',
      description: 'Compra semanal',
      category: 'Alimentación',
      typeLabel: 'Compra',
      amountMinor: 500000,
      signedEffectMinor: 500000,
      currency: 'DOP',
      status: 'Contabilizado',
      installmentCount: 1,
      installmentsPaid: 0,
    },
    {
      key: 'tx_2',
      id: '2',
      kind: 'transaction',
      cardId: 'c2',
      date: '2026-12-11',
      billingPeriod: '2026-12',
      merchant: 'Plaza Lama',
      description: 'TV en cuotas',
      category: 'Tecnología',
      typeLabel: 'Compra',
      amountMinor: 2400000,
      signedEffectMinor: 2400000,
      currency: 'DOP',
      status: 'Pendiente',
      installmentCount: 6,
      installmentsPaid: 0,
    },
    {
      key: 'pay_1',
      id: 'p1',
      kind: 'payment',
      cardId: 'c1',
      date: '2026-12-12',
      billingPeriod: '2026-12',
      merchant: 'Cuenta corriente',
      description: 'Pago',
      category: 'Pago',
      typeLabel: 'Pago',
      amountMinor: 500000,
      signedEffectMinor: -500000,
      currency: 'DOP',
      status: 'Contabilizado',
      installmentCount: 1,
      installmentsPaid: 0,
    },
  ];

  const onlyTx = filterConsumosHistory(entries, {
    tab: 'all',
    search: '',
    cardId: 'ALL',
    category: 'ALL',
    type: 'ALL',
    status: 'ALL',
    currency: 'DOP',
    period: '2026-12',
  });
  assert.equal(onlyTx.length, 2);

  const installments = filterConsumosHistory(entries, {
    tab: 'installments',
    search: 'plaza',
    cardId: 'ALL',
    category: 'ALL',
    type: 'ALL',
    status: 'ALL',
    currency: 'DOP',
    period: '2026-12',
  });
  assert.equal(installments.length, 1);
  assert.equal(installments[0].id, '2');
});

test('paginateItems and buildVisiblePageNumbers handle boundaries cleanly', () => {
  const data = Array.from({ length: 12 }, (_, i) => i + 1);
  const p2 = paginateItems(data, 2, 5);
  assert.deepEqual(p2.items, [6, 7, 8, 9, 10]);
  assert.equal(p2.startItem, 6);
  assert.equal(p2.endItem, 10);
  assert.equal(p2.totalPages, 3);

  assert.deepEqual(buildVisiblePageNumbers(1, 3), [1, 2, 3]);
  assert.deepEqual(buildVisiblePageNumbers(1, 10), [1, 2, 'ellipsis', 10]);
  assert.deepEqual(buildVisiblePageNumbers(5, 10), [1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
});

test('projectCardUtilizationAfterChangeMinor projects charge and payment effects accurately', () => {
  const afterCharge = projectCardUtilizationAfterChangeMinor({
    limitMinor: 10000000,
    currentBalanceMinor: 5000000,
    deltaMinor: 6000000,
  });
  assert.equal(afterCharge.projectedUtilizationPercent, 110);
  assert.equal(afterCharge.exceedsLimit, true);

  const afterPayment = projectCardUtilizationAfterChangeMinor({
    limitMinor: 10000000,
    currentBalanceMinor: 5000000,
    deltaMinor: -2500000,
  });
  assert.equal(afterPayment.projectedBalanceMinor, 2500000);
  assert.equal(afterPayment.projectedUtilizationPercent, 25);
  assert.equal(afterPayment.exceedsLimit, false);
});

test('formatConsumoCompactMoney and formatShortSlashDate format clean localized output', () => {
  assert.equal(formatConsumoCompactMoney(3250000, 'DOP'), 'RD$ 32,500');
  assert.equal(formatConsumoCompactMoney(12550, 'USD'), 'US$ 125.50');
  assert.equal(formatShortSlashDate('2026-12-26'), '26/12/2026');
});
