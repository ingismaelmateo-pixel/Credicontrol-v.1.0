import type { CreditCard, Currency } from '../types/finance';
import type { ReserveRecord, ReserveStatus } from '../types/planning';
import { getTodayIso, shiftPeriod } from './finance';

export type ReserveTimeframeFilter = 'all' | 'this_month' | 'next_month' | 'this_year';
export type ReserveDisplayState = 'all' | 'covered' | 'scheduled' | 'paused' | 'closed';

export interface ReservePlanSummary {
  currency: Currency;
  plannedMinor: number;
  reservedMinor: number;
  pendingMinor: number;
  completionPercent: number;
  coveredCount: number;
  totalCount: number;
}

export interface ReservasKpiSummary {
  currency: Currency;
  totalReservedMinor: number;
  plannedTotalMinor: number;
  overallCoveragePercent: number;
  coveredCount: number;
  totalCount: number;
  nextPayment: {
    reserveId: string;
    name: string;
    date: string;
    formattedDate: string;
    daysUntil: number;
    label: string;
  } | null;
  availableMinor: number;
}

export interface CalendarReserveDayItem {
  day: number;
  isoDate: string;
  isCurrentMonth: boolean;
  reserves: ReserveRecord[];
  allCovered: boolean;
}

const SPANISH_MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export function formatReserveSlashDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function formatReserveMonthTitle(period: string): string {
  if (!/^\d{4}-\d{2}$/.test(period)) return period;
  const [y, m] = period.split('-').map(Number);
  const name = SPANISH_MONTH_NAMES[m - 1] ?? '';
  return `${name} ${y}`.trim();
}

export function isReserveCovered(reserve: ReserveRecord): boolean {
  return (
    reserve.status === 'Completada' ||
    (reserve.targetAmountMinor > 0 && reserve.accumulatedAmountMinor >= reserve.targetAmountMinor)
  );
}

export function getReserveDisplayBadge(reserve: ReserveRecord): {
  key: 'covered' | 'scheduled' | 'paused' | 'closed';
  label: string;
} {
  if (reserve.status === 'Cerrada') return { key: 'closed', label: 'Cerrada' };
  if (reserve.status === 'Pausada') return { key: 'paused', label: 'Pausada' };
  if (isReserveCovered(reserve)) return { key: 'covered', label: 'Reservado' };
  return { key: 'scheduled', label: 'Programado' };
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86400000);
}

export function filterReservesForView(params: {
  reserves: ReserveRecord[];
  currency: 'ALL' | Currency;
  stateFilter: ReserveDisplayState;
  timeframe: ReserveTimeframeFilter;
  currentPeriod: string;
  search: string;
  cardMap: Map<string, CreditCard>;
}): ReserveRecord[] {
  const { reserves, currency, stateFilter, timeframe, currentPeriod, search, cardMap } = params;
  const nextPeriod = shiftPeriod(currentPeriod, 1);
  const currentYear = currentPeriod.slice(0, 4);
  const q = search.trim().toLowerCase();

  return [...reserves]
    .filter((r) => {
      if (currency !== 'ALL' && r.currency !== currency) return false;
      if (timeframe === 'this_month' && !r.targetDate.startsWith(currentPeriod)) return false;
      if (timeframe === 'next_month' && !r.targetDate.startsWith(nextPeriod)) return false;
      if (timeframe === 'this_year' && !r.targetDate.startsWith(currentYear)) return false;

      if (stateFilter !== 'all') {
        const badge = getReserveDisplayBadge(r);
        if (badge.key !== stateFilter) return false;
      }

      if (!q) return true;
      const card = cardMap.get(r.cardId);
      const hay = [
        r.name,
        r.notes,
        r.status,
        r.currency,
        card?.name ?? '',
        card?.bank ?? '',
        card?.lastFour ?? '',
        formatReserveSlashDate(r.targetDate),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    })
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate) || b.targetAmountMinor - a.targetAmountMinor);
}

export function computeReservePlanSummary(params: {
  reserves: ReserveRecord[];
  currency: Currency;
  timeframe: ReserveTimeframeFilter;
  currentPeriod: string;
}): ReservePlanSummary {
  const { reserves, currency, timeframe, currentPeriod } = params;
  const scoped = filterReservesForView({
    reserves,
    currency,
    stateFilter: 'all',
    timeframe,
    currentPeriod,
    search: '',
    cardMap: new Map(),
  }).filter((r) => r.status !== 'Cerrada');

  let plannedMinor = 0;
  let reservedMinor = 0;
  let coveredCount = 0;

  for (const r of scoped) {
    const target = Math.max(0, Math.round(r.targetAmountMinor));
    const acc = Math.max(0, Math.round(r.accumulatedAmountMinor));
    plannedMinor += target;
    reservedMinor += Math.min(acc, target > 0 ? acc : 0);
    if (isReserveCovered(r)) coveredCount += 1;
  }

  const pendingMinor = Math.max(0, plannedMinor - reservedMinor);
  const completionPercent =
    plannedMinor > 0 ? Math.min(100, Math.round((reservedMinor / plannedMinor) * 100)) : 0;

  return {
    currency,
    plannedMinor,
    reservedMinor,
    pendingMinor,
    completionPercent,
    coveredCount,
    totalCount: scoped.length,
  };
}

export function computeReservasKpis(params: {
  reserves: ReserveRecord[];
  currency: Currency;
  availableMinor: number;
  todayIso?: string;
}): ReservasKpiSummary {
  const { reserves, currency, availableMinor, todayIso = getTodayIso() } = params;
  const scoped = reserves.filter((r) => r.currency === currency && r.status !== 'Cerrada');

  let totalReservedMinor = 0;
  let plannedTotalMinor = 0;
  let coveredCount = 0;

  for (const r of scoped) {
    totalReservedMinor += Math.max(0, Math.round(r.accumulatedAmountMinor));
    plannedTotalMinor += Math.max(0, Math.round(r.targetAmountMinor));
    if (isReserveCovered(r)) coveredCount += 1;
  }

  const overallCoveragePercent =
    plannedTotalMinor > 0
      ? Math.min(100, Math.round((totalReservedMinor / plannedTotalMinor) * 100))
      : 0;

  const upcoming = [...scoped]
    .filter((r) => r.targetDate >= todayIso)
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
  const fallback = [...scoped].sort((a, b) => a.targetDate.localeCompare(b.targetDate));
  const nextTarget = upcoming[0] ?? fallback[0] ?? null;

  const nextPayment = nextTarget
    ? (() => {
        const diff = daysBetweenIso(todayIso, nextTarget.targetDate);
        const daysUntil = Math.max(0, diff);
        const label =
          diff < 0
            ? `Vencida (${Math.abs(diff)} d)`
            : diff === 0
              ? 'Hoy'
              : diff === 1
                ? 'Mañana'
                : `En ${diff} días`;
        return {
          reserveId: nextTarget.id,
          name: nextTarget.name,
          date: nextTarget.targetDate,
          formattedDate: formatReserveSlashDate(nextTarget.targetDate),
          daysUntil,
          label,
        };
      })()
    : null;

  return {
    currency,
    totalReservedMinor,
    plannedTotalMinor,
    overallCoveragePercent,
    coveredCount,
    totalCount: scoped.length,
    nextPayment,
    availableMinor,
  };
}

export function buildReserveCalendarDays(params: {
  period: string;
  reserves: ReserveRecord[];
  currency: Currency;
}): CalendarReserveDayItem[] {
  const { period, reserves, currency } = params;
  const [y, m] = period.split('-').map(Number);
  if (!y || !m) return [];

  const byDate = new Map<string, ReserveRecord[]>();
  for (const r of reserves) {
    if (r.currency !== currency || r.status === 'Cerrada') continue;
    const list = byDate.get(r.targetDate) ?? [];
    list.push(r);
    byDate.set(r.targetDate, list);
  }

  const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0=Dom
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();

  const items: CalendarReserveDayItem[] = [];

  for (let i = firstWeekday - 1; i >= 0; i -= 1) {
    items.push({
      day: prevMonthDays - i,
      isoDate: '',
      isCurrentMonth: false,
      reserves: [],
      allCovered: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d += 1) {
    const isoDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayReserves = byDate.get(isoDate) ?? [];
    const allCovered = dayReserves.length > 0 && dayReserves.every(isReserveCovered);
    items.push({
      day: d,
      isoDate,
      isCurrentMonth: true,
      reserves: dayReserves,
      allCovered,
    });
  }

  const remainder = items.length % 7;
  if (remainder > 0) {
    const needed = 7 - remainder;
    for (let d = 1; d <= needed; d += 1) {
      items.push({
        day: d,
        isoDate: '',
        isCurrentMonth: false,
        reserves: [],
        allCovered: false,
      });
    }
  }

  return items;
}

export function buildReservesCsv(
  reserves: ReserveRecord[],
  cardMap: Map<string, CreditCard>,
): string {
  const escape = (val: string) => {
    const clean = val.replace(/"/g, '""');
    return /[",\n\r]/.test(clean) ? `"${clean}"` : clean;
  };
  const header = ['Fecha Objetivo', 'Nombre', 'Tarjeta', 'Meta', 'Acumulado', 'Pendiente', 'Moneda', 'Estado', 'Notas'];
  const rows = reserves.map((r) => {
    const card = cardMap.get(r.cardId);
    const pending = Math.max(0, r.targetAmountMinor - r.accumulatedAmountMinor);
    const badge = getReserveDisplayBadge(r);
    return [
      formatReserveSlashDate(r.targetDate),
      escape(r.name),
      escape(card ? `${card.name} ****${card.lastFour}` : ''),
      (r.targetAmountMinor / 100).toFixed(2),
      (r.accumulatedAmountMinor / 100).toFixed(2),
      (pending / 100).toFixed(2),
      r.currency,
      badge.label,
      escape(r.notes || ''),
    ];
  });
  return `\uFEFF${[header.join(','), ...rows.map((r) => r.join(','))].join('\n')}`;
}
