import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CreditCard } from '../types/finance';
import type { IncomeRecord } from '../types/planning';
import type { LoanPaymentRecord, LoanRecord } from '../types/loan';
import {
  advanceDueDateIso,
  buildAmortizationSchedule,
  buildDebtPortfolioDonutSlices,
  buildLoanVsDebtMonthlySeries,
  buildLoansCsv,
  calculatePeriodicInstallmentMinor,
  computeLoanPaymentBreakdown,
  computeLoansKpis,
  filterAndSortLoans,
  resolveEffectiveLoanStatus,
  validateLoanForm,
  validateLoanPaymentForm,
} from './loansView';

const makeLoan = (overrides: Partial<LoanRecord> = {}): LoanRecord => ({
  id: 'loan_1',
  ownerId: 'u1',
  name: 'Préstamo Personal',
  lender: 'Banco Popular',
  category: 'Préstamo personal',
  kind: 'Préstamo',
  currency: 'DOP',
  principalMinor: 5_000_000, // RD$ 50,000
  remainingBalanceMinor: 3_200_000, // RD$ 32,000
  annualInterestRate: 12,
  installmentAmountMinor: 500_000, // RD$ 5,000
  termMonths: 12,
  installmentsPaid: 4,
  startDate: '2026-08-28',
  nextDueDate: '2026-12-28',
  frequency: 'Mensual',
  status: 'Activo',
  notes: '',
  idempotencyKey: 'loan_1',
  amountUnit: 'minor',
  ...overrides,
});

describe('loansView math, amortization, KPIs, and validations', () => {
  it('calculates fixed monthly installment accurately for 0% and positive TEA', () => {
    const zeroRate = calculatePeriodicInstallmentMinor({
      principalMinor: 1_200_000, // 12,000
      annualInterestRate: 0,
      termCount: 12,
      frequency: 'Mensual',
    });
    assert.equal(zeroRate, 100_000);

    // 100,000 at 12% APR over 12 months => ~8,884.88 -> 888,488 minor units
    const withRate = calculatePeriodicInstallmentMinor({
      principalMinor: 10_000_000,
      annualInterestRate: 12,
      termCount: 12,
      frequency: 'Mensual',
    });
    assert.ok(withRate >= 888_480 && withRate <= 888_500, `Expected ~888488, got ${withRate}`);
  });

  it('builds amortization schedule that ends at zero balance', () => {
    const loan = makeLoan({
      principalMinor: 1_200_000,
      remainingBalanceMinor: 1_200_000,
      annualInterestRate: 12,
      termMonths: 6,
      installmentsPaid: 0,
      installmentAmountMinor: calculatePeriodicInstallmentMinor({
        principalMinor: 1_200_000,
        annualInterestRate: 12,
        termCount: 6,
        frequency: 'Mensual',
      }),
      startDate: '2026-11-15',
      nextDueDate: '2026-12-15',
    });

    const schedule = buildAmortizationSchedule(loan, '2026-12-10');
    assert.equal(schedule.length, 6);
    assert.equal(schedule[schedule.length - 1].endingBalanceMinor, 0);
    assert.equal(schedule[0].isCurrent, true);
    assert.equal(schedule[0].isOverdue, false);
  });

  it('advances due dates cleanly including end-of-month clamping', () => {
    assert.equal(advanceDueDateIso('2027-01-31', 'Mensual'), '2027-02-28');
    assert.equal(advanceDueDateIso('2026-12-28', 'Mensual'), '2027-01-28');
    assert.equal(advanceDueDateIso('2026-12-01', 'Quincenal'), '2026-12-16');
    assert.equal(advanceDueDateIso('2026-12-01', 'Semanal'), '2026-12-08');
  });

  it('splits payment into interest + principal and settles loan when paid in full', () => {
    const loan = makeLoan({
      remainingBalanceMinor: 1_000_000, // 10,000
      annualInterestRate: 12, // 1% monthly -> 100
      installmentsPaid: 2,
      termMonths: 10,
      nextDueDate: '2026-12-28',
    });

    const partial = computeLoanPaymentBreakdown({
      loan,
      amountMinor: 500_000, // 5,000
      paymentType: 'Cuota',
    });
    assert.equal(partial.interestPaidMinor, 10_000); // 100
    assert.equal(partial.principalPaidMinor, 490_000); // 4,900
    assert.equal(partial.nextRemainingBalanceMinor, 510_000);
    assert.equal(partial.newInstallmentsPaid, 3);
    assert.equal(partial.nextDueDate, '2027-01-28');
    assert.equal(partial.nextStatus, 'Activo');

    const extraCapital = computeLoanPaymentBreakdown({
      loan,
      amountMinor: 200_000,
      paymentType: 'Abono a capital',
    });
    assert.equal(extraCapital.interestPaidMinor, 0);
    assert.equal(extraCapital.principalPaidMinor, 200_000);
    assert.equal(extraCapital.nextRemainingBalanceMinor, 800_000);
    assert.equal(extraCapital.newInstallmentsPaid, 2); // Extra payment keeps scheduled installment count

    const payoff = computeLoanPaymentBreakdown({
      loan,
      amountMinor: 1_010_000,
      paymentType: 'Liquidación',
    });
    assert.equal(payoff.nextRemainingBalanceMinor, 0);
    assert.equal(payoff.nextStatus, 'Pagado');
  });

  it('computes KPIs, overdue detection, and portfolio donut including real cards without duplication', () => {
    const loans: LoanRecord[] = [
      makeLoan({
        id: 'l1',
        category: 'Préstamo personal',
        kind: 'Préstamo',
        remainingBalanceMinor: 3_200_000,
        installmentAmountMinor: 500_000,
        nextDueDate: '2026-12-28',
      }),
      makeLoan({
        id: 'l2',
        name: 'Financiamiento Auto',
        category: 'Financiamiento',
        kind: 'Financiamiento',
        remainingBalanceMinor: 1_500_000,
        installmentAmountMinor: 400_000,
        nextDueDate: '2026-12-20', // Overdue vs 2026-12-26
      }),
      makeLoan({
        id: 'l3',
        name: 'Deuda Amigo',
        category: 'Deuda personal',
        kind: 'Deuda',
        remainingBalanceMinor: 1_000_000,
        installmentAmountMinor: 200_000,
        nextDueDate: '2027-01-15',
      }),
      makeLoan({
        id: 'l_usd',
        currency: 'USD',
        remainingBalanceMinor: 50_000,
      }),
    ];

    const cards: CreditCard[] = [
      {
        id: 'c1',
        ownerId: 'u1',
        name: 'Visa Oro',
        bank: 'BHD',
        brand: 'Visa',
        lastFour: '1234',
        creditLimit: 30000,
        openingBalance: 18500,
        creditLimitMinor: 3_000_000,
        openingBalanceMinor: 1_850_000,
        cutoffDay: 15,
        dueDay: 15,
        currency: 'DOP',
        annualInterestRate: 30,
        color: '#0F172A',
        status: 'Activa',
      },
    ];

    const incomes: IncomeRecord[] = [
      {
        id: 'inc_1',
        ownerId: 'u1',
        name: 'Salario',
        category: 'Salario',
        amountMinor: 10_000_000,
        currency: 'DOP',
        date: '2026-12-05',
        billingPeriod: '2026-12',
        frequency: 'Mensual',
        description: '',
        status: 'Recibido',
        reconciled: true,
        idempotencyKey: 'inc_1',
        amountUnit: 'minor',
      },
    ];

    assert.equal(resolveEffectiveLoanStatus(loans[1], '2026-12-26'), 'Vencido');

    const kpis = computeLoansKpis({
      loans,
      loanPayments: [],
      cards,
      transactions: [],
      ledgerPayments: [],
      incomes,
      currency: 'DOP',
      currentPeriod: '2026-12',
      todayIso: '2026-12-26',
    });

    assert.equal(kpis.totalLoanDebtMinor, 5_700_000); // Only DOP loans
    assert.equal(kpis.totalPortfolioDebtMinor, 7_550_000); // Loans + Card debt
    assert.equal(kpis.activeTrackedCount, 3);
    assert.equal(kpis.onTimeCount, 2);
    assert.equal(kpis.onTimePercent, 67);
    assert.equal(kpis.monthlyInstallmentCommitmentMinor, 1_100_000);
    assert.equal(kpis.debtToIncomePercent, 11);

    const donut = buildDebtPortfolioDonutSlices({
      loans,
      cards,
      transactions: [],
      ledgerPayments: [],
      currency: 'DOP',
    });
    assert.equal(donut.totalMinor, 7_550_000);
    assert.equal(donut.slices.find((s) => s.bucket === 'Tarjetas')?.amountMinor, 1_850_000);
    assert.equal(donut.slices.find((s) => s.bucket === 'Préstamos')?.amountMinor, 3_200_000);
    assert.equal(donut.slices.find((s) => s.bucket === 'Personales')?.amountMinor, 1_000_000);
    assert.equal(donut.slices.find((s) => s.bucket === 'Otros')?.amountMinor, 1_500_000);
  });

  it('reconstructs monthly Préstamos vs Deudas series accurately', () => {
    const loans: LoanRecord[] = [
      makeLoan({
        id: 'p1',
        kind: 'Préstamo',
        principalMinor: 5_000_000,
        remainingBalanceMinor: 4_000_000,
        startDate: '2026-10-01',
      }),
    ];
    const payments: LoanPaymentRecord[] = [
      {
        id: 'lp1',
        ownerId: 'u1',
        loanId: 'p1',
        date: '2026-12-05',
        billingPeriod: '2026-12',
        amountMinor: 1_000_000,
        principalPaidMinor: 1_000_000,
        interestPaidMinor: 0,
        currency: 'DOP',
        paymentType: 'Cuota',
        paymentMethod: 'Transferencia bancaria',
        reference: '',
        notes: '',
        idempotencyKey: 'lp1',
        amountUnit: 'minor',
      },
    ];

    const series = buildLoanVsDebtMonthlySeries({
      loans,
      loanPayments: payments,
      currency: 'DOP',
      endPeriod: '2026-12',
      monthCount: 4,
    });
    // Sep: before startDate -> 0; Oct & Nov: 5,000,000; Dec: 4,000,000
    assert.equal(series[0].prestamosMinor, 0);
    assert.equal(series[1].prestamosMinor, 5_000_000);
    assert.equal(series[2].prestamosMinor, 5_000_000);
    assert.equal(series[3].prestamosMinor, 4_000_000);
  });

  it('validates loan and payment inputs and blocks sensitive card strings', () => {
    const bad = validateLoanForm({
      name: 'Tarjeta 4111111111111111',
      lender: 'Banco',
      category: 'Préstamo personal',
      currency: 'DOP',
      principalAmount: '10000',
      remainingAmount: '10000',
      annualInterestRate: '12',
      termMonths: '12',
      installmentAmount: '900',
      installmentsPaid: '0',
      startDate: '2026-12-01',
      nextDueDate: '2027-01-01',
      frequency: 'Mensual',
      status: 'Activo',
      notes: '',
    });
    assert.equal(bad.valid, false);

    const loan = makeLoan({ remainingBalanceMinor: 500_000 });
    const payCheck = validateLoanPaymentForm(
      {
        loanId: loan.id,
        date: '2026-12-26',
        amount: '5000',
        paymentType: 'Cuota',
        paymentMethod: 'Transferencia bancaria',
        reference: 'REF-100',
        notes: '',
        syncToExpenses: true,
      },
      loan,
    );
    assert.equal(payCheck.valid, true);
    assert.equal(payCheck.amountMinor, 500_000);
  });

  it('filters loans and neutralizes CSV formula injection', () => {
    const loans: LoanRecord[] = [
      makeLoan({ id: 'a', name: '=CMD()', category: 'Préstamo personal', kind: 'Préstamo' }),
      makeLoan({ id: 'b', name: 'Deuda Laptop', category: 'Compra a cuotas', kind: 'Financiamiento' }),
    ];
    const filtered = filterAndSortLoans({
      loans,
      currency: 'DOP',
      scope: 'Financiamientos',
      search: 'laptop',
      todayIso: '2026-12-26',
    });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, 'b');

    const csv = buildLoansCsv(loans, '2026-12-26');
    assert.ok(csv.includes("'=CMD()"));
  });
});
