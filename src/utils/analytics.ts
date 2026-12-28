import {
  EXPENSE_CATEGORIES,
  type CreditCard,
  type Currency,
  type MonthlyBudget,
} from '../types/finance';
import type { IncomeRecord, ReserveRecord } from '../types/planning';
import type { StatementRecord } from '../types/statement';
import type { LedgerPayment, LedgerStatus, LedgerTransaction, TransactionType } from '../types/transaction';
import { calculateCardAvailabilityMinor, fromMinorUnits, toMinorUnits } from './calculations';
import { daysInMonth, formatPeriodLabel, getCurrentPeriod, getTodayIso, pad2, shiftPeriod } from './finance';
import { computeCardLedgerBalanceMinor } from './ledger';
import { computeInternalFundsLedgerMinor } from './planning';
import { calculateStatementCycleMinor } from './statements';

export type ReportPeriodMode = 'month' | 'year' | 'custom' | 'all';

export interface ReportFilterState {
  periodMode: ReportPeriodMode;
  month: string; // YYYY-MM
  year: string; // YYYY
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  currency: Currency;
  cardId: string; // 'ALL' or cardId
  bank: string; // 'ALL' or bank name
  category: string; // 'ALL' or ExpenseCategory
  movementType: 'ALL' | TransactionType | 'Pago';
  statusFilter: 'Contabilizado' | 'ALL' | LedgerStatus;
}

export function createDefaultReportFilters(currency: Currency = 'DOP'): ReportFilterState {
  const period = getCurrentPeriod();
  const [y] = period.split('-');
  const twoMonthsAgo = shiftPeriod(period, -2);
  return {
    periodMode: 'month',
    month: period,
    year: y,
    startDate: `${twoMonthsAgo}-01`,
    endDate: `${period}-${pad2(daysInMonth(Number(y), Number(period.split('-')[1])))}`,
    currency,
    cardId: 'ALL',
    bank: 'ALL',
    category: 'ALL',
    movementType: 'ALL',
    statusFilter: 'Contabilizado',
  };
}

export interface DateBoundsResult {
  startDate: string | null;
  endDate: string | null;
  label: string;
}

export function resolveFilterDateBounds(
  filters: Pick<ReportFilterState, 'periodMode' | 'month' | 'year' | 'startDate' | 'endDate'>,
): DateBoundsResult {
  if (filters.periodMode === 'all') {
    return { startDate: null, endDate: null, label: 'Histórico completo' };
  }

  if (filters.periodMode === 'year') {
    const cleanYear = /^\d{4}$/.test(filters.year) ? filters.year : getCurrentPeriod().slice(0, 4);
    return {
      startDate: `${cleanYear}-01-01`,
      endDate: `${cleanYear}-12-31`,
      label: `Año ${cleanYear}`,
    };
  }

  if (filters.periodMode === 'custom') {
    const a = filters.startDate || '';
    const b = filters.endDate || '';
    if (a && b) {
      const [startDate, endDate] = a <= b ? [a, b] : [b, a];
      return {
        startDate,
        endDate,
        label: `Del ${startDate} al ${endDate}`,
      };
    }
    if (a) return { startDate: a, endDate: null, label: `Desde ${a}` };
    if (b) return { startDate: null, endDate: b, label: `Hasta ${b}` };
    return { startDate: null, endDate: null, label: 'Período personalizado' };
  }

  // 'month'
  const cleanMonth = /^\d{4}-\d{2}$/.test(filters.month) ? filters.month : getCurrentPeriod();
  const [yStr, mStr] = cleanMonth.split('-');
  const lastDay = daysInMonth(Number(yStr), Number(mStr));
  return {
    startDate: `${cleanMonth}-01`,
    endDate: `${cleanMonth}-${pad2(lastDay)}`,
    label: formatPeriodLabel(cleanMonth),
  };
}

export function matchesDateBounds(
  isoDate: string,
  startDate: string | null,
  endDate: string | null,
): boolean {
  if (!isoDate) return false;
  if (startDate && isoDate < startDate) return false;
  if (endDate && isoDate > endDate) return false;
  return true;
}

export function dedupeTransactionsByKey(transactions: LedgerTransaction[]): LedgerTransaction[] {
  const seen = new Set<string>();
  const out: LedgerTransaction[] = [];
  for (const tx of transactions) {
    const key = tx.idempotencyKey || tx.id;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tx);
  }
  return out;
}

export function dedupePaymentsByKey(payments: LedgerPayment[]): LedgerPayment[] {
  const seen = new Set<string>();
  const out: LedgerPayment[] = [];
  for (const pay of payments) {
    const key = pay.idempotencyKey || pay.id;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(pay);
  }
  return out;
}

export function dedupeIncomesByKey(incomes: IncomeRecord[]): IncomeRecord[] {
  const seen = new Set<string>();
  const out: IncomeRecord[] = [];
  for (const inc of incomes) {
    const key = inc.idempotencyKey || inc.id;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(inc);
  }
  return out;
}

export function filterTransactionsByReport(
  transactions: LedgerTransaction[],
  cards: CreditCard[],
  filters: ReportFilterState,
): LedgerTransaction[] {
  if (filters.movementType === 'Pago') return [];
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const { startDate, endDate } = resolveFilterDateBounds(filters);

  return dedupeTransactionsByKey(transactions).filter((tx) => {
    if (tx.currency !== filters.currency) return false;
    if (filters.statusFilter !== 'ALL' && tx.status !== filters.statusFilter) return false;
    if (filters.cardId !== 'ALL' && tx.cardId !== filters.cardId) return false;
    if (filters.bank !== 'ALL') {
      const card = cardMap.get(tx.cardId);
      if (!card || card.bank.toLowerCase() !== filters.bank.toLowerCase()) return false;
    }
    if (filters.category !== 'ALL' && tx.category !== filters.category) return false;
    if (filters.movementType !== 'ALL' && tx.type !== filters.movementType) return false;
    if (!matchesDateBounds(tx.date, startDate, endDate)) return false;
    return true;
  });
}

export function filterPaymentsByReport(
  payments: LedgerPayment[],
  cards: CreditCard[],
  filters: ReportFilterState,
): LedgerPayment[] {
  if (filters.movementType !== 'ALL' && filters.movementType !== 'Pago') return [];
  // Payments don't belong to an expense category; exclude when user explicitly filters by an expense category
  if (filters.category !== 'ALL') return [];

  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const { startDate, endDate } = resolveFilterDateBounds(filters);

  return dedupePaymentsByKey(payments).filter((pay) => {
    if (pay.currency !== filters.currency) return false;
    if (filters.statusFilter !== 'ALL' && pay.status !== filters.statusFilter) return false;
    if (filters.cardId !== 'ALL' && pay.cardId !== filters.cardId) return false;
    if (filters.bank !== 'ALL') {
      const card = cardMap.get(pay.cardId);
      if (!card || card.bank.toLowerCase() !== filters.bank.toLowerCase()) return false;
    }
    if (!matchesDateBounds(pay.date, startDate, endDate)) return false;
    return true;
  });
}

export interface MonthlyConsumptionPoint {
  period: string;
  label: string;
  consumos: number;
  cargosBrutos: number;
  devoluciones: number;
  consumosMinor: number;
}

export interface MonthlyPaymentPoint {
  period: string;
  label: string;
  pagos: number;
  pagosMinor: number;
  conteoPagos: number;
}

export interface CategorySpendPoint {
  category: string;
  total: number;
  totalMinor: number;
  percentage: number;
  count: number;
}

export interface CardDebtPoint {
  cardId: string;
  name: string;
  bank: string;
  debt: number;
  debtMinor: number;
  limit: number;
  limitMinor: number;
  available: number;
  availableMinor: number;
  utilizationPercent: number;
  color: string;
  status: string;
}

export interface IncomeVsExpensePoint {
  period: string;
  label: string;
  ingresos: number;
  gastos: number;
  balanceNeto: number;
  ingresosMinor: number;
  gastosMinor: number;
}

export interface BalanceEvolutionPoint {
  period: string;
  label: string;
  deudaCierre: number;
  deudaCierreMinor: number;
  variacionMensual: number;
}

export interface StatementConsistencyDetail {
  statementId: string;
  cardId: string;
  cardName: string;
  period: string;
  bankBalanceAtCutoffMinor: number;
  computedBalanceAtCutoffMinor: number;
  differenceMinor: number;
  unexplainedDifferenceMinor: number;
  reconciliationStatus: string;
}

export interface DashboardConsistencyReport {
  currency: Currency;
  status: 'ok' | 'warning';
  dashboardTotalDebtMinor: number;
  ledgerSumDebtMinor: number;
  debtDeltaMinor: number;
  postedTransactionsCount: number;
  postedPaymentsCount: number;
  pendingMovementsCount: number;
  reversedMovementsCount: number;
  installmentPurchasesCount: number;
  installmentPrincipalMinor: number;
  periodMonthlyConsumptionsMinor: number;
  periodMonthlyChargesMinor: number;
  periodMonthlyCreditsMinor: number;
  periodMonthlyPaymentsMinor: number;
  statementsCount: number;
  reconciledStatementsCount: number;
  statementsWithDifferenceCount: number;
  totalStatementDifferenceMinor: number;
  statementDetails: StatementConsistencyDetail[];
  notes: string[];
}

export interface DashboardAnalyticsResult {
  currency: Currency;
  period: string;
  cardCount: number;
  totalLimitMinor: number;
  totalDebtMinor: number;
  totalAvailableMinor: number;
  utilizationPercent: number;
  monthlyConsumptionsMinor: number;
  monthlyChargesMinor: number;
  monthlyCreditsMinor: number;
  monthlyPaymentsMinor: number;
  monthlyReceivedIncomesMinor: number;
  monthlyPendingIncomesMinor: number;
  monthlyExpensesMinor: number;
  reservedMinor: number;
  reserveTargetsMinor: number;
  availableFundsMinor: number;
  monthlyConsumptionsSeries: MonthlyConsumptionPoint[];
  monthlyPaymentsSeries: MonthlyPaymentPoint[];
  categorySpendSeries: CategorySpendPoint[];
  debtByCardSeries: CardDebtPoint[];
  incomeVsExpenseSeries: IncomeVsExpensePoint[];
  balanceEvolutionSeries: BalanceEvolutionPoint[];
  creditUtilizationSeries: CardDebtPoint[];
  consistency: DashboardConsistencyReport;
}

function shortMonthLabel(period: string): string {
  const [y, m] = period.split('-');
  const full = formatPeriodLabel(period);
  const abbr = full.slice(0, 3);
  return `${abbr.charAt(0).toUpperCase()}${abbr.slice(1)} ${y.slice(-2)}`;
}

/**
 * Pure Phase 7 analytics engine.
 * - Strictly isolates currencies (DOP vs USD).
 * - Counts ONLY 'Contabilizado' entries in balances/charts.
 * - Never double-counts multi-installment purchases (counts principal once).
 * - Credits/refunds reduce net spending without altering payment totals.
 */
export function computeDashboardAnalyticsMinor(params: {
  cards: CreditCard[];
  transactions: LedgerTransaction[];
  payments: LedgerPayment[];
  incomes: IncomeRecord[];
  reserves: ReserveRecord[];
  budgets: MonthlyBudget[];
  statements: StatementRecord[];
  currency: Currency;
  period?: string;
  selectedCardId?: string;
  monthsWindow?: 6 | 12;
  refIso?: string;
}): DashboardAnalyticsResult {
  const period = params.period || getCurrentPeriod();
  const monthsWindow = params.monthsWindow ?? 6;
  const selectedCardId = params.selectedCardId || 'ALL';
  const refIso = params.refIso || getTodayIso();

  const matchingCards = params.cards.filter(
    (c) =>
      c.currency === params.currency &&
      (selectedCardId === 'ALL' || c.id === selectedCardId),
  );
  const matchingCardIds = new Set(matchingCards.map((c) => c.id));

  const dedupedTx = dedupeTransactionsByKey(params.transactions).filter(
    (tx) => tx.currency === params.currency && (selectedCardId === 'ALL' || tx.cardId === selectedCardId),
  );
  const dedupedPay = dedupePaymentsByKey(params.payments).filter(
    (p) => p.currency === params.currency && (selectedCardId === 'ALL' || p.cardId === selectedCardId),
  );
  const dedupedInc = dedupeIncomesByKey(params.incomes).filter((i) => i.currency === params.currency);

  const matchingReserves = params.reserves.filter(
    (r) =>
      r.currency === params.currency &&
      (selectedCardId === 'ALL' || r.cardId === selectedCardId),
  );

  // Card debt & utilization series
  let totalLimitMinor = 0;
  let totalDebtMinor = 0;
  const debtByCardSeries: CardDebtPoint[] = [];

  for (const card of matchingCards) {
    const ledger = computeCardLedgerBalanceMinor(card, dedupedTx, dedupedPay);
    const limitMinor =
      typeof card.creditLimitMinor === 'number'
        ? Math.round(card.creditLimitMinor)
        : toMinorUnits(card.creditLimit);
    const debtMinor = Math.max(0, ledger.postedBalanceMinor);
    const avail = calculateCardAvailabilityMinor(limitMinor, debtMinor);

    totalLimitMinor += limitMinor;
    totalDebtMinor += debtMinor;

    debtByCardSeries.push({
      cardId: card.id,
      name: `${card.name} (${card.lastFour})`,
      bank: card.bank,
      debt: fromMinorUnits(debtMinor),
      debtMinor,
      limit: fromMinorUnits(limitMinor),
      limitMinor,
      available: fromMinorUnits(avail.availableMinor),
      availableMinor: avail.availableMinor,
      utilizationPercent: avail.utilizationPercent,
      color: card.color,
      status: card.status,
    });
  }

  const portfolioAvail = calculateCardAvailabilityMinor(totalLimitMinor, totalDebtMinor);

  // Selected period consumptions, payments & category spend
  let monthlyChargesMinor = 0;
  let monthlyCreditsMinor = 0;
  const categoryMap = new Map<string, { minor: number; count: number }>();

  for (const tx of dedupedTx) {
    if (tx.status !== 'Contabilizado') continue;
    if (!tx.date.startsWith(period)) continue;
    const amt = Math.max(0, Math.round(tx.amountMinor));
    if (tx.direction === 'credit') {
      monthlyCreditsMinor += amt;
      const prev = categoryMap.get(tx.category) ?? { minor: 0, count: 0 };
      categoryMap.set(tx.category, { minor: prev.minor - amt, count: prev.count + 1 });
    } else {
      monthlyChargesMinor += amt;
      const prev = categoryMap.get(tx.category) ?? { minor: 0, count: 0 };
      categoryMap.set(tx.category, { minor: prev.minor + amt, count: prev.count + 1 });
    }
  }

  const monthlyConsumptionsMinor = Math.max(0, monthlyChargesMinor - monthlyCreditsMinor);

  let monthlyPaymentsMinor = 0;
  for (const pay of dedupedPay) {
    if (pay.status !== 'Contabilizado') continue;
    if (!pay.date.startsWith(period)) continue;
    monthlyPaymentsMinor += Math.max(0, Math.round(pay.amountMinor));
  }

  // Category series sorted descending (only positive net categories)
  const rawCats = [...categoryMap.entries()]
    .map(([category, val]) => ({
      category,
      totalMinor: Math.max(0, val.minor),
      count: val.count,
    }))
    .filter((c) => c.totalMinor > 0 || c.count > 0)
    .sort((a, b) => b.totalMinor - a.totalMinor);

  const catTotalSum = rawCats.reduce((s, c) => s + c.totalMinor, 0);
  const categorySpendSeries: CategorySpendPoint[] = rawCats.map((c) => ({
    category: c.category,
    total: fromMinorUnits(c.totalMinor),
    totalMinor: c.totalMinor,
    percentage: catTotalSum > 0 ? Number(((c.totalMinor / catTotalSum) * 100).toFixed(1)) : 0,
    count: c.count,
  }));

  // Monthly window ending at selected `period`
  const periods: string[] = [];
  for (let i = monthsWindow - 1; i >= 0; i--) {
    periods.push(shiftPeriod(period, -i));
  }

  const monthlyConsumptionsSeries: MonthlyConsumptionPoint[] = [];
  const monthlyPaymentsSeries: MonthlyPaymentPoint[] = [];
  const incomeVsExpenseSeries: IncomeVsExpensePoint[] = [];
  const balanceEvolutionSeries: BalanceEvolutionPoint[] = [];

  const baseOpeningMinor = matchingCards.reduce((sum, card) => {
    const ob =
      typeof card.openingBalanceMinor === 'number'
        ? Math.round(card.openingBalanceMinor)
        : toMinorUnits(card.openingBalance);
    return sum + ob;
  }, 0);

  const postedTxs = dedupedTx.filter((tx) => tx.status === 'Contabilizado');
  const postedPays = dedupedPay.filter((pay) => pay.status === 'Contabilizado');

  let prevClosingMinor: number | null = null;

  for (const p of periods) {
    let pCharges = 0;
    let pCredits = 0;
    for (const tx of postedTxs) {
      if (!tx.date.startsWith(p)) continue;
      const amt = Math.max(0, Math.round(tx.amountMinor));
      if (tx.direction === 'credit') pCredits += amt;
      else pCharges += amt;
    }
    const pNetConsumptions = Math.max(0, pCharges - pCredits);

    let pPays = 0;
    let pPayCount = 0;
    for (const pay of postedPays) {
      if (!pay.date.startsWith(p)) continue;
      pPays += Math.max(0, Math.round(pay.amountMinor));
      pPayCount += 1;
    }

    let pIncomes = 0;
    for (const inc of dedupedInc) {
      if (inc.status !== 'Recibido') continue;
      if (!inc.date.startsWith(p)) continue;
      pIncomes += Math.max(0, Math.round(inc.amountMinor));
    }

    const label = shortMonthLabel(p);

    monthlyConsumptionsSeries.push({
      period: p,
      label,
      consumos: fromMinorUnits(pNetConsumptions),
      cargosBrutos: fromMinorUnits(pCharges),
      devoluciones: fromMinorUnits(pCredits),
      consumosMinor: pNetConsumptions,
    });

    monthlyPaymentsSeries.push({
      period: p,
      label,
      pagos: fromMinorUnits(pPays),
      pagosMinor: pPays,
      conteoPagos: pPayCount,
    });

    incomeVsExpenseSeries.push({
      period: p,
      label,
      ingresos: fromMinorUnits(pIncomes),
      gastos: fromMinorUnits(pNetConsumptions),
      balanceNeto: fromMinorUnits(pIncomes - pNetConsumptions),
      ingresosMinor: pIncomes,
      gastosMinor: pNetConsumptions,
    });

    // Cumulative end-of-month debt: opening + all posted movements up to end of period `p`
    const [py, pm] = p.split('-');
    const pEndIso = `${p}-${pad2(daysInMonth(Number(py), Number(pm)))}`;
    let cumCharges = 0;
    let cumCredits = 0;
    for (const tx of postedTxs) {
      if (tx.date <= pEndIso && matchingCardIds.has(tx.cardId)) {
        const amt = Math.max(0, Math.round(tx.amountMinor));
        if (tx.direction === 'credit') cumCredits += amt;
        else cumCharges += amt;
      }
    }
    let cumPays = 0;
    for (const pay of postedPays) {
      if (pay.date <= pEndIso && matchingCardIds.has(pay.cardId)) {
        cumPays += Math.max(0, Math.round(pay.amountMinor));
      }
    }
    const closingMinor = Math.max(0, baseOpeningMinor + cumCharges - cumCredits - cumPays);
    const deltaMinor = prevClosingMinor === null ? 0 : closingMinor - prevClosingMinor;
    prevClosingMinor = closingMinor;

    balanceEvolutionSeries.push({
      period: p,
      label,
      deudaCierre: fromMinorUnits(closingMinor),
      deudaCierreMinor: closingMinor,
      variacionMensual: fromMinorUnits(deltaMinor),
    });
  }

  // Planning / Funds Ledger
  const fundsLedger = computeInternalFundsLedgerMinor(
    params.currency,
    period,
    params.incomes,
    params.transactions,
    params.payments,
    matchingReserves,
    params.budgets,
  );

  // Consistency check & bank statement validation
  const consistency = validateDashboardConsistency({
    cards: matchingCards,
    transactions: dedupedTx,
    payments: dedupedPay,
    statements: params.statements.filter(
      (s) => s.currency === params.currency && (selectedCardId === 'ALL' || s.cardId === selectedCardId),
    ),
    currency: params.currency,
    period,
    dashboardTotalDebtMinor: totalDebtMinor,
    periodMonthlyConsumptionsMinor: monthlyConsumptionsMinor,
    periodMonthlyChargesMinor: monthlyChargesMinor,
    periodMonthlyCreditsMinor: monthlyCreditsMinor,
    periodMonthlyPaymentsMinor: monthlyPaymentsMinor,
  });

  // Sort utilization series highest first for immediate risk visibility
  const creditUtilizationSeries = [...debtByCardSeries].sort(
    (a, b) => b.utilizationPercent - a.utilizationPercent,
  );

  void refIso;
  void EXPENSE_CATEGORIES;

  return {
    currency: params.currency,
    period,
    cardCount: matchingCards.length,
    totalLimitMinor,
    totalDebtMinor,
    totalAvailableMinor: portfolioAvail.availableMinor,
    utilizationPercent: portfolioAvail.utilizationPercent,
    monthlyConsumptionsMinor,
    monthlyChargesMinor,
    monthlyCreditsMinor,
    monthlyPaymentsMinor,
    monthlyReceivedIncomesMinor: fundsLedger.monthlyReceivedIncomesMinor,
    monthlyPendingIncomesMinor: fundsLedger.monthlyPendingIncomesMinor,
    monthlyExpensesMinor: fundsLedger.monthlyExpensesMinor,
    reservedMinor: fundsLedger.reservedMinor,
    reserveTargetsMinor: fundsLedger.reserveTargetsMinor,
    availableFundsMinor: fundsLedger.availableMinor,
    monthlyConsumptionsSeries,
    monthlyPaymentsSeries,
    categorySpendSeries,
    debtByCardSeries: [...debtByCardSeries].sort((a, b) => b.debtMinor - a.debtMinor),
    incomeVsExpenseSeries,
    balanceEvolutionSeries,
    creditUtilizationSeries,
    consistency,
  };
}

/**
 * Independent reconciliation audit verifying:
 * 1) Dashboard debt === sum of card posted movement equations
 * 2) Installment purchases counted once (never duplicated)
 * 3) Bank statement cutoff balances compared against cycle ledger
 */
export function validateDashboardConsistency(params: {
  cards: CreditCard[];
  transactions: LedgerTransaction[];
  payments: LedgerPayment[];
  statements: StatementRecord[];
  currency: Currency;
  period: string;
  dashboardTotalDebtMinor: number;
  periodMonthlyConsumptionsMinor: number;
  periodMonthlyChargesMinor: number;
  periodMonthlyCreditsMinor: number;
  periodMonthlyPaymentsMinor: number;
}): DashboardConsistencyReport {
  const dedupedTx = dedupeTransactionsByKey(params.transactions).filter(
    (tx) => tx.currency === params.currency,
  );
  const dedupedPay = dedupePaymentsByKey(params.payments).filter(
    (p) => p.currency === params.currency,
  );

  let ledgerSumDebtMinor = 0;
  for (const card of params.cards) {
    if (card.currency !== params.currency) continue;
    const ob =
      typeof card.openingBalanceMinor === 'number'
        ? Math.round(card.openingBalanceMinor)
        : toMinorUnits(card.openingBalance);
    let charges = 0;
    let credits = 0;
    for (const tx of dedupedTx) {
      if (tx.cardId !== card.id || tx.status !== 'Contabilizado') continue;
      if (tx.direction === 'credit') credits += Math.max(0, Math.round(tx.amountMinor));
      else charges += Math.max(0, Math.round(tx.amountMinor));
    }
    let pays = 0;
    for (const pay of dedupedPay) {
      if (pay.cardId !== card.id || pay.status !== 'Contabilizado') continue;
      pays += Math.max(0, Math.round(pay.amountMinor));
    }
    ledgerSumDebtMinor += Math.max(0, ob + charges - credits - pays);
  }

  let postedTransactionsCount = 0;
  let pendingMovementsCount = 0;
  let reversedMovementsCount = 0;
  let installmentPurchasesCount = 0;
  let installmentPrincipalMinor = 0;

  for (const tx of dedupedTx) {
    if (tx.status === 'Contabilizado') {
      postedTransactionsCount += 1;
      if (tx.installmentCount > 1 && tx.direction === 'charge') {
        installmentPurchasesCount += 1;
        installmentPrincipalMinor += Math.max(0, Math.round(tx.amountMinor));
      }
    } else if (tx.status === 'Pendiente') {
      pendingMovementsCount += 1;
    } else {
      reversedMovementsCount += 1;
    }
  }

  let postedPaymentsCount = 0;
  for (const pay of dedupedPay) {
    if (pay.status === 'Contabilizado') postedPaymentsCount += 1;
    else if (pay.status === 'Pendiente') pendingMovementsCount += 1;
    else reversedMovementsCount += 1;
  }

  const cardMap = new Map(params.cards.map((c) => [c.id, c]));
  const statementDetails: StatementConsistencyDetail[] = [];
  let reconciledStatementsCount = 0;
  let statementsWithDifferenceCount = 0;
  let totalStatementDifferenceMinor = 0;

  for (const stmt of params.statements) {
    if (stmt.currency !== params.currency) continue;
    const card = cardMap.get(stmt.cardId);
    if (!card) continue;
    const cycle = calculateStatementCycleMinor(
      card,
      stmt.period,
      dedupedTx,
      dedupedPay,
      params.statements,
    );
    const diff = cycle.differenceMinor ?? 0;
    const unexplained = cycle.unexplainedDifferenceMinor ?? diff;
    if (stmt.reconciliationStatus === 'reconciled') {
      reconciledStatementsCount += 1;
    }
    if (diff !== 0) {
      statementsWithDifferenceCount += 1;
      totalStatementDifferenceMinor += diff;
    }
    statementDetails.push({
      statementId: stmt.id,
      cardId: card.id,
      cardName: `${card.name} (${card.lastFour})`,
      period: stmt.period,
      bankBalanceAtCutoffMinor: stmt.bankBalanceAtCutoffMinor,
      computedBalanceAtCutoffMinor: cycle.computedBalanceAtCutoffMinor,
      differenceMinor: diff,
      unexplainedDifferenceMinor: unexplained,
      reconciliationStatus: stmt.reconciliationStatus,
    });
  }

  const debtDeltaMinor = params.dashboardTotalDebtMinor - ledgerSumDebtMinor;
  const notes: string[] = [];

  if (debtDeltaMinor === 0) {
    notes.push(
      `Cuadre exacto entre deuda del Dashboard y la suma de movimientos contabilizados en ${params.currency}.`,
    );
  } else {
    notes.push(
      `Se detectó una diferencia de ${debtDeltaMinor} centavos entre el resumen y el libro mayor.`,
    );
  }

  if (installmentPurchasesCount > 0) {
    notes.push(
      `${installmentPurchasesCount} compra(s) en cuotas contabilizadas una sola vez por su capital principal (sin duplicación).`,
    );
  }

  if (pendingMovementsCount > 0 || reversedMovementsCount > 0) {
    notes.push(
      `Excluidos de la deuda: ${pendingMovementsCount} pendiente(s) y ${reversedMovementsCount} revertido(s).`,
    );
  }

  if (statementDetails.length === 0) {
    notes.push(`Aún no hay estados de cuenta registrados en ${params.currency} para comparar.`);
  } else if (statementsWithDifferenceCount === 0) {
    notes.push(
      `${statementDetails.length} estado(s) de cuenta coinciden al centavo con los ciclos calculados.`,
    );
  } else {
    notes.push(
      `${statementsWithDifferenceCount} estado(s) de cuenta presentan diferencia pendiente de conciliación contra el banco.`,
    );
  }

  const status: 'ok' | 'warning' =
    debtDeltaMinor === 0 && statementsWithDifferenceCount === 0 ? 'ok' : 'warning';

  return {
    currency: params.currency,
    status,
    dashboardTotalDebtMinor: params.dashboardTotalDebtMinor,
    ledgerSumDebtMinor,
    debtDeltaMinor,
    postedTransactionsCount,
    postedPaymentsCount,
    pendingMovementsCount,
    reversedMovementsCount,
    installmentPurchasesCount,
    installmentPrincipalMinor,
    periodMonthlyConsumptionsMinor: params.periodMonthlyConsumptionsMinor,
    periodMonthlyChargesMinor: params.periodMonthlyChargesMinor,
    periodMonthlyCreditsMinor: params.periodMonthlyCreditsMinor,
    periodMonthlyPaymentsMinor: params.periodMonthlyPaymentsMinor,
    statementsCount: statementDetails.length,
    reconciledStatementsCount,
    statementsWithDifferenceCount,
    totalStatementDifferenceMinor,
    statementDetails: statementDetails.sort((a, b) => b.period.localeCompare(a.period)),
    notes,
  };
}
