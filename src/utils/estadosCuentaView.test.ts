import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { CreditCard } from '../types/finance';
import type { StatementRecord } from '../types/statement';
import {
  computeStatementUtilization,
  filterStatementHistoryRecords,
  formatFileSizeCompact,
  formatShortMonthYearLabel,
  formatSignedCompactMoney,
  formatSlashDate,
  getStatementDisplayStatus,
} from './estadosCuentaView';

const cardA: CreditCard = {
  id: 'card_a',
  ownerId: 'u1',
  name: 'Popular Visa',
  bank: 'Banco Popular',
  brand: 'Visa',
  lastFour: '4521',
  creditLimit: 80000,
  openingBalance: 0,
  creditLimitMinor: 8000000,
  openingBalanceMinor: 0,
  cutoffDay: 26,
  dueDay: 10,
  currency: 'DOP',
  annualInterestRate: 60,
  color: '#0F172A',
  status: 'Activa',
};

const stmtA: StatementRecord = {
  id: 'st_1',
  ownerId: 'u1',
  cardId: 'card_a',
  period: '2026-12',
  currency: 'DOP',
  cycleStartDate: '2026-11-27',
  cutoffDate: '2026-12-26',
  dueDate: '2027-01-10',
  datesConfirmedFromBank: true,
  previousBalanceMinor: 1800000,
  bankPurchasesMinor: 1650000,
  bankPaymentsMinor: 2000000,
  bankCreditsMinor: 0,
  bankInterestMinor: 65000,
  bankFeesMinor: 35000,
  bankBalanceAtCutoffMinor: 3450000,
  minimumPaymentMinor: 820000,
  fullPaymentToAvoidInterestMinor: 3450000,
  reconciliationStatus: 'reconciled',
  unidentifiedItems: [],
  attachment: null,
  reconciledSnapshot: null,
  reconciledAt: null,
  notes: 'Cierre exacto',
  amountUnit: 'minor',
};

describe('estadosCuentaView utilities', () => {
  it('formats short month/year, slash dates, compact file size, and signed money', () => {
    assert.equal(formatShortMonthYearLabel('2026-12'), 'Dic. 2026');
    assert.equal(formatShortMonthYearLabel('2027-01'), 'Ene. 2027');
    assert.equal(formatSlashDate('2026-12-26'), '26/12/2026');
    assert.equal(formatFileSizeCompact(2.4 * 1024 * 1024), '2.4 MB');
    assert.equal(formatFileSizeCompact(420 * 1024), '420 KB');
    assert.equal(formatSignedCompactMoney(-2000000, 'DOP'), '-RD$ 20,000');
    assert.equal(formatSignedCompactMoney(50000, 'DOP'), '+RD$ 500');
  });

  it('computes utilization percentage and available credit accurately', () => {
    const util = computeStatementUtilization(cardA, 3450000);
    assert.equal(util.limitMinor, 8000000);
    assert.equal(util.availableMinor, 4550000);
    assert.equal(util.percent, 43);
  });

  it('derives display status without mislabeling differences or unregistered periods', () => {
    assert.equal(getStatementDisplayStatus(null, null), 'unregistered');
    assert.equal(getStatementDisplayStatus(stmtA, 0), 'reconciled');
    assert.equal(
      getStatementDisplayStatus({ ...stmtA, reconciliationStatus: 'pending' }, 15000),
      'difference',
    );
    assert.equal(
      getStatementDisplayStatus({ ...stmtA, reconciliationStatus: 'pending' }, 0),
      'pending',
    );
    assert.equal(
      getStatementDisplayStatus({ ...stmtA, reconciliationStatus: 'in_review' }, 15000),
      'in_review',
    );
  });

  it('filters and sorts statement history records newest first', () => {
    const older: StatementRecord = { ...stmtA, id: 'st_0', period: '2026-11', cutoffDate: '2026-11-25' };
    const filtered = filterStatementHistoryRecords({
      statements: [older, stmtA],
      cardMap: new Map([[cardA.id, cardA]]),
      cardId: 'all',
      status: 'all',
      currency: 'DOP',
      search: 'dic. 2026',
    });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, 'st_1');
  });
});
