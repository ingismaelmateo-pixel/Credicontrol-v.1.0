import {
  EXPENSE_CATEGORIES,
  type Currency,
  type ExpenseCategory,
  type MonthlyBudget,
} from '../types/finance';
import {
  EXPENSE_RECURRENCES,
  GENERAL_EXPENSE_STATUSES,
  GENERAL_PAYMENT_METHODS,
  type ExpenseRecurrence,
  type GeneralExpenseRecord,
  type GeneralExpenseStatus,
  type GeneralPaymentMethod,
} from '../types/workspace';
import { fromMinorUnits, parseMoneyInputToMinor } from './calculations';
import { shiftPeriod } from './finance';
import { detectSensitiveFinancialData } from './security';

export type GastoTimeframeFilter = 'this_month' | 'prev_month' | 'last_3_months' | 'this_year' | 'all';

export interface GastosKpiSummary {
  totalSpentMinor: number;
  prevMonthSpentMinor: number;
  momDeltaPercent: number | null;
  dailyAverageMinor: number;
  prevDailyAverageMinor: number;
  dailyDeltaPercent: number | null;
  highestExpenseMinor: number;
  highestExpenseCategory: ExpenseCategory | null;
  monthlyBudgetMinor: number;
  budgetUtilizationPercent: number | null;
  insightState: 'excellent' | 'attention' | 'over_budget' | 'empty';
  insightHeadline: string;
  insightSubheadline: string;
  insightDetail: string;
}

export interface ExpenseCategorySlice {
  category: string;
  amountMinor: number;
  amountMajor: number;
  percent: number;
  color: string;
  count: number;
}

export interface MonthlyExpenseEvolutionPoint {
  period: string;
  monthLabel: string;
  amountMinor: number;
  amountMajor: number;
  compactLabel: string;
}

const SLICE_COLOR_MAP: Record<string, string> = {
  Servicios: '#0D63F3',
  Alimentación: '#05B55A',
  Transporte: '#F5B014',
  Otros: '#8B3DFF',
  Combustible: '#EA580C',
  Salud: '#0891B2',
  Educación: '#2563EB',
  Entretenimiento: '#EC4899',
  'Compras personales': '#7C3AED',
  Tecnología: '#0D9488',
};

const FALLBACK_COLORS = ['#0D63F3', '#05B55A', '#F5B014', '#8B3DFF', '#0891B2', '#EC4899'];

const SPANISH_SHORT_MONTHS = [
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

export function formatExpenseSlashDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatExpenseCompactK(amountMajor: number, currency: Currency): string {
  if (amountMajor <= 0) return '0';
  if (currency === 'USD' && amountMajor < 1000) {
    return `${Math.round(amountMajor)}`;
  }
  if (amountMajor >= 1000) {
    const k = amountMajor / 1000;
    const rounded = Math.round(k * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded}K` : `${rounded.toFixed(1)}K`;
  }
  return `${Math.round(amountMajor)}`;
}

export function formatExpenseAxisTick(val: number): string {
  if (val <= 0) return '0';
  if (val >= 1000) {
    const k = Math.round((val / 1000) * 10) / 10;
    return Number.isInteger(k) ? `${k}K` : `${k.toFixed(1)}K`;
  }
  return `${Math.round(val)}`;
}

export function computeExpenseAxisScale(maxMajor: number): {
  domainMax: number;
  ticks: number[];
} {
  if (maxMajor <= 0) {
    return { domainMax: 40000, ticks: [0, 10000, 20000, 30000, 40000] };
  }
  const rawStep = maxMajor / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  let niceFactor = 1;
  if (normalized <= 1) niceFactor = 1;
  else if (normalized <= 2) niceFactor = 2;
  else if (normalized <= 2.5) niceFactor = 2.5;
  else if (normalized <= 5) niceFactor = 5;
  else niceFactor = 10;

  const step = niceFactor * magnitude;
  const domainMax = Math.max(step * 4, Math.ceil(maxMajor / step) * step);
  const ticks: number[] = [];
  for (let v = 0; v <= domainMax + step * 0.01; v += step) {
    ticks.push(Math.round(v));
  }
  return { domainMax, ticks };
}

function daysElapsedInPeriod(period: string, referenceDateIso?: string): number {
  const [yStr, mStr] = period.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return 30;
  const totalDaysInMonth = new Date(y, m, 0).getDate();
  if (referenceDateIso && referenceDateIso.slice(0, 7) === period) {
    const day = Number(referenceDateIso.slice(8, 10));
    return Math.max(1, Math.min(totalDaysInMonth, day || totalDaysInMonth));
  }
  return totalDaysInMonth;
}

function calcPctDelta(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function computeGastosKpis(params: {
  expenses: GeneralExpenseRecord[];
  budgets: MonthlyBudget[];
  currency: Currency;
  period: string;
  referenceDateIso?: string;
}): GastosKpiSummary {
  const { expenses, budgets, currency, period, referenceDateIso } = params;
  const prevPeriod = shiftPeriod(period, -1);

  const monthItems = expenses.filter(
    (e) => e.currency === currency && e.date.slice(0, 7) === period,
  );
  const prevItems = expenses.filter(
    (e) => e.currency === currency && e.date.slice(0, 7) === prevPeriod,
  );

  const totalSpentMinor = monthItems.reduce((sum, e) => sum + e.amountMinor, 0);
  const prevMonthSpentMinor = prevItems.reduce((sum, e) => sum + e.amountMinor, 0);
  const momDeltaPercent = calcPctDelta(totalSpentMinor, prevMonthSpentMinor);

  const daysCurr = daysElapsedInPeriod(period, referenceDateIso);
  const daysPrev = daysElapsedInPeriod(prevPeriod);
  const dailyAverageMinor = monthItems.length > 0 ? Math.round(totalSpentMinor / daysCurr) : 0;
  const prevDailyAverageMinor =
    prevItems.length > 0 ? Math.round(prevMonthSpentMinor / daysPrev) : 0;
  const dailyDeltaPercent = calcPctDelta(dailyAverageMinor, prevDailyAverageMinor);

  let highestExpenseMinor = 0;
  let highestExpenseCategory: ExpenseCategory | null = null;
  for (const item of monthItems) {
    if (item.amountMinor > highestExpenseMinor) {
      highestExpenseMinor = item.amountMinor;
      highestExpenseCategory = item.category;
    }
  }

  const monthlyBudgetMajor = budgets
    .filter((b) => b.currency === currency && b.month === period)
    .reduce((sum, b) => sum + Number(b.limitAmount || 0), 0);
  const monthlyBudgetMinor = Math.round(monthlyBudgetMajor * 100);
  const budgetUtilizationPercent =
    monthlyBudgetMinor > 0 ? Math.round((totalSpentMinor / monthlyBudgetMinor) * 100) : null;

  let insightState: GastosKpiSummary['insightState'] = 'excellent';
  let insightHeadline = '¡Excelente!';
  let insightSubheadline = 'Tus gastos están bajo control';
  let insightDetail = 'Mantienes un ritmo de consumo equilibrado este mes.';

  if (monthItems.length === 0) {
    insightState = 'empty';
    insightHeadline = 'Sin gastos este mes';
    insightSubheadline = 'Comienza registrando tus movimientos';
    insightDetail = 'Agrega un gasto para activar el seguimiento contra presupuesto.';
  } else if (budgetUtilizationPercent !== null && budgetUtilizationPercent > 100) {
    insightState = 'over_budget';
    insightHeadline = 'Presupuesto excedido';
    insightSubheadline = 'Has superado tu límite mensual';
    insightDetail = `Llevas ${budgetUtilizationPercent}% del presupuesto mensual asignado.`;
  } else if (momDeltaPercent !== null && momDeltaPercent <= 0) {
    insightState = 'excellent';
    insightHeadline = '¡Excelente!';
    insightSubheadline = 'Tus gastos están bajo control';
    insightDetail =
      momDeltaPercent === 0
        ? 'Has mantenido exactamente el mismo nivel de gasto que el mes anterior.'
        : `Has gastado un ${Math.abs(momDeltaPercent)}% menos que el mes anterior`;
  } else if (momDeltaPercent !== null && momDeltaPercent > 0) {
    insightState = 'attention';
    insightHeadline = 'Buen seguimiento';
    insightSubheadline = 'Revisa tus categorías principales';
    insightDetail =
      budgetUtilizationPercent !== null
        ? `Vas al ${budgetUtilizationPercent}% del presupuesto (+${momDeltaPercent}% vs. mes anterior).`
        : `Has gastado un ${momDeltaPercent}% más que el mes anterior.`;
  } else if (budgetUtilizationPercent !== null) {
    insightState = 'excellent';
    insightHeadline = '¡Excelente!';
    insightSubheadline = 'Tus gastos están bajo control';
    insightDetail = `Consumo equivalente al ${budgetUtilizationPercent}% de tu presupuesto mensual.`;
  }

  return {
    totalSpentMinor,
    prevMonthSpentMinor,
    momDeltaPercent,
    dailyAverageMinor,
    prevDailyAverageMinor,
    dailyDeltaPercent,
    highestExpenseMinor,
    highestExpenseCategory,
    monthlyBudgetMinor,
    budgetUtilizationPercent,
    insightState,
    insightHeadline,
    insightSubheadline,
    insightDetail,
  };
}

export function buildExpenseCategorySlices(params: {
  expenses: GeneralExpenseRecord[];
  currency: Currency;
  period: string;
}): ExpenseCategorySlice[] {
  const { expenses, currency, period } = params;
  const scoped = expenses.filter(
    (e) => e.currency === currency && e.date.slice(0, 7) === period,
  );
  if (scoped.length === 0) return [];

  const grouped = new Map<string, { minor: number; count: number }>();
  for (const item of scoped) {
    const prev = grouped.get(item.category) ?? { minor: 0, count: 0 };
    grouped.set(item.category, {
      minor: prev.minor + item.amountMinor,
      count: prev.count + 1,
    });
  }

  const totalMinor = Array.from(grouped.values()).reduce((sum, v) => sum + v.minor, 0);
  if (totalMinor <= 0) return [];

  const sorted = Array.from(grouped.entries())
    .map(([category, info]) => ({ category, ...info }))
    .sort((a, b) => {
      if (a.category === 'Otros' && b.category !== 'Otros') return 1;
      if (b.category === 'Otros' && a.category !== 'Otros') return -1;
      return b.minor - a.minor;
    });

  // Group any categories beyond 3 non-"Otros" entries into "Otros" so the donut stays crisp
  const nonOther = sorted.filter((s) => s.category !== 'Otros');
  const existingOther = sorted.find((s) => s.category === 'Otros');

  let finalRows = sorted;
  if (nonOther.length > 3) {
    const topThree = nonOther.slice(0, 3);
    const tail = nonOther.slice(3);
    const tailMinor =
      tail.reduce((s, x) => s + x.minor, 0) + (existingOther?.minor ?? 0);
    const tailCount =
      tail.reduce((s, x) => s + x.count, 0) + (existingOther?.count ?? 0);
    finalRows = [...topThree, { category: 'Otros', minor: tailMinor, count: tailCount }];
  }

  return finalRows.map((row, idx) => ({
    category: row.category,
    amountMinor: row.minor,
    amountMajor: fromMinorUnits(row.minor),
    percent: Math.round((row.minor / totalMinor) * 100),
    color: SLICE_COLOR_MAP[row.category] ?? FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
    count: row.count,
  }));
}

export function buildExpenseEvolutionSeries(params: {
  expenses: GeneralExpenseRecord[];
  currency: Currency;
  endPeriod: string;
  monthCount: 3 | 6 | 12;
}): MonthlyExpenseEvolutionPoint[] {
  const { expenses, currency, endPeriod, monthCount } = params;
  const periods: string[] = [];
  for (let i = -(monthCount - 1); i <= 0; i++) {
    periods.push(shiftPeriod(endPeriod, i));
  }

  return periods.map((period) => {
    const [, monthStr] = period.split('-');
    const monthIndex = Math.max(0, Math.min(11, Number(monthStr) - 1));
    const amountMinor = expenses
      .filter((e) => e.currency === currency && e.date.slice(0, 7) === period)
      .reduce((sum, e) => sum + e.amountMinor, 0);
    const amountMajor = fromMinorUnits(amountMinor);
    return {
      period,
      monthLabel: SPANISH_SHORT_MONTHS[monthIndex] || monthStr,
      amountMinor,
      amountMajor,
      compactLabel: formatExpenseCompactK(amountMajor, currency),
    };
  });
}

export function filterGeneralExpenses(params: {
  expenses: GeneralExpenseRecord[];
  currency: Currency | 'ALL';
  category: string; // 'ALL' | ExpenseCategory | 'Otros'
  status?: 'ALL' | GeneralExpenseStatus;
  paymentMethod?: 'ALL' | GeneralPaymentMethod;
  timeframe: GastoTimeframeFilter;
  currentPeriod: string;
  search?: string;
}): GeneralExpenseRecord[] {
  const {
    expenses,
    currency,
    category,
    status = 'ALL',
    paymentMethod = 'ALL',
    timeframe,
    currentPeriod,
    search = '',
  } = params;

  const q = search.trim().toLowerCase();
  const prevPeriod = shiftPeriod(currentPeriod, -1);
  const threeMonthsStart = shiftPeriod(currentPeriod, -2);
  const currentYear = currentPeriod.slice(0, 4);

  return expenses
    .filter((item) => {
      if (currency !== 'ALL' && item.currency !== currency) return false;
      if (category !== 'ALL' && item.category !== category) return false;
      if (status !== 'ALL' && item.status !== status) return false;
      if (paymentMethod !== 'ALL' && item.paymentMethod !== paymentMethod) return false;

      const itemPeriod = item.date.slice(0, 7);
      if (timeframe === 'this_month' && itemPeriod !== currentPeriod) return false;
      if (timeframe === 'prev_month' && itemPeriod !== prevPeriod) return false;
      if (
        timeframe === 'last_3_months' &&
        (itemPeriod < threeMonthsStart || itemPeriod > currentPeriod)
      ) {
        return false;
      }
      if (timeframe === 'this_year' && !item.date.startsWith(currentYear)) return false;

      if (q) {
        const haystack = `${item.description} ${item.merchant} ${item.category} ${item.paymentMethod} ${item.notes}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export interface ValidateGeneralExpenseInput {
  description: string;
  merchant: string;
  category: ExpenseCategory;
  amountRaw: string;
  currency: Currency;
  date: string;
  paymentMethod: GeneralPaymentMethod;
  cardId: string;
  recurrence: ExpenseRecurrence;
  status: GeneralExpenseStatus;
  notes: string;
}

export function validateGeneralExpenseForm(input: ValidateGeneralExpenseInput): {
  errors: Record<string, string>;
  amountMinor: number | null;
} {
  const errors: Record<string, string> = {};

  const desc = input.description.trim();
  if (!desc || desc.length < 2) {
    errors.description = 'Ingresa una descripción de al menos 2 caracteres.';
  } else if (desc.length > 160) {
    errors.description = 'La descripción no debe superar 160 caracteres.';
  }

  if (input.merchant.trim().length > 80) {
    errors.merchant = 'El comercio no debe superar 80 caracteres.';
  }

  const sensitive = detectSensitiveFinancialData(
    `${input.description} ${input.merchant} ${input.notes}`,
  );
  if (sensitive.hasSensitiveData) {
    errors.description = sensitive.reason || 'No ingreses números completos de tarjeta o CVV.';
  }

  if (!EXPENSE_CATEGORIES.includes(input.category)) {
    errors.category = 'Selecciona una categoría válida.';
  }

  const amountMinor = parseMoneyInputToMinor(input.amountRaw);
  if (amountMinor === null || amountMinor <= 0) {
    errors.amount = 'Ingresa un monto válido mayor a 0.';
  } else if (amountMinor > 10000000000) {
    errors.amount = 'El monto excede el límite permitido.';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    errors.date = 'Selecciona una fecha válida.';
  }

  if (!GENERAL_PAYMENT_METHODS.includes(input.paymentMethod)) {
    errors.paymentMethod = 'Selecciona un método de pago válido.';
  }

  if (input.paymentMethod === 'Tarjeta de Crédito' && !input.cardId.trim()) {
    errors.cardId = 'Selecciona la tarjeta utilizada para este gasto.';
  }

  if (!EXPENSE_RECURRENCES.includes(input.recurrence)) {
    errors.recurrence = 'Selecciona una frecuencia válida.';
  }

  if (!GENERAL_EXPENSE_STATUSES.includes(input.status)) {
    errors.status = 'Selecciona un estado válido.';
  }

  return { errors, amountMinor };
}

export function buildGeneralExpensesCsv(expenses: GeneralExpenseRecord[]): string {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const headers = [
    'Fecha',
    'Descripción',
    'Comercio',
    'Categoría',
    'Método de Pago',
    'Frecuencia',
    'Estado',
    'Moneda',
    'Monto',
    'Notas',
  ];
  const rows = expenses.map((e) => [
    e.date,
    e.description,
    e.merchant,
    e.category,
    e.paymentMethod,
    e.recurrence,
    e.status,
    e.currency,
    fromMinorUnits(e.amountMinor).toFixed(2),
    e.notes,
  ]);
  return `\uFEFF${[headers, ...rows].map((row) => row.map(esc).join(',')).join('\n')}`;
}
