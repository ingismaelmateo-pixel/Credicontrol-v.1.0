import type { CreditCard, Currency, MonthlyBudget } from '../types/finance';
import type { IncomeRecord, ReserveMovementRecord, ReserveRecord } from '../types/planning';
import type { StatementRecord } from '../types/statement';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import { computeDashboardAnalyticsMinor } from './analytics';
import { shiftPeriod } from './finance';

export type ReportPresetKey =
  | 'general'
  | 'categoria'
  | 'ingresos_gastos'
  | 'calendario'
  | 'endeudamiento';

export interface ReportCategorySlice {
  category: string;
  amountMinor: number;
  sharePercent: number;
  color: string;
}

export interface ReportEvolutionBarPoint {
  period: string;
  label: string;
  ingresosMinor: number;
  gastosMinor: number;
  ingresos: number;
  gastos: number;
  balanceMinor: number;
}

export interface ReportesDashboardSummary {
  currency: Currency;
  period: string;
  periodLabel: string;
  totalSpentMinor: number;
  spentDeltaPercent: number | null;
  spentCount: number;
  totalIncomeMinor: number;
  incomeDeltaPercent: number | null;
  incomeCount: number;
  balanceMinor: number;
  savingsMinor: number;
  savingsRatePercent: number;
  healthStatus: 'excellent' | 'positive' | 'warning';
  categorySlices: ReportCategorySlice[];
  evolutionSeries: ReportEvolutionBarPoint[];
  upcomingDuesCount: number;
}

export const REPORT_DONUT_COLORS = [
  '#0D63F3',
  '#10B954',
  '#F59E0B',
  '#8B3EE5',
  '#06B6D4',
  '#EC4899',
];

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

export function formatReportPeriodLabel(period: string): string {
  if (!/^\d{4}-\d{2}$/.test(period)) return period;
  const [y, m] = period.split('-').map(Number);
  const name = SHORT_MONTHS_ES[m - 1] ?? '';
  return `${name}. ${y}`;
}

export function formatShortMonthOnly(period: string): string {
  if (!/^\d{4}-\d{2}$/.test(period)) return period;
  const [, m] = period.split('-').map(Number);
  return SHORT_MONTHS_ES[m - 1] ?? period;
}

export function formatShortBarValue(amountMajor: number): string {
  if (!Number.isFinite(amountMajor) || amountMajor <= 0) return '';
  if (amountMajor >= 1000000) {
    const m = amountMajor / 1000000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (amountMajor >= 1000) {
    const k = Math.round(amountMajor / 1000);
    return `${k}K`;
  }
  return String(Math.round(amountMajor));
}

export function computeReportesDashboardSummary(params: {
  cards: CreditCard[];
  transactions: LedgerTransaction[];
  payments: LedgerPayment[];
  incomes: IncomeRecord[];
  reserves: ReserveRecord[];
  reserveMovements: ReserveMovementRecord[];
  budgets: MonthlyBudget[];
  statements: StatementRecord[];
  currency: Currency;
  period: string;
}): ReportesDashboardSummary {
  const {
    cards,
    transactions,
    payments,
    incomes,
    reserves,
    reserveMovements,
    budgets,
    statements,
    currency,
    period,
  } = params;

  const current = computeDashboardAnalyticsMinor({
    cards,
    transactions,
    payments,
    incomes,
    reserves,
    budgets,
    statements,
    currency,
    period,
    monthsWindow: 6,
  });

  const prevPeriod = shiftPeriod(period, -1);
  const previous = computeDashboardAnalyticsMinor({
    cards,
    transactions,
    payments,
    incomes,
    reserves,
    budgets,
    statements,
    currency,
    period: prevPeriod,
    monthsWindow: 6,
  });

  const totalSpentMinor = current.monthlyConsumptionsMinor;
  const prevSpentMinor = previous.monthlyConsumptionsMinor;
  const spentDeltaPercent =
    prevSpentMinor > 0
      ? Math.round(((totalSpentMinor - prevSpentMinor) / prevSpentMinor) * 100)
      : null;

  const totalIncomeMinor = current.monthlyReceivedIncomesMinor;
  const prevIncomeMinor = previous.monthlyReceivedIncomesMinor;
  const incomeDeltaPercent =
    prevIncomeMinor > 0
      ? Math.round(((totalIncomeMinor - prevIncomeMinor) / prevIncomeMinor) * 100)
      : null;

  const balanceMinor = totalIncomeMinor - totalSpentMinor;

  // Compute net reserve savings deposited during the selected period
  let periodReservedNetMinor = 0;
  for (const mov of reserveMovements) {
    if (mov.currency !== currency || !mov.date.startsWith(period)) continue;
    const amt = Math.max(0, Math.round(mov.amountMinor));
    if (mov.type === 'contribution') periodReservedNetMinor += amt;
    else if (mov.type === 'withdrawal') periodReservedNetMinor -= amt;
  }

  const savingsMinor =
    periodReservedNetMinor > 0
      ? periodReservedNetMinor
      : Math.max(0, balanceMinor);

  const savingsRatePercent =
    totalIncomeMinor > 0 ? Math.max(0, Math.round((savingsMinor / totalIncomeMinor) * 100)) : 0;

  const healthStatus: ReportesDashboardSummary['healthStatus'] =
    balanceMinor < 0
      ? 'warning'
      : savingsRatePercent >= 10
        ? 'excellent'
        : 'positive';

  // Build up to 4 donut slices (top 3 categories + "Otros")
  const rawCats = current.categorySpendSeries.filter((c) => c.totalMinor > 0);
  const grouped: Array<{ category: string; amountMinor: number }> = [];
  if (rawCats.length > 4) {
    for (const c of rawCats.slice(0, 3)) {
      grouped.push({ category: c.category, amountMinor: c.totalMinor });
    }
    const restMinor = rawCats.slice(3).reduce((s, c) => s + c.totalMinor, 0);
    grouped.push({ category: 'Otros', amountMinor: restMinor });
  } else {
    for (const c of rawCats) {
      grouped.push({ category: c.category, amountMinor: c.totalMinor });
    }
  }

  const totalCatMinor = grouped.reduce((s, g) => s + g.amountMinor, 0);
  const categorySlices: ReportCategorySlice[] = grouped.map((g, idx) => ({
    category: g.category,
    amountMinor: g.amountMinor,
    sharePercent: totalCatMinor > 0 ? Math.round((g.amountMinor / totalCatMinor) * 100) : 0,
    color: REPORT_DONUT_COLORS[idx % REPORT_DONUT_COLORS.length],
  }));

  // Last 5 months for grouped "Evolución Financiera" chart
  const evolutionSeries: ReportEvolutionBarPoint[] = current.incomeVsExpenseSeries
    .slice(-5)
    .map((pt) => ({
      period: pt.period,
      label: formatShortMonthOnly(pt.period),
      ingresosMinor: pt.ingresosMinor,
      gastosMinor: pt.gastosMinor,
      ingresos: pt.ingresos,
      gastos: pt.gastos,
      balanceMinor: pt.ingresosMinor - pt.gastosMinor,
    }));

  const spentCount = transactions.filter(
    (t) =>
      t.currency === currency &&
      t.status === 'Contabilizado' &&
      t.direction === 'charge' &&
      t.date.startsWith(period),
  ).length;

  const incomeCount = incomes.filter(
    (i) => i.currency === currency && i.status === 'Recibido' && i.date.startsWith(period),
  ).length;

  const upcomingDuesCount = cards.filter(
    (c) => c.currency === currency && c.status === 'Activa',
  ).length;

  return {
    currency,
    period,
    periodLabel: formatReportPeriodLabel(period),
    totalSpentMinor,
    spentDeltaPercent,
    spentCount,
    totalIncomeMinor,
    incomeDeltaPercent,
    incomeCount,
    balanceMinor,
    savingsMinor,
    savingsRatePercent,
    healthStatus,
    categorySlices,
    evolutionSeries,
    upcomingDuesCount,
  };
}

export function buildAvailableReportPeriods(params: {
  transactions: LedgerTransaction[];
  payments: LedgerPayment[];
  incomes: IncomeRecord[];
  currentPeriod: string;
}): string[] {
  const set = new Set<string>();
  for (let i = 0; i < 6; i++) {
    set.add(shiftPeriod(params.currentPeriod, -i));
  }
  for (const tx of params.transactions) {
    if (tx.date?.length >= 7) set.add(tx.date.slice(0, 7));
  }
  for (const p of params.payments) {
    if (p.date?.length >= 7) set.add(p.date.slice(0, 7));
  }
  for (const inc of params.incomes) {
    if (inc.date?.length >= 7) set.add(inc.date.slice(0, 7));
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}
