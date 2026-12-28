import type { CreditCard, Currency } from '../types/finance';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import { computeCardLedgerBalanceMinor } from './ledger';
import { formatConsumoCompactMoney } from './consumosView';
import { formatPeriodLabel, getTodayIso, shiftPeriod } from './finance';

const SPANISH_MONTHS = [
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

export interface PagosKpiSummary {
  currency: Currency;
  period: string;
  totalPaidCurrentMinor: number;
  totalPaidPreviousMinor: number;
  momDeltaPercent: number | null;
  paidCount: number;
  pendingBalanceMinor: number;
  nextDue: {
    cardId: string;
    cardName: string;
    dueDate: string;
    formattedDate: string;
  } | null;
  estimatedInterestSavingsMinor: number;
}

export interface MonthlyPaymentBarItem {
  period: string;
  monthLabel: string;
  amountMinor: number;
  amountMajor: number;
  formattedValue: string;
}

export interface PagosHistoryFilter {
  currency: 'ALL' | Currency;
  period: string; // 'ALL' or 'YYYY-MM'
  cardId: string;
  method: string;
  status: string;
  search: string;
}

function capitalize(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Formats YYYY-MM-DD as "10 de Enero, 2027" for the purple upcoming-due KPI card.
 */
export function formatLongSpanishDueDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const monthName = SPANISH_MONTHS[m - 1];
  if (!monthName) return isoDate;
  return `${d} de ${monthName}, ${y}`;
}

/**
 * Resolves the next upcoming payment due date >= todayIso for a card's recurring dueDay.
 */
export function getNextUpcomingDueDateForCard(dueDay: number, todayIso = getTodayIso()): string {
  const [yStr, mStr, dStr] = todayIso.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const safeDueDay = Math.max(1, Math.min(31, Math.round(dueDay)));

  const clampedThisMonth = Math.min(safeDueDay, new Date(year, month, 0).getDate());
  if (clampedThisMonth >= day) {
    return `${year}-${String(month).padStart(2, '0')}-${String(clampedThisMonth).padStart(2, '0')}`;
  }

  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const clampedNextMonth = Math.min(safeDueDay, new Date(nextYear, nextMonth, 0).getDate());
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(clampedNextMonth).padStart(2, '0')}`;
}

/**
 * Computes the 4 gradient KPI metrics for the Pagos screen, strictly separated by currency.
 * Estimated interest savings uses each card's real annualInterestRate (0 when rate is 0).
 */
export function computePagosKpisMinor(params: {
  cards: CreditCard[];
  transactions: LedgerTransaction[];
  ledgerPayments: LedgerPayment[];
  currency: Currency;
  period: string;
  todayIso?: string;
}): PagosKpiSummary {
  const { cards, transactions, ledgerPayments, currency, period, todayIso = getTodayIso() } = params;
  const previousPeriod = shiftPeriod(period, -1);
  const currencyCards = cards.filter((c) => c.currency === currency);
  const cardMap = new Map(cards.map((c) => [c.id, c]));

  let totalPaidCurrentMinor = 0;
  let totalPaidPreviousMinor = 0;
  let paidCount = 0;
  let estimatedInterestSavingsMinor = 0;

  for (const pay of ledgerPayments) {
    if (pay.currency !== currency || pay.status !== 'Contabilizado') continue;
    const amt = Math.max(0, Math.round(pay.amountMinor));
    if (pay.date.startsWith(period)) {
      totalPaidCurrentMinor += amt;
      paidCount += 1;
      const card = cardMap.get(pay.cardId);
      const apr = card && Number.isFinite(card.annualInterestRate) ? Math.max(0, card.annualInterestRate) : 0;
      if (apr > 0) {
        estimatedInterestSavingsMinor += Math.round(amt * (apr / 100 / 12));
      }
    } else if (pay.date.startsWith(previousPeriod)) {
      totalPaidPreviousMinor += amt;
    }
  }

  const momDeltaPercent =
    totalPaidPreviousMinor > 0
      ? Math.round(((totalPaidCurrentMinor - totalPaidPreviousMinor) / totalPaidPreviousMinor) * 1000) / 10
      : null;

  let pendingBalanceMinor = 0;
  const dueCandidatesWithDebt: { cardId: string; cardName: string; dueDate: string }[] = [];
  const allDueCandidates: { cardId: string; cardName: string; dueDate: string }[] = [];

  for (const card of currencyCards) {
    const bal = computeCardLedgerBalanceMinor(card, transactions, ledgerPayments).postedBalanceMinor;
    pendingBalanceMinor += bal;

    if (card.status !== 'Cancelada') {
      const dueDate = getNextUpcomingDueDateForCard(card.dueDay, todayIso);
      const entry = { cardId: card.id, cardName: card.name, dueDate };
      allDueCandidates.push(entry);
      if (bal > 0) {
        dueCandidatesWithDebt.push(entry);
      }
    }
  }

  const chosenPool = dueCandidatesWithDebt.length > 0 ? dueCandidatesWithDebt : allDueCandidates;
  chosenPool.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const earliest = chosenPool[0] ?? null;

  return {
    currency,
    period,
    totalPaidCurrentMinor,
    totalPaidPreviousMinor,
    momDeltaPercent,
    paidCount,
    pendingBalanceMinor,
    nextDue: earliest
      ? {
          cardId: earliest.cardId,
          cardName: earliest.cardName,
          dueDate: earliest.dueDate,
          formattedDate: formatLongSpanishDueDate(earliest.dueDate),
        }
      : null,
    estimatedInterestSavingsMinor,
  };
}

/**
 * Builds monthly bar chart series of posted ('Contabilizado') payments for the given currency.
 */
export function buildMonthlyPaymentsBarSeries(params: {
  payments: LedgerPayment[];
  currency: Currency;
  currentPeriod: string;
  monthsCount?: number;
}): MonthlyPaymentBarItem[] {
  const { payments, currency, currentPeriod, monthsCount = 5 } = params;
  const safeCount = Math.max(1, Math.min(12, Math.floor(monthsCount)));

  return Array.from({ length: safeCount }, (_, i) =>
    shiftPeriod(currentPeriod, -(safeCount - 1 - i)),
  ).map((period) => {
    const amountMinor = payments
      .filter(
        (p) =>
          p.currency === currency &&
          p.status === 'Contabilizado' &&
          p.date.startsWith(period),
      )
      .reduce((sum, p) => sum + Math.max(0, Math.round(p.amountMinor)), 0);

    const monthLabel = capitalize(formatPeriodLabel(period).slice(0, 3));
    return {
      period,
      monthLabel,
      amountMinor,
      amountMajor: Number((amountMinor / 100).toFixed(2)),
      formattedValue: formatConsumoCompactMoney(amountMinor, currency),
    };
  });
}

/**
 * Filters and sorts payment history newest first.
 */
export function filterPagosHistory(
  payments: LedgerPayment[],
  filter: PagosHistoryFilter,
  cardMap: Map<string, CreditCard>,
): LedgerPayment[] {
  const q = filter.search.trim().toLowerCase();

  return [...payments]
    .filter((p) => {
      if (filter.currency !== 'ALL' && p.currency !== filter.currency) return false;
      if (filter.period !== 'ALL' && !p.date.startsWith(filter.period)) return false;
      if (filter.cardId !== 'ALL' && p.cardId !== filter.cardId) return false;
      if (filter.method !== 'ALL' && p.method !== filter.method) return false;
      if (filter.status !== 'ALL' && p.status !== filter.status) return false;

      if (q) {
        const card = cardMap.get(p.cardId);
        const haystack = [
          card?.name ?? '',
          card?.bank ?? '',
          card?.lastFour ?? '',
          p.method,
          p.sourceAccount,
          p.reference,
          p.notes,
          p.status,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function getShortPaymentMethodLabel(method: string): string {
  const m = method.trim();
  switch (m) {
    case 'Transferencia bancaria':
      return 'Transferencia';
    case 'Pago desde cuenta corriente':
      return 'Cuenta Corr.';
    case 'Pago desde cuenta de ahorros':
      return 'Ahorros';
    case 'Débito automático':
      return 'Débito Aut.';
    case 'Depósito en sucursal':
      return 'Depósito';
    case 'Pago en línea / App bancaria':
      return 'Pago en Línea';
    default:
      return m.length > 16 ? `${m.slice(0, 14)}…` : m;
  }
}

export function formatPaymentAxisTick(majorValue: number, currency: Currency): string {
  const prefix = currency === 'DOP' ? 'RD$' : 'US$';
  if (majorValue === 0) return `${prefix} 0`;
  if (majorValue >= 1000) {
    const k = majorValue / 1000;
    const formatted = Number.isInteger(k) ? String(k) : k.toFixed(1);
    return `${prefix} ${formatted}K`;
  }
  return `${prefix} ${Math.round(majorValue)}`;
}
