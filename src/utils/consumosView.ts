import type { CreditCard, Currency, ExpenseCategory } from '../types/finance';
import type { LedgerTransaction, UnifiedLedgerEntry } from '../types/transaction';
import { calculateCardAvailabilityMinor } from './calculations';
import { shiftPeriod } from './finance';

export const CATEGORY_CHART_COLORS: Record<string, string> = {
  Alimentación: '#1D63DC',
  Combustible: '#F59E0B',
  Transporte: '#16A34A',
  Salud: '#F43F5E',
  'Compras personales': '#7C3AED',
  Tecnología: '#4F46E5',
  Servicios: '#0891B2',
  Entretenimiento: '#EC4899',
  Educación: '#0EA5E9',
  Otros: '#94A3B8',
};

export const FALLBACK_SLICE_COLORS = [
  '#1D63DC',
  '#F59E0B',
  '#16A34A',
  '#F43F5E',
  '#7C3AED',
  '#94A3B8',
];

export interface ConsumosKpiSummary {
  currency: Currency;
  period: string;
  totalCurrentMinor: number;
  totalPreviousMinor: number;
  momDeltaPercent: number | null;
  topCategory: {
    category: string;
    amountMinor: number;
    sharePercent: number;
  } | null;
  topCard: {
    cardId: string;
    cardName: string;
    amountMinor: number;
    sharePercent: number;
  } | null;
  dailyAverageMinor: number;
  daysInMonth: number;
  chargeCount: number;
}

export interface CategoryDistributionItem {
  category: string;
  amountMinor: number;
  sharePercent: number;
  color: string;
}

export function getDaysInPeriod(period: string): number {
  const [yStr, mStr] = period.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return 30;
  }
  return new Date(year, month, 0).getDate();
}

function isMonthlyChargeTransaction(tx: LedgerTransaction, currency: Currency, period: string): boolean {
  return (
    tx.currency === currency &&
    tx.status !== 'Revertido' &&
    tx.direction === 'charge' &&
    tx.date.startsWith(period)
  );
}

/**
 * Computes the 4 top KPI cards for the Consumos screen, strictly isolated by currency.
 */
export function computeConsumosKpisMinor(params: {
  transactions: LedgerTransaction[];
  cards: CreditCard[];
  currency: Currency;
  period: string;
}): ConsumosKpiSummary {
  const { transactions, cards, currency, period } = params;
  const previousPeriod = shiftPeriod(period, -1);
  const cardMap = new Map(cards.map((c) => [c.id, c]));

  let totalCurrentMinor = 0;
  let totalPreviousMinor = 0;
  let chargeCount = 0;
  const byCategory = new Map<string, number>();
  const byCard = new Map<string, number>();

  for (const tx of transactions) {
    if (isMonthlyChargeTransaction(tx, currency, period)) {
      const amt = Math.max(0, Math.round(tx.amountMinor));
      totalCurrentMinor += amt;
      chargeCount += 1;
      byCategory.set(tx.category, (byCategory.get(tx.category) ?? 0) + amt);
      byCard.set(tx.cardId, (byCard.get(tx.cardId) ?? 0) + amt);
    } else if (isMonthlyChargeTransaction(tx, currency, previousPeriod)) {
      totalPreviousMinor += Math.max(0, Math.round(tx.amountMinor));
    }
  }

  const momDeltaPercent =
    totalPreviousMinor > 0
      ? Math.round(((totalCurrentMinor - totalPreviousMinor) / totalPreviousMinor) * 1000) / 10
      : null;

  let topCategory: ConsumosKpiSummary['topCategory'] = null;
  if (byCategory.size > 0 && totalCurrentMinor > 0) {
    const sortedCats = Array.from(byCategory.entries()).sort((a, b) => b[1] - a[1]);
    const [category, amountMinor] = sortedCats[0];
    topCategory = {
      category,
      amountMinor,
      sharePercent: Math.round((amountMinor / totalCurrentMinor) * 1000) / 10,
    };
  }

  let topCard: ConsumosKpiSummary['topCard'] = null;
  if (byCard.size > 0 && totalCurrentMinor > 0) {
    const sortedCards = Array.from(byCard.entries()).sort((a, b) => b[1] - a[1]);
    const [cardId, amountMinor] = sortedCards[0];
    const card = cardMap.get(cardId);
    topCard = {
      cardId,
      cardName: card ? card.name : 'Tarjeta',
      amountMinor,
      sharePercent: Math.round((amountMinor / totalCurrentMinor) * 1000) / 10,
    };
  }

  const daysInMonth = getDaysInPeriod(period);
  const dailyAverageMinor = Math.round(totalCurrentMinor / daysInMonth);

  return {
    currency,
    period,
    totalCurrentMinor,
    totalPreviousMinor,
    momDeltaPercent,
    topCategory,
    topCard,
    dailyAverageMinor,
    daysInMonth,
    chargeCount,
  };
}

/**
 * Aggregates monthly posted/pending charge transactions by category for the Donut chart.
 * Caps visible slices at `maxSlices` (default 6), grouping any remainder into 'Otros'.
 */
export function buildCategoryDistribution(params: {
  transactions: LedgerTransaction[];
  currency: Currency;
  period: string;
  maxSlices?: number;
}): { items: CategoryDistributionItem[]; totalMinor: number } {
  const { transactions, currency, period, maxSlices = 6 } = params;
  const totals = new Map<string, number>();
  let totalMinor = 0;

  for (const tx of transactions) {
    if (!isMonthlyChargeTransaction(tx, currency, period)) continue;
    const amt = Math.max(0, Math.round(tx.amountMinor));
    totalMinor += amt;
    totals.set(tx.category, (totals.get(tx.category) ?? 0) + amt);
  }

  if (totalMinor === 0) {
    return { items: [], totalMinor: 0 };
  }

  const sorted = Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
  const primary: [string, number][] = [];
  let othersOverflow = 0;

  for (const [cat, amount] of sorted) {
    if (cat === 'Otros') {
      othersOverflow += amount;
      continue;
    }
    if (primary.length < Math.max(1, maxSlices - 1)) {
      primary.push([cat, amount]);
    } else {
      othersOverflow += amount;
    }
  }

  if (othersOverflow > 0) {
    primary.push(['Otros', othersOverflow]);
  }

  const items: CategoryDistributionItem[] = primary.map(([category, amountMinor], idx) => ({
    category,
    amountMinor,
    sharePercent: Math.round((amountMinor / totalMinor) * 1000) / 10,
    color:
      CATEGORY_CHART_COLORS[category] ||
      FALLBACK_SLICE_COLORS[idx % FALLBACK_SLICE_COLORS.length],
  }));

  return { items, totalMinor };
}

export interface ConsumosHistoryFilter {
  tab: 'all' | 'installments' | 'pending';
  search: string;
  cardId: string;
  category: string;
  type: string;
  status: string;
  currency: 'ALL' | Currency;
  period: string; // 'ALL' or 'YYYY-MM'
  includePayments?: boolean;
}

export function filterConsumosHistory(
  entries: UnifiedLedgerEntry[],
  filter: ConsumosHistoryFilter,
): UnifiedLedgerEntry[] {
  const q = filter.search.trim().toLowerCase();

  return entries.filter((entry) => {
    if (!filter.includePayments && entry.kind === 'payment') return false;
    if (filter.currency !== 'ALL' && entry.currency !== filter.currency) return false;
    if (filter.period !== 'ALL' && !entry.date.startsWith(filter.period)) return false;
    if (filter.tab === 'installments' && !(entry.kind === 'transaction' && entry.installmentCount > 1)) {
      return false;
    }
    if (filter.tab === 'pending' && entry.status !== 'Pendiente') {
      return false;
    }
    if (filter.cardId !== 'ALL' && entry.cardId !== filter.cardId) return false;
    if (filter.category !== 'ALL' && entry.category !== filter.category) return false;
    if (filter.type !== 'ALL' && entry.typeLabel !== filter.type) return false;
    if (filter.status !== 'ALL' && entry.status !== filter.status) return false;

    if (q) {
      const haystack = `${entry.merchant} ${entry.description} ${entry.category} ${entry.typeLabel} ${entry.status}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

export interface PaginationResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startItem: number;
  endItem: number;
}

export function paginateItems<T>(items: T[], requestedPage: number, pageSize = 5): PaginationResult<T> {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const page = Math.min(totalPages, Math.max(1, Math.floor(requestedPage)));
  const startIndex = (page - 1) * safeSize;
  const sliced = items.slice(startIndex, startIndex + safeSize);

  return {
    items: sliced,
    page,
    pageSize: safeSize,
    totalItems,
    totalPages,
    startItem: totalItems === 0 ? 0 : startIndex + 1,
    endItem: Math.min(totalItems, startIndex + safeSize),
  };
}

export function buildVisiblePageNumbers(
  currentPage: number,
  totalPages: number,
): (number | 'ellipsis')[] {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push('ellipsis');
  for (let i = start; i <= end; i += 1) {
    pages.push(i);
  }
  if (end < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

export interface ProjectedCardImpact {
  limitMinor: number;
  currentBalanceMinor: number;
  projectedBalanceMinor: number;
  currentUtilizationPercent: number;
  projectedUtilizationPercent: number;
  projectedAvailableMinor: number;
  deltaMinor: number;
  exceedsLimit: boolean;
}

/**
 * Computes real-time projected balance & utilization for dynamic form previews.
 * Pass positive deltaMinor for charges and negative deltaMinor for credits/payments.
 */
export function projectCardUtilizationAfterChangeMinor(params: {
  limitMinor: number;
  currentBalanceMinor: number;
  deltaMinor: number;
}): ProjectedCardImpact {
  const limitMinor = Math.max(0, Math.round(params.limitMinor));
  const currentBalanceMinor = Math.round(params.currentBalanceMinor);
  const deltaMinor = Math.round(params.deltaMinor);
  const projectedBalanceMinor = Math.max(0, currentBalanceMinor + deltaMinor);

  const currentStats = calculateCardAvailabilityMinor(limitMinor, currentBalanceMinor);
  const projectedStats = calculateCardAvailabilityMinor(limitMinor, projectedBalanceMinor);

  return {
    limitMinor,
    currentBalanceMinor,
    projectedBalanceMinor,
    currentUtilizationPercent: currentStats.utilizationPercent,
    projectedUtilizationPercent: projectedStats.utilizationPercent,
    projectedAvailableMinor: projectedStats.availableMinor,
    deltaMinor,
    exceedsLimit: limitMinor > 0 && projectedBalanceMinor > limitMinor,
  };
}

export function formatConsumoCompactMoney(minor: number, currency: Currency): string {
  const rounded = Math.round(minor);
  const absMajor = Math.abs(rounded) / 100;
  const hasCents = Math.abs(rounded) % 100 !== 0;
  const prefix = currency === 'DOP' ? 'RD$' : 'US$';
  const formatted = new Intl.NumberFormat('es-DO', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(absMajor);
  return rounded < 0 ? `-${prefix} ${formatted}` : `${prefix} ${formatted}`;
}

export function formatShortSlashDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function getShortCategoryLabel(category: ExpenseCategory | string): string {
  if (category === 'Compras personales') return 'Compras';
  return category;
}
