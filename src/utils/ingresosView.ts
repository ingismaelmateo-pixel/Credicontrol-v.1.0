import type { Currency } from '../types/finance';
import type { IncomeCategory, IncomeFrequency, IncomeRecord } from '../types/planning';
import { formatConsumoCompactMoney } from './consumosView';
import { formatPeriodLabel, getTodayIso, shiftPeriod } from './finance';

export type IncomeTimeframeFilter =
  | 'this_month'
  | 'prev_month'
  | 'last_3_months'
  | 'this_year'
  | 'all';

export interface IngresosKpiSummary {
  currency: Currency;
  period: string;
  receivedThisMonthMinor: number;
  receivedPrevMonthMinor: number;
  momDeltaPercent: number | null;
  goalMinor: number;
  goalPercent: number;
  isCustomGoal: boolean;
  pendingTotalMinor: number;
  pendingCount: number;
  nextIncome: {
    date: string;
    formattedDate: string;
    daysUntil: number;
    label: string;
    name: string;
  } | null;
}

export interface MonthlyIncomeBarItem {
  period: string;
  monthLabel: string;
  amountMinor: number;
  amountMajor: number;
  formattedValue: string;
}

export interface IncomeCategorySlice {
  category: IncomeCategory;
  amountMinor: number;
  amountMajor: number;
  percent: number;
  color: string;
}

export const INCOME_CATEGORY_COLORS: Record<IncomeCategory, string> = {
  Salario: '#0D63F3',
  Honorarios: '#16A34A',
  Otros: '#F59E0B',
  Alquileres: '#EA7614',
  Negocios: '#7C3AED',
  'Ingresos extraordinarios': '#06B6D4',
};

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

export function formatIncomeSlashDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function formatIncomeCompactAxisTick(valueMajor: number): string {
  if (valueMajor <= 0) return '0';
  if (valueMajor >= 1000) {
    const k = valueMajor / 1000;
    return Number.isInteger(k) ? `${k}K` : `${k.toFixed(1)}K`;
  }
  return String(Math.round(valueMajor));
}

export function formatIncomeBarTopLabel(amountMinor: number, currency: Currency): string {
  const prefix = currency === 'DOP' ? 'RD$' : 'US$';
  const major = amountMinor / 100;
  if (major === 0) return `${prefix} 0`;
  if (major >= 1000) {
    const k = major / 1000;
    const formatted = Math.abs(k - Math.round(k)) < 0.05 ? `${Math.round(k)}K` : `${k.toFixed(1)}K`;
    return `${prefix} ${formatted}`;
  }
  return formatConsumoCompactMoney(amountMinor, currency);
}

/**
 * Computes nice rounded Y-axis ticks & ceiling so Recharts bars and labels never clip.
 */
export function computeIncomeAxisScale(maxMajor: number): { domainMax: number; ticks: number[] } {
  if (maxMajor <= 0) return { domainMax: 80000, ticks: [0, 20000, 40000, 60000, 80000] };
  const padded = maxMajor * 1.18;
  const rawStep = padded / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = niceNorm * mag;
  const top = Math.ceil(padded / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + 0.001; v += step) {
    ticks.push(Math.round(v));
  }
  return { domainMax: top, ticks };
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86400000);
}

function advanceDateByFrequency(isoDate: string, frequency: IncomeFrequency): string | null {
  if (frequency === 'Único') return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (frequency === 'Semanal') {
    dt.setUTCDate(dt.getUTCDate() + 7);
  } else if (frequency === 'Quincenal') {
    dt.setUTCDate(dt.getUTCDate() + 15);
  } else if (frequency === 'Mensual') {
    const nextMonth = dt.getUTCMonth() + 1;
    const nextYear = dt.getUTCFullYear() + Math.floor(nextMonth / 12);
    const normalizedMonth = nextMonth % 12;
    const maxDay = new Date(Date.UTC(nextYear, normalizedMonth + 1, 0)).getUTCDate();
    dt.setUTCFullYear(nextYear, normalizedMonth, Math.min(d, maxDay));
  }
  return dt.toISOString().slice(0, 10);
}

export function findNextUpcomingIncome(
  incomes: IncomeRecord[],
  currency: Currency,
  todayIso = getTodayIso(),
): IngresosKpiSummary['nextIncome'] {
  const candidates: Array<{ date: string; name: string }> = [];

  for (const inc of incomes) {
    if (inc.currency !== currency) continue;
    if (inc.status === 'Pendiente' && inc.date >= todayIso) {
      candidates.push({ date: inc.date, name: inc.name });
      continue;
    }
    if (inc.frequency !== 'Único') {
      let next = inc.date;
      let guard = 0;
      while (next < todayIso && guard < 120) {
        const advanced = advanceDateByFrequency(next, inc.frequency);
        if (!advanced) break;
        next = advanced;
        guard += 1;
      }
      if (next >= todayIso) {
        candidates.push({ date: next, name: inc.name });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.date.localeCompare(b.date));
  const best = candidates[0];
  const daysUntil = Math.max(0, daysBetweenIso(todayIso, best.date));
  const label =
    daysUntil === 0 ? 'Hoy' : daysUntil === 1 ? 'Mañana' : `En ${daysUntil} días`;

  return {
    date: best.date,
    formattedDate: formatIncomeSlashDate(best.date),
    daysUntil,
    label,
    name: best.name,
  };
}

export function computeIngresosKpis(params: {
  incomes: IncomeRecord[];
  currency: Currency;
  period: string;
  customGoalMinor: number | null;
  todayIso?: string;
}): IngresosKpiSummary {
  const { incomes, currency, period, customGoalMinor, todayIso = getTodayIso() } = params;
  const prevPeriod = shiftPeriod(period, -1);

  let receivedThisMonthMinor = 0;
  let receivedPrevMonthMinor = 0;
  let pendingTotalMinor = 0;
  let pendingCount = 0;
  let monthlyPendingMinor = 0;

  for (const inc of incomes) {
    if (inc.currency !== currency) continue;
    const amt = Math.max(0, Math.round(inc.amountMinor));
    if (inc.status === 'Recibido') {
      if (inc.date.startsWith(period)) receivedThisMonthMinor += amt;
      if (inc.date.startsWith(prevPeriod)) receivedPrevMonthMinor += amt;
    } else if (inc.status === 'Pendiente') {
      pendingTotalMinor += amt;
      pendingCount += 1;
      if (inc.date.startsWith(period)) monthlyPendingMinor += amt;
    }
  }

  const momDeltaPercent =
    receivedPrevMonthMinor > 0
      ? Math.round(((receivedThisMonthMinor - receivedPrevMonthMinor) / receivedPrevMonthMinor) * 100)
      : null;

  const isCustomGoal = customGoalMinor !== null && customGoalMinor > 0;
  const goalMinor = isCustomGoal
    ? Math.round(customGoalMinor)
    : receivedThisMonthMinor + monthlyPendingMinor;
  const goalPercent =
    goalMinor > 0 ? Math.min(100, Math.round((receivedThisMonthMinor / goalMinor) * 100)) : 0;

  return {
    currency,
    period,
    receivedThisMonthMinor,
    receivedPrevMonthMinor,
    momDeltaPercent,
    goalMinor,
    goalPercent,
    isCustomGoal,
    pendingTotalMinor,
    pendingCount,
    nextIncome: findNextUpcomingIncome(incomes, currency, todayIso),
  };
}

export function buildMonthlyIncomeSeries(params: {
  incomes: IncomeRecord[];
  currency: Currency;
  endPeriod: string;
  monthCount: number;
}): MonthlyIncomeBarItem[] {
  const { incomes, currency, endPeriod, monthCount } = params;
  const count = Math.max(1, Math.min(12, Math.round(monthCount)));
  const periods: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    periods.push(shiftPeriod(endPeriod, -i));
  }

  const totals = new Map<string, number>();
  for (const p of periods) totals.set(p, 0);

  for (const inc of incomes) {
    if (inc.currency !== currency || inc.status !== 'Recibido') continue;
    const p = inc.date.slice(0, 7);
    if (totals.has(p)) {
      totals.set(p, (totals.get(p) ?? 0) + Math.max(0, Math.round(inc.amountMinor)));
    }
  }

  return periods.map((p) => {
    const [, mStr] = p.split('-');
    const monthLabel = SPANISH_SHORT_MONTHS[Number(mStr) - 1] ?? formatPeriodLabel(p).slice(0, 3);
    const amountMinor = totals.get(p) ?? 0;
    return {
      period: p,
      monthLabel,
      amountMinor,
      amountMajor: amountMinor / 100,
      formattedValue: formatIncomeBarTopLabel(amountMinor, currency),
    };
  });
}

export function buildIncomeDistributionByCategory(params: {
  incomes: IncomeRecord[];
  currency: Currency;
  periodFilter: IncomeTimeframeFilter;
  currentPeriod: string;
}): IncomeCategorySlice[] {
  const { incomes, currency, periodFilter, currentPeriod } = params;
  const scoped = filterIncomesForView({
    incomes,
    currency,
    category: 'ALL',
    timeframe: periodFilter,
    currentPeriod,
    search: '',
  }).filter((i) => i.status === 'Recibido');

  const totals = new Map<IncomeCategory, number>();
  let grandTotal = 0;

  for (const inc of scoped) {
    const amt = Math.max(0, Math.round(inc.amountMinor));
    if (amt === 0) continue;
    totals.set(inc.category, (totals.get(inc.category) ?? 0) + amt);
    grandTotal += amt;
  }

  if (grandTotal <= 0) return [];

  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([category, amountMinor]) => ({
      category,
      amountMinor,
      amountMajor: amountMinor / 100,
      percent: Math.round((amountMinor / grandTotal) * 100),
      color: INCOME_CATEGORY_COLORS[category] ?? '#64748B',
    }));
}

export function filterIncomesForView(params: {
  incomes: IncomeRecord[];
  currency: 'ALL' | Currency;
  category: 'ALL' | IncomeCategory;
  timeframe: IncomeTimeframeFilter;
  currentPeriod: string;
  search: string;
}): IncomeRecord[] {
  const { incomes, currency, category, timeframe, currentPeriod, search } = params;
  const prevPeriod = shiftPeriod(currentPeriod, -1);
  const threeMonthsAgo = shiftPeriod(currentPeriod, -2);
  const currentYear = currentPeriod.slice(0, 4);
  const q = search.trim().toLowerCase();

  return [...incomes]
    .filter((inc) => {
      if (currency !== 'ALL' && inc.currency !== currency) return false;
      if (category !== 'ALL' && inc.category !== category) return false;
      if (timeframe === 'this_month' && !inc.date.startsWith(currentPeriod)) return false;
      if (timeframe === 'prev_month' && !inc.date.startsWith(prevPeriod)) return false;
      if (timeframe === 'last_3_months') {
        const p = inc.date.slice(0, 7);
        if (p < threeMonthsAgo || p > currentPeriod) return false;
      }
      if (timeframe === 'this_year' && !inc.date.startsWith(currentYear)) return false;

      if (!q) return true;
      const hay = [
        inc.name,
        inc.description,
        inc.category,
        inc.frequency,
        inc.status,
        inc.currency,
        formatIncomeSlashDate(inc.date),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.amountMinor - a.amountMinor);
}

export function buildIncomesCsv(incomes: IncomeRecord[]): string {
  const escape = (val: string) => {
    const clean = val.replace(/"/g, '""');
    return /[",\n\r]/.test(clean) ? `"${clean}"` : clean;
  };
  const header = ['Fecha', 'Tipo', 'Nombre', 'Descripción', 'Monto', 'Moneda', 'Frecuencia', 'Estado', 'Conciliado'];
  const rows = incomes.map((inc) => [
    formatIncomeSlashDate(inc.date),
    escape(inc.category),
    escape(inc.name),
    escape(inc.description || ''),
    (inc.amountMinor / 100).toFixed(2),
    inc.currency,
    escape(inc.frequency),
    inc.status,
    inc.reconciled ? 'Sí' : 'No',
  ]);
  return `\uFEFF${[header.join(','), ...rows.map((r) => r.join(','))].join('\n')}`;
}
