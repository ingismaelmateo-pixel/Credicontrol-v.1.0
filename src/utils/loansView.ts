import type { CreditCard, Currency } from '../types/finance';
import type { IncomeRecord } from '../types/planning';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import {
  LOAN_CATEGORIES,
  LOAN_FREQUENCIES,
  resolveLoanKindFromCategory,
  type AmortizationScheduleRow,
  type LoanCategory,
  type LoanFrequency,
  type LoanPaymentRecord,
  type LoanPaymentType,
  type LoanRecord,
  type LoanStatus,
} from '../types/loan';
import type { GeneralPaymentMethod } from '../types/workspace';
import { fromMinorUnits, toMinorUnits } from './calculations';
import { formatConsumoCompactMoney } from './consumosView';
import { daysBetweenIso, getTodayIso, shiftPeriod } from './finance';
import { computeCardLedgerBalanceMinor } from './ledger';
import { detectSensitiveFinancialData } from './security';

export interface LoanFormInput {
  name: string;
  lender: string;
  category: LoanCategory;
  currency: Currency;
  principalAmount: string;
  remainingAmount: string;
  annualInterestRate: string;
  termMonths: string;
  installmentAmount: string;
  installmentsPaid: string;
  startDate: string;
  nextDueDate: string;
  frequency: LoanFrequency;
  status: LoanStatus;
  notes: string;
}

export interface LoanPaymentFormInput {
  loanId: string;
  date: string;
  amount: string;
  paymentType: LoanPaymentType;
  paymentMethod: GeneralPaymentMethod;
  reference: string;
  notes: string;
  syncToExpenses: boolean;
}

export interface LoansKpiSummary {
  currency: Currency;
  totalLoanDebtMinor: number; // Sum of remainingBalanceMinor across non-paid loans/debts/financings
  totalPortfolioDebtMinor: number; // Loans + active credit card debt (for context)
  debtMomDeltaPercent: number | null;
  onTimeCount: number;
  activeTrackedCount: number;
  onTimePercent: number;
  nextDueLoan: {
    id: string;
    name: string;
    dueDate: string;
    formattedDate: string;
    daysUntilDue: number;
    installmentMinor: number;
  } | null;
  monthlyInstallmentCommitmentMinor: number;
  monthlyIncomeMinor: number;
  debtToIncomePercent: number | null;
}

export interface LoanVsDebtMonthlyBarPoint {
  period: string;
  monthLabel: string;
  prestamosMinor: number;
  deudasMinor: number;
  prestamosMajor: number;
  deudasMajor: number;
  prestamosLabel: string;
  deudasLabel: string;
}

export type DebtDonutBucket = 'Préstamos' | 'Tarjetas' | 'Personales' | 'Otros';

export interface DebtDonutSlice {
  bucket: DebtDonutBucket;
  label: string;
  amountMinor: number;
  amountMajor: number;
  percent: number;
  color: string;
}

export const DEBT_DONUT_COLORS: Record<DebtDonutBucket, string> = {
  Préstamos: '#0D63F3',
  Tarjetas: '#16A34A',
  Personales: '#F59E0B',
  Otros: '#8B3EE5',
};

const SHORT_MONTHS_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

function periodsPerYear(frequency: LoanFrequency): number {
  switch (frequency) {
    case 'Semanal':
      return 52;
    case 'Quincenal':
      return 24;
    case 'Mensual':
    case 'Único':
    default:
      return 12;
  }
}

/**
 * Calculates the fixed periodic installment in minor units (French amortization formula).
 * Supports 0% interest (equal principal division), weekly/biweekly/monthly, and single-payment debts.
 */
export function calculatePeriodicInstallmentMinor(params: {
  principalMinor: number;
  annualInterestRate: number;
  termCount: number;
  frequency: LoanFrequency;
}): number {
  const principal = Math.max(0, Math.round(params.principalMinor));
  if (principal <= 0) return 0;

  if (params.frequency === 'Único') {
    const monthlyRate = Math.max(0, params.annualInterestRate) / 100 / 12;
    return Math.round(principal * (1 + monthlyRate));
  }

  const n = Math.max(1, Math.min(360, Math.round(params.termCount)));
  const annualRate = Math.max(0, Number.isFinite(params.annualInterestRate) ? params.annualInterestRate : 0);
  if (annualRate === 0) {
    return Math.ceil(principal / n);
  }

  const r = annualRate / 100 / periodsPerYear(params.frequency);
  const factor = Math.pow(1 + r, n);
  const payment = (principal * (r * factor)) / (factor - 1);
  return Math.max(1, Math.round(payment));
}

/**
 * Advances an ISO YYYY-MM-DD due date by 1 period according to loan frequency.
 */
export function advanceDueDateIso(currentIso: string, frequency: LoanFrequency): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(currentIso)) return currentIso;
  const [y, m, d] = currentIso.split('-').map(Number);

  if (frequency === 'Semanal') {
    const dt = new Date(Date.UTC(y, m - 1, d + 7));
    return dt.toISOString().slice(0, 10);
  }
  if (frequency === 'Quincenal') {
    const dt = new Date(Date.UTC(y, m - 1, d + 15));
    return dt.toISOString().slice(0, 10);
  }
  if (frequency === 'Único') {
    return currentIso;
  }

  // Monthly: preserve day clamped to target month length
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  const maxDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDay);
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Generates the full amortization schedule for a loan or debt, marking paid & overdue installments.
 */
export function buildAmortizationSchedule(
  loan: LoanRecord,
  todayIso = getTodayIso(),
): AmortizationScheduleRow[] {
  const principal = Math.max(0, Math.round(loan.principalMinor));
  const term = loan.frequency === 'Único' ? 1 : Math.max(1, Math.min(360, Math.round(loan.termMonths)));
  const ratePerPeriod = Math.max(0, loan.annualInterestRate) / 100 / periodsPerYear(loan.frequency);
  const scheduledInstallment =
    loan.installmentAmountMinor > 0
      ? loan.installmentAmountMinor
      : calculatePeriodicInstallmentMinor({
          principalMinor: principal,
          annualInterestRate: loan.annualInterestRate,
          termCount: term,
          frequency: loan.frequency,
        });

  const rows: AmortizationScheduleRow[] = [];
  let balance = principal;
  let dueDate = loan.startDate && /^\d{4}-\d{2}-\d{2}$/.test(loan.startDate)
    ? advanceDueDateIso(loan.startDate, loan.frequency)
    : loan.nextDueDate;

  if (loan.installmentsPaid === 0 && /^\d{4}-\d{2}-\d{2}$/.test(loan.nextDueDate)) {
    dueDate = loan.nextDueDate;
  }

  for (let i = 1; i <= term; i++) {
    if (balance <= 0 && i > loan.installmentsPaid) break;
    const interest = Math.round(balance * ratePerPeriod);
    let payment = scheduledInstallment;
    let principalPortion = payment - interest;

    if (principalPortion <= 0) {
      principalPortion = Math.min(balance, Math.ceil(balance / Math.max(1, term - i + 1)));
      payment = principalPortion + interest;
    }

    if (i === term || principalPortion >= balance) {
      principalPortion = balance;
      payment = principalPortion + interest;
    }

    const endingBalance = Math.max(0, balance - principalPortion);
    const isPaid = i <= loan.installmentsPaid || loan.remainingBalanceMinor === 0;
    const isCurrent = !isPaid && i === loan.installmentsPaid + 1;
    const rowDueDate = isCurrent && /^\d{4}-\d{2}-\d{2}$/.test(loan.nextDueDate)
      ? loan.nextDueDate
      : dueDate;
    const isOverdue = !isPaid && rowDueDate < todayIso;

    rows.push({
      installmentNumber: i,
      dueDate: rowDueDate,
      paymentMinor: payment,
      principalMinor: principalPortion,
      interestMinor: interest,
      endingBalanceMinor: endingBalance,
      isPaid,
      isCurrent,
      isOverdue,
    });

    balance = endingBalance;
    dueDate = advanceDueDateIso(rowDueDate, loan.frequency);
  }

  return rows;
}

/**
 * Splits a loan payment into interest & principal portions based on current balance and TEA.
 */
export function computeLoanPaymentBreakdown(params: {
  loan: LoanRecord;
  amountMinor: number;
  paymentType: LoanPaymentType;
}): {
  effectiveAmountMinor: number;
  interestPaidMinor: number;
  principalPaidMinor: number;
  nextRemainingBalanceMinor: number;
  newInstallmentsPaid: number;
  nextStatus: LoanStatus;
  nextDueDate: string;
} {
  const { loan, amountMinor, paymentType } = params;
  const currentBalance = Math.max(0, Math.round(loan.remainingBalanceMinor));
  const rawPay = Math.max(0, Math.round(amountMinor));

  if (currentBalance <= 0) {
    return {
      effectiveAmountMinor: rawPay,
      interestPaidMinor: 0,
      principalPaidMinor: 0,
      nextRemainingBalanceMinor: 0,
      newInstallmentsPaid: loan.installmentsPaid,
      nextStatus: 'Pagado',
      nextDueDate: loan.nextDueDate,
    };
  }

  const ratePerPeriod =
    paymentType === 'Abono a capital'
      ? 0
      : Math.max(0, loan.annualInterestRate) / 100 / periodsPerYear(loan.frequency);

  const accruedInterestMinor = Math.round(currentBalance * ratePerPeriod);
  const interestPaidMinor = Math.min(rawPay, accruedInterestMinor);
  const principalTowardDebt = Math.max(0, rawPay - interestPaidMinor);
  const principalPaidMinor = Math.min(currentBalance, principalTowardDebt);
  const nextRemainingBalanceMinor = Math.max(0, currentBalance - principalPaidMinor);

  const isPaidOff = nextRemainingBalanceMinor === 0;
  const newInstallmentsPaid =
    paymentType === 'Abono a capital' && !isPaidOff
      ? loan.installmentsPaid
      : Math.min(Math.max(1, loan.termMonths), loan.installmentsPaid + 1);

  const nextDueDate =
    isPaidOff || paymentType === 'Abono a capital'
      ? loan.nextDueDate
      : advanceDueDateIso(loan.nextDueDate, loan.frequency);

  const nextStatus: LoanStatus = isPaidOff ? 'Pagado' : 'Activo';

  return {
    effectiveAmountMinor: rawPay,
    interestPaidMinor,
    principalPaidMinor,
    nextRemainingBalanceMinor,
    newInstallmentsPaid,
    nextStatus,
    nextDueDate,
  };
}

/**
 * Resolves effective display status of a loan considering overdue nextDueDate & remaining balance.
 */
export function resolveEffectiveLoanStatus(
  loan: Pick<LoanRecord, 'status' | 'remainingBalanceMinor' | 'nextDueDate'>,
  todayIso = getTodayIso(),
): LoanStatus {
  if (loan.remainingBalanceMinor <= 0 || loan.status === 'Pagado') {
    return 'Pagado';
  }
  if (loan.nextDueDate && /^\d{4}-\d{2}-\d{2}$/.test(loan.nextDueDate) && loan.nextDueDate < todayIso) {
    return 'Vencido';
  }
  if (loan.status === 'Pendiente') {
    return 'Pendiente';
  }
  return 'Activo';
}

export function formatLoanSlashDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function formatCompactBarValue(minor: number): string {
  const major = Math.round(minor / 100);
  if (major <= 0) return '';
  if (major >= 1_000_000) {
    const m = major / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (major >= 1000) {
    const k = Math.round(major / 1000);
    return `${k}K`;
  }
  return String(major);
}

/**
 * Maps a loan category to one of the 4 donut categories matching the design mockup:
 * Préstamos | Tarjetas | Personales | Otros
 */
export function mapLoanToDonutBucket(loan: LoanRecord): DebtDonutBucket {
  if (loan.category === 'Préstamo bancario' || loan.category === 'Préstamo personal') {
    return 'Préstamos';
  }
  if (loan.category === 'Deuda personal') {
    return 'Personales';
  }
  return 'Otros';
}

/**
 * Computes the 4 top KPIs for Préstamos y Deudas, strictly isolated by currency.
 * Integrates active credit card debt into total portfolio context if needed without double-counting.
 */
export function computeLoansKpis(params: {
  loans: LoanRecord[];
  loanPayments: LoanPaymentRecord[];
  cards: CreditCard[];
  transactions: LedgerTransaction[];
  ledgerPayments: LedgerPayment[];
  incomes: IncomeRecord[];
  currency: Currency;
  currentPeriod: string;
  todayIso?: string;
}): LoansKpiSummary {
  const {
    loans,
    loanPayments,
    cards,
    transactions,
    ledgerPayments,
    incomes,
    currency,
    currentPeriod,
    todayIso = getTodayIso(),
  } = params;

  const currencyLoans = loans.filter((l) => l.currency === currency);

  let totalLoanDebtMinor = 0;
  let monthlyInstallmentCommitmentMinor = 0;
  let onTimeCount = 0;
  let activeTrackedCount = 0;

  const upcomingCandidates: Array<{
    id: string;
    name: string;
    dueDate: string;
    daysUntilDue: number;
    installmentMinor: number;
  }> = [];

  for (const loan of currencyLoans) {
    const effStatus = resolveEffectiveLoanStatus(loan, todayIso);
    if (effStatus !== 'Pagado') {
      totalLoanDebtMinor += Math.max(0, Math.round(loan.remainingBalanceMinor));
      monthlyInstallmentCommitmentMinor += Math.max(0, Math.round(loan.installmentAmountMinor));
      activeTrackedCount += 1;
      if (effStatus === 'Activo') {
        onTimeCount += 1;
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(loan.nextDueDate)) {
        upcomingCandidates.push({
          id: loan.id,
          name: loan.name,
          dueDate: loan.nextDueDate,
          daysUntilDue: daysBetweenIso(todayIso, loan.nextDueDate),
          installmentMinor: loan.installmentAmountMinor,
        });
      }
    }
  }

  // Also include active credit card debt in total portfolio debt without touching totalLoanDebtMinor
  let cardsDebtMinor = 0;
  for (const card of cards) {
    if (card.currency !== currency || card.status === 'Cancelada') continue;
    const bal = computeCardLedgerBalanceMinor(card, transactions, ledgerPayments).postedBalanceMinor;
    cardsDebtMinor += Math.max(0, bal);
  }

  const totalPortfolioDebtMinor = totalLoanDebtMinor + cardsDebtMinor;

  // Approximate previous month loan debt delta using payments recorded in currentPeriod
  const paidThisMonthPrincipalMinor = loanPayments
    .filter((p) => p.currency === currency && p.date.startsWith(currentPeriod))
    .reduce((sum, p) => sum + Math.max(0, p.principalPaidMinor || p.amountMinor), 0);

  const prevMonthEstimatedDebtMinor = totalLoanDebtMinor + paidThisMonthPrincipalMinor;
  const debtMomDeltaPercent =
    prevMonthEstimatedDebtMinor > 0 && paidThisMonthPrincipalMinor > 0
      ? Math.round(
          ((totalLoanDebtMinor - prevMonthEstimatedDebtMinor) / prevMonthEstimatedDebtMinor) * 100,
        )
      : null;

  const onTimePercent =
    activeTrackedCount > 0 ? Math.round((onTimeCount / activeTrackedCount) * 100) : 100;

  upcomingCandidates.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const earliest = upcomingCandidates[0] ?? null;

  const monthlyIncomeMinor = incomes
    .filter(
      (inc) =>
        inc.currency === currency &&
        inc.status === 'Recibido' &&
        inc.date.startsWith(currentPeriod),
    )
    .reduce((sum, inc) => sum + Math.max(0, inc.amountMinor), 0);

  const debtToIncomePercent =
    monthlyIncomeMinor > 0
      ? Math.round((monthlyInstallmentCommitmentMinor / monthlyIncomeMinor) * 1000) / 10
      : null;

  return {
    currency,
    totalLoanDebtMinor,
    totalPortfolioDebtMinor,
    debtMomDeltaPercent,
    onTimeCount,
    activeTrackedCount,
    onTimePercent,
    nextDueLoan: earliest
      ? {
          id: earliest.id,
          name: earliest.name,
          dueDate: earliest.dueDate,
          formattedDate: formatLoanSlashDate(earliest.dueDate),
          daysUntilDue: earliest.daysUntilDue,
          installmentMinor: earliest.installmentMinor,
        }
      : null,
    monthlyInstallmentCommitmentMinor,
    monthlyIncomeMinor,
    debtToIncomePercent,
  };
}

/**
 * Builds the 6-month grouped BarChart series ("Resumen Financiero": Préstamos vs Deudas).
 * Reconstructs historical balance trajectory per month from remaining balance + subsequent principal payments
 * so paying down loans cleanly reflects decreasing bars month over month.
 */
export function buildLoanVsDebtMonthlySeries(params: {
  loans: LoanRecord[];
  loanPayments: LoanPaymentRecord[];
  currency: Currency;
  endPeriod: string;
  monthCount?: number;
}): LoanVsDebtMonthlyBarPoint[] {
  const { loans, loanPayments, currency, endPeriod, monthCount = 6 } = params;
  const safeCount = Math.max(3, Math.min(12, Math.floor(monthCount)));
  const currencyLoans = loans.filter((l) => l.currency === currency);
  const currencyPayments = loanPayments.filter((p) => p.currency === currency);

  const periods = Array.from({ length: safeCount }, (_, i) =>
    shiftPeriod(endPeriod, -(safeCount - 1 - i)),
  );

  return periods.map((period) => {
    const [, mStr] = period.split('-');
    const monthLabel = SHORT_MONTHS_ES[Number(mStr) - 1] ?? period;

    let prestamosMinor = 0;
    let deudasMinor = 0;

    for (const loan of currencyLoans) {
      const startPeriod = loan.startDate?.slice(0, 7) || '0000-00';
      if (startPeriod > period) continue;

      // Principal paid STRICTLY AFTER `period` was still owed at end of `period`
      const principalPaidAfterPeriod = currencyPayments
        .filter((p) => p.loanId === loan.id && p.date.slice(0, 7) > period)
        .reduce((sum, p) => sum + Math.max(0, p.principalPaidMinor || p.amountMinor), 0);

      const estimatedBalanceAtPeriodEnd = Math.min(
        loan.principalMinor,
        Math.max(0, loan.remainingBalanceMinor + principalPaidAfterPeriod),
      );

      const kind = loan.kind || resolveLoanKindFromCategory(loan.category);
      if (kind === 'Préstamo') {
        prestamosMinor += estimatedBalanceAtPeriodEnd;
      } else {
        deudasMinor += estimatedBalanceAtPeriodEnd;
      }
    }

    return {
      period,
      monthLabel,
      prestamosMinor,
      deudasMinor,
      prestamosMajor: fromMinorUnits(prestamosMinor),
      deudasMajor: fromMinorUnits(deudasMinor),
      prestamosLabel: formatCompactBarValue(prestamosMinor),
      deudasLabel: formatCompactBarValue(deudasMinor),
    };
  });
}

/**
 * Builds the 4-slice Donut chart ("Por Tipo"):
 * Préstamos | Tarjetas (real live credit card debt) | Personales | Otros
 */
export function buildDebtPortfolioDonutSlices(params: {
  loans: LoanRecord[];
  cards: CreditCard[];
  transactions: LedgerTransaction[];
  ledgerPayments: LedgerPayment[];
  currency: Currency;
}): { slices: DebtDonutSlice[]; totalMinor: number } {
  const { loans, cards, transactions, ledgerPayments, currency } = params;

  const totals: Record<DebtDonutBucket, number> = {
    Préstamos: 0,
    Tarjetas: 0,
    Personales: 0,
    Otros: 0,
  };

  for (const loan of loans) {
    if (loan.currency !== currency) continue;
    const rem = Math.max(0, Math.round(loan.remainingBalanceMinor));
    if (rem <= 0 || loan.status === 'Pagado') continue;
    const bucket = mapLoanToDonutBucket(loan);
    totals[bucket] += rem;
  }

  for (const card of cards) {
    if (card.currency !== currency || card.status === 'Cancelada') continue;
    const bal = computeCardLedgerBalanceMinor(card, transactions, ledgerPayments).postedBalanceMinor;
    if (bal > 0) {
      totals.Tarjetas += bal;
    }
  }

  const totalMinor =
    totals.Préstamos + totals.Tarjetas + totals.Personales + totals.Otros;

  const orderedBuckets: DebtDonutBucket[] = ['Préstamos', 'Tarjetas', 'Personales', 'Otros'];
  const slices: DebtDonutSlice[] = orderedBuckets
    .map((bucket) => ({
      bucket,
      label: bucket,
      amountMinor: totals[bucket],
      amountMajor: fromMinorUnits(totals[bucket]),
      percent: totalMinor > 0 ? Math.round((totals[bucket] / totalMinor) * 100) : 0,
      color: DEBT_DONUT_COLORS[bucket],
    }))
    .filter((s) => s.amountMinor > 0);

  return { slices, totalMinor };
}

export type LoanFilterScope =
  | 'ALL'
  | 'Préstamos'
  | 'Deudas'
  | 'Financiamientos'
  | 'Vencidos'
  | 'Pagados';

export function filterAndSortLoans(params: {
  loans: LoanRecord[];
  currency: Currency;
  scope: LoanFilterScope;
  search: string;
  todayIso?: string;
}): LoanRecord[] {
  const { loans, currency, scope, search, todayIso = getTodayIso() } = params;
  const q = search.trim().toLowerCase();

  return loans
    .filter((loan) => {
      if (loan.currency !== currency) return false;
      const eff = resolveEffectiveLoanStatus(loan, todayIso);
      const kind = loan.kind || resolveLoanKindFromCategory(loan.category);

      if (scope === 'Préstamos' && kind !== 'Préstamo') return false;
      if (scope === 'Deudas' && kind !== 'Deuda') return false;
      if (scope === 'Financiamientos' && kind !== 'Financiamiento') return false;
      if (scope === 'Vencidos' && eff !== 'Vencido') return false;
      if (scope === 'Pagados' && eff !== 'Pagado') return false;

      if (q) {
        const hay = `${loan.name} ${loan.lender} ${loan.category} ${loan.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const aPaid = resolveEffectiveLoanStatus(a, todayIso) === 'Pagado' ? 1 : 0;
      const bPaid = resolveEffectiveLoanStatus(b, todayIso) === 'Pagado' ? 1 : 0;
      if (aPaid !== bPaid) return aPaid - bPaid;
      return a.nextDueDate.localeCompare(b.nextDueDate);
    });
}

export function validateLoanForm(input: LoanFormInput): {
  valid: boolean;
  error?: string;
  principalMinor?: number;
  remainingBalanceMinor?: number;
  installmentAmountMinor?: number;
  annualInterestRate?: number;
  termMonths?: number;
  installmentsPaid?: number;
} {
  const name = input.name.trim();
  const lender = input.lender.trim();
  if (name.length < 2 || name.length > 80) {
    return { valid: false, error: 'Ingresa una descripción válida (entre 2 y 80 caracteres).' };
  }
  if (lender.length < 2 || lender.length > 80) {
    return { valid: false, error: 'Indica el acreedor, banco o persona (mínimo 2 caracteres).' };
  }
  if (!LOAN_CATEGORIES.includes(input.category)) {
    return { valid: false, error: 'Selecciona un tipo de préstamo o deuda válido.' };
  }
  if (!LOAN_FREQUENCIES.includes(input.frequency)) {
    return { valid: false, error: 'Selecciona una frecuencia de pago válida.' };
  }

  for (const [label, val] of [
    ['descripción', name],
    ['acreedor', lender],
    ['notas', input.notes],
  ]) {
    const sens = detectSensitiveFinancialData(val);
    if (sens.hasSensitiveData) {
      return { valid: false, error: `${sens.reason || 'Datos sensibles no permitidos'} (${label}).` };
    }
  }

  const principal = Number(input.principalAmount);
  if (!Number.isFinite(principal) || principal <= 0 || principal > 100_000_000) {
    return { valid: false, error: 'El monto original debe ser mayor que cero.' };
  }
  const principalMinor = toMinorUnits(principal);

  const remaining = input.remainingAmount.trim() === ''
    ? principal
    : Number(input.remainingAmount);
  if (!Number.isFinite(remaining) || remaining < 0 || remaining > principal * 1.5) {
    return {
      valid: false,
      error: 'El saldo pendiente actual debe ser un número válido no negativo.',
    };
  }
  const remainingBalanceMinor = toMinorUnits(remaining);

  const annualInterestRate = Number(input.annualInterestRate || 0);
  if (!Number.isFinite(annualInterestRate) || annualInterestRate < 0 || annualInterestRate > 200) {
    return { valid: false, error: 'La tasa de interés anual debe estar entre 0% y 200%.' };
  }

  const termMonths = Math.max(1, Math.min(360, Math.round(Number(input.termMonths || 1))));
  if (!Number.isFinite(Number(input.termMonths || 1)) || Number(input.termMonths || 1) < 1) {
    return { valid: false, error: 'El plazo debe ser de al menos 1 cuota.' };
  }

  const installmentsPaid = Math.max(
    0,
    Math.min(termMonths, Math.round(Number(input.installmentsPaid || 0))),
  );

  const installment = Number(input.installmentAmount);
  if (!Number.isFinite(installment) || installment <= 0) {
    return { valid: false, error: 'La cuota periódica debe ser mayor que cero.' };
  }
  const installmentAmountMinor = toMinorUnits(installment);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) {
    return { valid: false, error: 'Selecciona una fecha de inicio válida.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.nextDueDate)) {
    return { valid: false, error: 'Selecciona una fecha de próximo vencimiento válida.' };
  }

  return {
    valid: true,
    principalMinor,
    remainingBalanceMinor,
    installmentAmountMinor,
    annualInterestRate,
    termMonths,
    installmentsPaid,
  };
}

export function validateLoanPaymentForm(
  input: LoanPaymentFormInput,
  loan: LoanRecord | undefined,
): {
  valid: boolean;
  error?: string;
  amountMinor?: number;
} {
  if (!loan) {
    return { valid: false, error: 'Selecciona un préstamo o deuda válido.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    return { valid: false, error: 'Selecciona una fecha de pago válida.' };
  }
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) {
    return { valid: false, error: 'El monto del pago debe ser mayor que cero.' };
  }
  const amountMinor = toMinorUnits(amount);

  if (loan.remainingBalanceMinor <= 0) {
    return { valid: false, error: 'Este préstamo o deuda ya se encuentra completamente pagado.' };
  }

  for (const [label, val] of [
    ['referencia', input.reference],
    ['notas', input.notes],
  ]) {
    const sens = detectSensitiveFinancialData(val);
    if (sens.hasSensitiveData) {
      return { valid: false, error: `${sens.reason || 'Datos sensibles'} (${label}).` };
    }
  }

  return { valid: true, amountMinor };
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildLoansCsv(loans: LoanRecord[], todayIso = getTodayIso()): string {
  const header = [
    'Tipo',
    'Categoría',
    'Descripción',
    'Acreedor',
    'Moneda',
    'Monto Original',
    'Saldo Actual',
    'Cuota',
    'Tasa Anual (%)',
    'Cuotas Pagadas',
    'Plazo',
    'Próximo Vencimiento',
    'Estado',
  ]
    .map(escapeCsvCell)
    .join(',');

  const lines = loans.map((l) =>
    [
      l.kind || resolveLoanKindFromCategory(l.category),
      l.category,
      l.name,
      l.lender,
      l.currency,
      fromMinorUnits(l.principalMinor).toFixed(2),
      fromMinorUnits(l.remainingBalanceMinor).toFixed(2),
      fromMinorUnits(l.installmentAmountMinor).toFixed(2),
      l.annualInterestRate.toFixed(2),
      l.installmentsPaid,
      l.termMonths,
      l.nextDueDate,
      resolveEffectiveLoanStatus(l, todayIso),
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return [header, ...lines].join('\n');
}

export function buildLoanPaymentsCsv(
  payments: LoanPaymentRecord[],
  loanMap: Map<string, LoanRecord>,
): string {
  const header = [
    'Fecha',
    'Préstamo / Deuda',
    'Tipo de pago',
    'Método',
    'Moneda',
    'Total Pagado',
    'Capital',
    'Interés',
    'Referencia',
    'Sincronizado en Gastos',
  ]
    .map(escapeCsvCell)
    .join(',');

  const lines = payments.map((p) => {
    const loan = loanMap.get(p.loanId);
    return [
      p.date,
      loan?.name || p.loanId,
      p.paymentType,
      p.paymentMethod,
      p.currency,
      fromMinorUnits(p.amountMinor).toFixed(2),
      fromMinorUnits(p.principalPaidMinor).toFixed(2),
      fromMinorUnits(p.interestPaidMinor).toFixed(2),
      p.reference || '',
      p.linkedExpenseId ? 'Sí' : 'No',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [header, ...lines].join('\n');
}

export function formatLoanCardAmount(minor: number, currency: Currency): string {
  return formatConsumoCompactMoney(minor, currency);
}
