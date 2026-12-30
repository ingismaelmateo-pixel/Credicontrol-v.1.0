import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { CreditCard } from '../types/finance';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import {
  buildCalendarEventsForPeriod,
  buildMonthCalendarGrid,
  buildUpcomingCalendarEvents,
  buildYearCalendarOverview,
  computeCalendarKpis,
  formatCountdownLabel,
  formatMonthTitle,
  formatSpanishDayMonth,
  formatSpanishShortMonthBadge,
} from './calendarioView';

const sampleCards: CreditCard[] = [
  {
    id: 'c_bhd',
    ownerId: 'u1',
    name: 'BHD Mastercard',
    bank: 'Banco BHD',
    brand: 'Mastercard',
    lastFour: '7832',
    creditLimit: 80000,
    openingBalance: 8750,
    creditLimitMinor: 8000000,
    openingBalanceMinor: 875000,
    cutoffDay: 20,
    dueDay: 10,
    currency: 'DOP',
    annualInterestRate: 60,
    color: '#065F46',
    status: 'Activa',
  },
  {
    id: 'c_pop',
    ownerId: 'u1',
    name: 'Popular Visa',
    bank: 'Banco Popular',
    brand: 'Visa',
    lastFour: '4521',
    creditLimit: 120000,
    openingBalance: 12500,
    creditLimitMinor: 12000000,
    openingBalanceMinor: 1250000,
    cutoffDay: 26,
    dueDay: 10,
    currency: 'DOP',
    annualInterestRate: 60,
    color: '#0F172A',
    status: 'Activa',
  },
  {
    id: 'c_usd',
    ownerId: 'u1',
    name: 'Reservas USD',
    bank: 'Banreservas',
    brand: 'Visa',
    lastFour: '9042',
    creditLimit: 4000,
    openingBalance: 0,
    creditLimitMinor: 400000,
    openingBalanceMinor: 0,
    cutoffDay: 15,
    dueDay: 5,
    currency: 'USD',
    annualInterestRate: 24,
    color: '#1E3A8A',
    status: 'Activa',
  },
];

const samplePayments: LedgerPayment[] = [
  {
    id: 'p_dop_1',
    ownerId: 'u1',
    cardId: 'c_pop',
    date: '2027-01-03',
    billingPeriod: '2027-01',
    amountMinor: 280000,
    currency: 'DOP',
    method: 'Transferencia bancaria',
    sourceAccount: 'Cuenta corriente',
    reference: 'TRX-100',
    status: 'Contabilizado',
    idempotencyKey: 'k1',
    notes: '',
    amountUnit: 'minor',
  },
  {
    id: 'p_usd_1',
    ownerId: 'u1',
    cardId: 'c_usd',
    date: '2027-01-04',
    billingPeriod: '2027-01',
    amountMinor: 15000,
    currency: 'USD',
    method: 'Transferencia bancaria',
    sourceAccount: 'Cuenta USD',
    reference: 'TRX-200',
    status: 'Contabilizado',
    idempotencyKey: 'k2',
    notes: '',
    amountUnit: 'minor',
  },
  {
    id: 'p_pend_1',
    ownerId: 'u1',
    cardId: 'c_bhd',
    date: '2027-01-06',
    billingPeriod: '2027-01',
    amountMinor: 50000,
    currency: 'DOP',
    method: 'Transferencia bancaria',
    sourceAccount: 'Cuenta ahorros',
    reference: 'TRX-300',
    status: 'Pendiente',
    idempotencyKey: 'k3',
    notes: '',
    amountUnit: 'minor',
  },
];

const sampleTx: LedgerTransaction[] = [];

describe('calendarioView utilities', () => {
  it('buildMonthCalendarGrid returns Sunday-first complete weeks with trailing/leading days', () => {
    const cells = buildMonthCalendarGrid('2027-01');
    assert.equal(cells.length % 7, 0);
    // Jan 1, 2027 is Friday -> 5 leading days (Sun Dec 27..Thu Dec 31)
    assert.equal(cells[0].iso, '2026-12-27');
    assert.equal(cells[0].inCurrentMonth, false);
    assert.equal(cells[5].iso, '2027-01-01');
    assert.equal(cells[5].inCurrentMonth, true);
    assert.equal(cells[cells.length - 1].inCurrentMonth, false);
    assert.equal(cells[cells.length - 1].iso, '2027-02-06');
  });

  it('buildCalendarEventsForPeriod maps cutoffs, dues, posted payments, and pending payments', () => {
    const events = buildCalendarEventsForPeriod({
      period: '2027-01',
      cards: sampleCards,
      transactions: sampleTx,
      ledgerPayments: samplePayments,
      todayIso: '2027-01-05',
    });

    assert.ok(events.some((e) => e.type === 'cutoff' && e.date === '2027-01-26' && e.cardId === 'c_pop'));
    assert.ok(events.some((e) => e.type === 'due' && e.date === '2027-01-10' && e.cardId === 'c_bhd'));
    assert.ok(events.some((e) => e.type === 'paid' && e.date === '2027-01-03' && e.amountMinor === 280000));
    assert.ok(events.some((e) => e.type === 'other' && e.date === '2027-01-06' && e.status === 'En tránsito'));
  });

  it('computeCalendarKpis isolates DOP and USD monthly payments and counts active cards/events', () => {
    const events = buildCalendarEventsForPeriod({
      period: '2027-01',
      cards: sampleCards,
      transactions: sampleTx,
      ledgerPayments: samplePayments,
      todayIso: '2027-01-05',
    });
    const kpis = computeCalendarKpis({
      period: '2027-01',
      cards: sampleCards,
      monthEvents: events,
      ledgerPayments: samplePayments,
    });

    assert.equal(kpis.activeCardsCount, 3);
    assert.equal(kpis.upcomingCutoffCount, 3);
    assert.equal(kpis.monthlyPaidDopMinor, 280000);
    assert.equal(kpis.monthlyPaidUsdMinor, 15000);
    assert.equal(kpis.monthlyPaidCount, 2);
    assert.ok(kpis.pendingDueThisMonthCount >= 2);
  });

  it('buildUpcomingCalendarEvents returns sorted upcoming events across month boundaries', () => {
    const upcoming = buildUpcomingCalendarEvents({
      cards: sampleCards,
      transactions: sampleTx,
      ledgerPayments: samplePayments,
      todayIso: '2027-01-05',
      limit: 5,
    });

    assert.ok(upcoming.length > 0);
    assert.ok(upcoming[0].date >= '2027-01-05');
    for (let i = 1; i < upcoming.length; i += 1) {
      assert.ok(upcoming[i].date >= upcoming[i - 1].date);
    }
  });

  it('buildYearCalendarOverview builds 12 months with accurate event type counts', () => {
    const overview = buildYearCalendarOverview({
      year: 2027,
      cards: sampleCards,
      transactions: sampleTx,
      ledgerPayments: samplePayments,
      todayIso: '2027-01-05',
    });

    assert.equal(overview.length, 12);
    assert.equal(overview[0].label, 'Enero');
    assert.equal(overview[0].cutoffCount, 3);
    assert.equal(overview[0].paidCount, 2);
    assert.equal(overview[11].label, 'Diciembre');
  });

  it('Spanish formatting helpers produce clean labels and countdowns', () => {
    assert.equal(formatMonthTitle('2027-01'), 'Enero 2027');
    assert.equal(formatSpanishDayMonth('2027-01-26'), '26 de enero');
    assert.deepEqual(formatSpanishShortMonthBadge('2027-02-10'), { dayNum: '10', monthShort: 'FEB' });
    assert.equal(formatCountdownLabel(0), 'Hoy');
    assert.equal(formatCountdownLabel(1), 'Mañana');
    assert.equal(formatCountdownLabel(5), 'En 5 días');
    assert.equal(formatCountdownLabel(-2), 'Hace 2 días');
  });

  it('buildCalendarEventsForPeriod includes loan due dates and recorded loan payments', () => {
    const events = buildCalendarEventsForPeriod({
      period: '2027-01',
      cards: sampleCards,
      transactions: sampleTx,
      ledgerPayments: samplePayments,
      loans: [
        {
          id: 'loan_cal_1',
          ownerId: 'u1',
          name: 'Préstamo Personal',
          lender: 'Banco Popular',
          category: 'Préstamo personal',
          kind: 'Préstamo',
          currency: 'DOP',
          principalMinor: 5_000_000,
          remainingBalanceMinor: 3_200_000,
          annualInterestRate: 12,
          installmentAmountMinor: 500_000,
          termMonths: 12,
          installmentsPaid: 4,
          startDate: '2026-09-18',
          nextDueDate: '2027-01-18',
          frequency: 'Mensual',
          status: 'Activo',
          notes: '',
          idempotencyKey: 'loan_cal_1',
          amountUnit: 'minor',
        },
      ],
      loanPayments: [
        {
          id: 'lp_cal_1',
          ownerId: 'u1',
          loanId: 'loan_cal_1',
          date: '2027-01-09',
          billingPeriod: '2027-01',
          amountMinor: 500_000,
          principalPaidMinor: 468_000,
          interestPaidMinor: 32_000,
          currency: 'DOP',
          paymentType: 'Cuota',
          paymentMethod: 'Transferencia bancaria',
          reference: 'LP-1',
          notes: '',
          idempotencyKey: 'lp_cal_1',
          amountUnit: 'minor',
        },
      ],
      todayIso: '2027-01-05',
    });

    const loanDue = events.find((e) => e.loanId === 'loan_cal_1' && e.type === 'due');
    const loanPaid = events.find((e) => e.loanId === 'loan_cal_1' && e.type === 'paid');
    assert.ok(loanDue);
    assert.equal(loanDue.date, '2027-01-18');
    assert.equal(loanDue.amountMinor, 500_000);
    assert.ok(loanPaid);
    assert.equal(loanPaid.date, '2027-01-09');
    assert.equal(loanPaid.amountMinor, 500_000);
  });
});

