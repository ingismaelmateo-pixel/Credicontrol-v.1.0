import {
  CURRENCIES,
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  type Currency,
  type Expense,
  type MonthlyBudget,
} from '../types/finance';
import { fromMinorUnits, parseMoneyInputToMinor } from './calculations';
import { shiftPeriod } from './finance';
import { calculateBudgetStatusMinor } from './planning';

export type BudgetSummaryTimeframe = 'this_month' | 'prev_month' | 'all';

export interface BudgetRowItem {
  budget: MonthlyBudget;
  limitMinor: number;
  spentMinor: number;
  remainingMinor: number;
  percentUsed: number;
  alertLevel: 'ok' | 'warning80' | 'critical100';
}

export interface PresupuestosKpiSummary {
  currency: Currency;
  period: string;
  totalBudgetedMinor: number;
  totalSpentMinor: number;
  totalRemainingMinor: number;
  compliancePercent: number;
  previousBudgetedMinor: number;
  momDeltaPercent: number | null;
  budgetCount: number;
  alertCount: number;
  exceededCount: number;
}

export interface BudgetCategorySlice {
  category: string;
  spentMinor: number;
  limitMinor: number;
  sharePercent: number;
  color: string;
}

export interface BudgetSummaryResult {
  slices: BudgetCategorySlice[];
  totalBudgetedMinor: number;
  totalSpentMinor: number;
  totalRemainingMinor: number;
  compliancePercent: number;
  alertLevel: 'ok' | 'warning80' | 'critical100';
  budgetCount: number;
}

export const BUDGET_DONUT_COLORS = [
  '#0D63F3',
  '#10B954',
  '#F59E0B',
  '#8B3EE5',
  '#06B6D4',
  '#EC4899',
];

const SHORT_MONTHS_ES = [
  'Ene.',
  'Feb.',
  'Mar.',
  'Abr.',
  'May.',
  'Jun.',
  'Jul.',
  'Ago.',
  'Sep.',
  'Oct.',
  'Nov.',
  'Dic.',
];

export function formatBudgetShortPeriod(period: string): string {
  if (!/^\d{4}-\d{2}$/.test(period)) return period;
  const [y, m] = period.split('-').map(Number);
  const label = SHORT_MONTHS_ES[m - 1] ?? '';
  return `${label} ${y}`.trim();
}

export function getBudgetDisplayBadge(alertLevel: BudgetRowItem['alertLevel']): {
  key: BudgetRowItem['alertLevel'];
  label: string;
} {
  if (alertLevel === 'critical100') return { key: 'critical100', label: 'Excedido' };
  if (alertLevel === 'warning80') return { key: 'warning80', label: 'Alerta 80%' };
  return { key: 'ok', label: 'En rango' };
}

export function computeBudgetRowItems(
  budgets: MonthlyBudget[],
  expenses: Expense[],
): BudgetRowItem[] {
  return budgets
    .map((b) => calculateBudgetStatusMinor(b, expenses))
    .sort((a, b) => {
      const monthCmp = b.budget.month.localeCompare(a.budget.month);
      if (monthCmp !== 0) return monthCmp;
      return b.percentUsed - a.percentUsed;
    });
}

export function computeCategorySpentMinorForMonth(params: {
  expenses: Expense[];
  category: string;
  currency: Currency;
  month: string;
}): number {
  const { expenses, category, currency, month } = params;
  const dummy: MonthlyBudget = {
    id: '__preview__',
    ownerId: '__preview__',
    category: category as MonthlyBudget['category'],
    currency,
    month,
    limitAmount: 1,
  };
  return calculateBudgetStatusMinor(dummy, expenses).spentMinor;
}

export function computePresupuestosKpis(params: {
  rows: BudgetRowItem[];
  currency: Currency;
  currentPeriod: string;
}): PresupuestosKpiSummary {
  const { rows, currency, currentPeriod } = params;
  const prevPeriod = shiftPeriod(currentPeriod, -1);

  const curRows = rows.filter(
    (r) => r.budget.currency === currency && r.budget.month === currentPeriod,
  );
  const prevRows = rows.filter(
    (r) => r.budget.currency === currency && r.budget.month === prevPeriod,
  );

  const totalBudgetedMinor = curRows.reduce((s, r) => s + r.limitMinor, 0);
  const totalSpentMinor = curRows.reduce((s, r) => s + r.spentMinor, 0);
  const totalRemainingMinor = totalBudgetedMinor - totalSpentMinor;
  const compliancePercent =
    totalBudgetedMinor > 0 ? Math.round((totalSpentMinor / totalBudgetedMinor) * 100) : 0;

  const previousBudgetedMinor = prevRows.reduce((s, r) => s + r.limitMinor, 0);
  const momDeltaPercent =
    previousBudgetedMinor > 0
      ? Math.round(((totalBudgetedMinor - previousBudgetedMinor) / previousBudgetedMinor) * 100)
      : null;

  const alertCount = curRows.filter((r) => r.alertLevel === 'warning80').length;
  const exceededCount = curRows.filter((r) => r.alertLevel === 'critical100').length;

  return {
    currency,
    period: currentPeriod,
    totalBudgetedMinor,
    totalSpentMinor,
    totalRemainingMinor,
    compliancePercent,
    previousBudgetedMinor,
    momDeltaPercent,
    budgetCount: curRows.length,
    alertCount,
    exceededCount,
  };
}

export function buildBudgetSummary(params: {
  rows: BudgetRowItem[];
  currency: Currency;
  timeframe: BudgetSummaryTimeframe;
  currentPeriod: string;
}): BudgetSummaryResult {
  const { rows, currency, timeframe, currentPeriod } = params;
  const prevPeriod = shiftPeriod(currentPeriod, -1);

  const matching = rows.filter((r) => {
    if (r.budget.currency !== currency) return false;
    if (timeframe === 'this_month') return r.budget.month === currentPeriod;
    if (timeframe === 'prev_month') return r.budget.month === prevPeriod;
    return true;
  });

  const totalBudgetedMinor = matching.reduce((s, r) => s + r.limitMinor, 0);
  const totalSpentMinor = matching.reduce((s, r) => s + r.spentMinor, 0);
  const totalRemainingMinor = totalBudgetedMinor - totalSpentMinor;
  const compliancePercent =
    totalBudgetedMinor > 0 ? Math.round((totalSpentMinor / totalBudgetedMinor) * 100) : 0;

  const alertLevel: BudgetSummaryResult['alertLevel'] =
    compliancePercent >= 100
      ? 'critical100'
      : compliancePercent >= 80
        ? 'warning80'
        : 'ok';

  // Aggregate by category (using spentMinor when >0, falling back to limitMinor weights only if all spend is 0)
  const byCategory = new Map<string, { spentMinor: number; limitMinor: number }>();
  for (const r of matching) {
    const prev = byCategory.get(r.budget.category) ?? { spentMinor: 0, limitMinor: 0 };
    byCategory.set(r.budget.category, {
      spentMinor: prev.spentMinor + r.spentMinor,
      limitMinor: prev.limitMinor + r.limitMinor,
    });
  }

  const metricKey = totalSpentMinor > 0 ? 'spentMinor' : 'limitMinor';
  const sortedEntries = Array.from(byCategory.entries()).sort(
    (a, b) => b[1][metricKey] - a[1][metricKey],
  );

  // Keep up to 4 top categories + roll remaining into "Otros" to keep donut crisp
  const collapsed: Array<{ category: string; spentMinor: number; limitMinor: number }> = [];
  if (sortedEntries.length > 4) {
    for (const [cat, vals] of sortedEntries.slice(0, 3)) {
      collapsed.push({ category: cat, ...vals });
    }
    const rest = sortedEntries.slice(3).reduce(
      (acc, [, vals]) => ({
        spentMinor: acc.spentMinor + vals.spentMinor,
        limitMinor: acc.limitMinor + vals.limitMinor,
      }),
      { spentMinor: 0, limitMinor: 0 },
    );
    collapsed.push({ category: 'Otros', ...rest });
  } else {
    for (const [cat, vals] of sortedEntries) {
      collapsed.push({ category: cat, ...vals });
    }
  }

  const baseTotal = collapsed.reduce((s, item) => s + item[metricKey], 0);
  const slices: BudgetCategorySlice[] = collapsed
    .filter((item) => item[metricKey] > 0)
    .map((item, idx) => ({
      category: item.category,
      spentMinor: item.spentMinor,
      limitMinor: item.limitMinor,
      sharePercent: baseTotal > 0 ? Math.round((item[metricKey] / baseTotal) * 100) : 0,
      color: BUDGET_DONUT_COLORS[idx % BUDGET_DONUT_COLORS.length],
    }));

  return {
    slices,
    totalBudgetedMinor,
    totalSpentMinor,
    totalRemainingMinor,
    compliancePercent,
    alertLevel,
    budgetCount: matching.length,
  };
}

export function filterBudgetsForList(params: {
  rows: BudgetRowItem[];
  monthFilter: string;
  categoryFilter: string;
  search?: string;
}): BudgetRowItem[] {
  const { rows, monthFilter, categoryFilter, search = '' } = params;
  const q = search.trim().toLowerCase();

  return rows.filter((r) => {
    if (monthFilter !== 'all' && r.budget.month !== monthFilter) return false;
    if (categoryFilter !== 'all' && r.budget.category !== categoryFilter) return false;
    if (q) {
      const hay = `${r.budget.category} ${r.budget.month} ${formatBudgetShortPeriod(r.budget.month)} ${r.budget.currency} ${getBudgetDisplayBadge(r.alertLevel).label}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function buildBudgetsCsv(rows: BudgetRowItem[]): string {
  const header = 'Período,Categoría,Moneda,Presupuestado,Gastado,Restante,Porcentaje,Estado';
  const lines = rows.map((r) => {
    const badge = getBudgetDisplayBadge(r.alertLevel).label;
    return [
      r.budget.month,
      `"${r.budget.category.replace(/"/g, '""')}"`,
      r.budget.currency,
      fromMinorUnits(r.limitMinor).toFixed(2),
      fromMinorUnits(r.spentMinor).toFixed(2),
      fromMinorUnits(r.remainingMinor).toFixed(2),
      `${r.percentUsed.toFixed(1)}%`,
      badge,
    ].join(',');
  });
  return [header, ...lines].join('\n');
}

export function validateBudgetFormInput(input: {
  category: string;
  month: string;
  currency: string;
  limitRaw: string;
}): {
  errors: Record<string, string>;
  limitMinor: number | null;
} {
  const errors: Record<string, string> = {};
  if (!EXPENSE_CATEGORIES.includes(input.category as never)) {
    errors.category = 'Selecciona una categoría válida.';
  }
  if (!/^\d{4}-\d{2}$/.test(input.month)) {
    errors.month = 'Selecciona un mes válido.';
  }
  if (!CURRENCIES.includes(input.currency as never)) {
    errors.currency = 'Selecciona DOP o USD.';
  }
  const limitMinor = parseMoneyInputToMinor(input.limitRaw);
  if (limitMinor === null || limitMinor <= 0 || limitMinor > FIELD_LIMITS.AMOUNT_MINOR_MAX) {
    errors.limitAmount = 'Ingresa un límite mensual mayor que cero.';
  }
  return { errors, limitMinor };
}
