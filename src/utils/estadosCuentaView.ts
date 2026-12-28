import type { CreditCard, Currency } from '../types/finance';
import type {
  ReconciliationStatus,
  StatementCycleCalculationMinor,
  StatementRecord,
} from '../types/statement';
import { toMinorUnits } from './calculations';
import { formatConsumoCompactMoney } from './consumosView';

const SPANISH_MONTHS_ABBR = [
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

export type StatementDisplayStatus =
  | 'reconciled'
  | 'in_review'
  | 'difference'
  | 'pending'
  | 'unregistered';

export interface StatementReviewItem {
  id: string;
  kind: 'unidentified' | 'pending_tx' | 'pending_payment';
  title: string;
  amountMinor: number;
  currency: Currency;
  date: string;
  direction: 'charge' | 'credit';
  sourceId: string;
}

export interface StatementUtilizationMetrics {
  limitMinor: number;
  usedMinor: number;
  availableMinor: number;
  percent: number;
}

/**
 * Formats "2026-12" as "Dic. 2026" matching the reference mockup.
 */
export function formatShortMonthYearLabel(period: string): string {
  if (!/^\d{4}-\d{2}$/.test(period)) return period;
  const [y, m] = period.split('-').map(Number);
  const abbr = SPANISH_MONTHS_ABBR[m - 1];
  return abbr ? `${abbr} ${y}` : period;
}

/**
 * Formats "2026-12-26" as "26/12/2026".
 */
export function formatSlashDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function formatFileSizeCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatSignedCompactMoney(minor: number, currency: Currency): string {
  if (minor === 0) return formatConsumoCompactMoney(0, currency);
  const abs = formatConsumoCompactMoney(Math.abs(minor), currency);
  return minor < 0 ? `-${abs}` : `+${abs}`;
}

export function computeStatementUtilization(
  card: CreditCard,
  balanceMinor: number,
): StatementUtilizationMetrics {
  const limitMinor =
    typeof card.creditLimitMinor === 'number'
      ? Math.max(0, Math.round(card.creditLimitMinor))
      : Math.max(0, toMinorUnits(card.creditLimit));
  const usedMinor = Math.max(0, Math.round(balanceMinor));
  const availableMinor = Math.max(0, limitMinor - usedMinor);
  const percent = limitMinor > 0 ? Math.min(100, Math.round((usedMinor / limitMinor) * 100)) : 0;

  return {
    limitMinor,
    usedMinor,
    availableMinor,
    percent,
  };
}

export function getStatementDisplayStatus(
  statement: StatementRecord | null,
  differenceMinor: number | null,
): StatementDisplayStatus {
  if (!statement) return 'unregistered';
  if (statement.reconciliationStatus === 'reconciled') return 'reconciled';
  if (statement.reconciliationStatus === 'in_review') return 'in_review';
  if (differenceMinor !== null && differenceMinor !== 0) return 'difference';
  return 'pending';
}

export function buildStatementReviewItems(
  cycle: StatementCycleCalculationMinor,
  currency: Currency,
): StatementReviewItem[] {
  const items: StatementReviewItem[] = [];

  if (cycle.statement) {
    for (const u of cycle.statement.unidentifiedItems) {
      if (u.status === 'resolved') continue;
      items.push({
        id: `unid_${u.id}`,
        kind: 'unidentified',
        title: u.description,
        amountMinor: u.amountMinor,
        currency,
        date: u.date,
        direction: u.direction,
        sourceId: u.id,
      });
    }
  }

  for (const tx of cycle.classified.pendingTransactions) {
    items.push({
      id: `ptx_${tx.id}`,
      kind: 'pending_tx',
      title: tx.merchant,
      amountMinor: tx.amountMinor,
      currency: tx.currency,
      date: tx.date,
      direction: tx.direction,
      sourceId: tx.id,
    });
  }

  for (const pay of cycle.classified.pendingPayments) {
    items.push({
      id: `ppay_${pay.id}`,
      kind: 'pending_payment',
      title: pay.reference ? `Pago con referencia #${pay.reference}` : `Pago · ${pay.method}`,
      amountMinor: pay.amountMinor,
      currency: pay.currency,
      date: pay.date,
      direction: 'credit',
      sourceId: pay.id,
    });
  }

  return items.sort((a, b) => a.date.localeCompare(b.date));
}

export function filterStatementHistoryRecords(params: {
  statements: StatementRecord[];
  cardMap: Map<string, CreditCard>;
  cardId: string;
  status: 'all' | ReconciliationStatus;
  currency: 'all' | Currency;
  search: string;
}): StatementRecord[] {
  const { statements, cardMap, cardId, status, currency, search } = params;
  const q = search.trim().toLowerCase();

  return [...statements]
    .sort((a, b) => b.period.localeCompare(a.period) || b.cutoffDate.localeCompare(a.cutoffDate))
    .filter((stmt) => {
      if (cardId !== 'all' && stmt.cardId !== cardId) return false;
      if (status !== 'all' && stmt.reconciliationStatus !== status) return false;
      if (currency !== 'all' && stmt.currency !== currency) return false;
      if (!q) return true;
      const c = cardMap.get(stmt.cardId);
      const hay = [
        c?.name ?? '',
        c?.bank ?? '',
        c?.lastFour ?? '',
        stmt.period,
        formatShortMonthYearLabel(stmt.period),
        stmt.notes,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
}
