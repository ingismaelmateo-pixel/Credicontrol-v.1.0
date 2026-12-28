import test from 'node:test';
import assert from 'node:assert/strict';
import type { CreditCard } from '../types/finance';
import {
  detectBankEmblem,
  formatCardSummaryAmount,
  formatInterestRateAnnual,
  resolveCardSurfaceTheme,
  resolveSelectedCardId,
} from './cardsView';

function makeCard(overrides: Partial<CreditCard> = {}): CreditCard {
  return {
    id: 'c1',
    ownerId: 'u1',
    name: 'Tarjeta Principal',
    bank: 'Banco Popular',
    brand: 'Visa',
    lastFour: '4521',
    lastFourDigits: '4521',
    creditLimit: 100000,
    openingBalance: 25000,
    creditLimitMinor: 10000000,
    openingBalanceMinor: 2500000,
    cutoffDay: 25,
    dueDay: 10,
    paymentDueDay: 10,
    currency: 'DOP',
    annualInterestRate: 24,
    color: '#0F172A',
    status: 'Activa',
    ...overrides,
  };
}

test('resolveSelectedCardId preserves active selection when present and falls back to first visible item', () => {
  const items = [
    { card: makeCard({ id: 'c1' }) },
    { card: makeCard({ id: 'c2', name: 'Tarjeta Viajes' }) },
  ];

  assert.equal(resolveSelectedCardId(items, 'c2'), 'c2');
  assert.equal(resolveSelectedCardId(items, 'missing'), 'c1');
  assert.equal(resolveSelectedCardId(items, null), 'c1');
  assert.equal(resolveSelectedCardId([], 'c1'), null);
});

test('resolveCardSurfaceTheme applies utilization colors and bank-aware dark surfaces', () => {
  const greenTheme = resolveCardSurfaceTheme(makeCard({ color: '#065F46' }), 30);
  assert.equal(greenTheme.ringStroke, '#38BDF8');

  const warnTheme = resolveCardSurfaceTheme(makeCard({ color: '#0F172A' }), 65);
  assert.equal(warnTheme.ringStroke, '#F59E0B');

  const critTheme = resolveCardSurfaceTheme(makeCard({ color: '#0F172A' }), 88);
  assert.equal(critTheme.ringStroke, '#F87171');
});

test('formatCardSummaryAmount omits .00 decimals on whole amounts and preserves exact cents', () => {
  assert.equal(formatCardSummaryAmount(2500000, 'DOP'), 'RD$ 25,000');
  assert.equal(formatCardSummaryAmount(2500050, 'DOP'), 'RD$ 25,000.50');
  assert.equal(formatCardSummaryAmount(39749, 'USD'), 'US$ 397.49');
});

test('formatInterestRateAnnual formats fixed 2-decimal percentage label', () => {
  assert.equal(formatInterestRateAnnual(24), '24.00% anual');
  assert.equal(formatInterestRateAnnual(58.5), '58.50% anual');
});

test('detectBankEmblem identifies major banks and AMEX cards cleanly', () => {
  assert.equal(detectBankEmblem('Banco Popular', 'Visa'), 'popular');
  assert.equal(detectBankEmblem('Banco BHD', 'Mastercard'), 'bhd');
  assert.equal(detectBankEmblem('Banreservas', 'Visa'), 'banreservas');
  assert.equal(detectBankEmblem('Scotiabank', 'American Express'), 'scotiabank');
  assert.equal(detectBankEmblem('Banco Internacional', 'American Express'), 'amex');
  assert.equal(detectBankEmblem('Otro Banco', 'Visa'), 'generic');
});
