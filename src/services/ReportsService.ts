import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { CreditCard } from '../types/finance';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import { resolveFilterDateBounds, type ReportFilterState } from '../utils/analytics';
import { mapPaymentRowToModel, mapTransactionRowToModel } from './TransactionService';

export const REPORT_PAGE_SIZE = 20;

export type ReportCursor = number;

export interface PaginatedQueryResult<T> {
  items: T[];
  lastCursor: ReportCursor | null;
  hasMore: boolean;
  source: 'supabase-paginated' | 'memory-fallback';
}

export interface ServerCurrencyAggregateResult {
  chargesCount: number;
  chargesMinor: number;
  creditsCount: number;
  creditsMinor: number;
  paymentsCount: number;
  paymentsMinor: number;
  receivedIncomesCount: number;
  receivedIncomesMinor: number;
  source: 'supabase-aggregate' | 'memory-fallback';
}

export async function fetchPaginatedTransactions(params: {
  userId: string;
  filters: ReportFilterState;
  cards: CreditCard[];
  pageSize?: number;
  cursor?: ReportCursor | null;
}): Promise<PaginatedQueryResult<LedgerTransaction>> {
  if (!isSupabaseConfigured) {
    return { items: [], lastCursor: null, hasMore: false, source: 'memory-fallback' };
  }

  const pageSize = params.pageSize ?? REPORT_PAGE_SIZE;
  const offset = typeof params.cursor === 'number' && params.cursor >= 0 ? params.cursor : 0;

  try {
    let q = supabase
      .from('transactions')
      .select('*')
      .eq('owner_id', params.userId)
      .eq('currency', params.filters.currency);

    if (params.filters.cardId !== 'ALL') {
      q = q.eq('card_id', params.filters.cardId);
    }
    if (params.filters.category !== 'ALL') {
      q = q.eq('category', params.filters.category);
    }
    if (params.filters.movementType !== 'ALL' && params.filters.movementType !== 'Pago') {
      q = q.eq('type', params.filters.movementType);
    }
    if (params.filters.statusFilter !== 'ALL') {
      q = q.eq('status', params.filters.statusFilter);
    }

    const { startDate, endDate } = resolveFilterDateBounds(params.filters);
    if (startDate) q = q.gte('date', startDate);
    if (endDate) q = q.lte('date', endDate);

    if (params.filters.bank !== 'ALL') {
      const bankCardIds = params.cards
        .filter((c) => c.bank.toLowerCase() === params.filters.bank.toLowerCase())
        .map((c) => c.id);
      if (bankCardIds.length === 0) {
        return { items: [], lastCursor: null, hasMore: false, source: 'supabase-paginated' };
      }
      q = q.in('card_id', bankCardIds);
    }

    const { data, error } = await q
      .order('date', { ascending: false })
      .range(offset, offset + pageSize);

    if (error) throw error;

    const rows = data ?? [];
    const hasMore = rows.length > pageSize;
    const sliced = hasMore ? rows.slice(0, pageSize) : rows;
    const items = sliced.map((r) => mapTransactionRowToModel(String(r.id), r as Record<string, unknown>));

    return {
      items,
      lastCursor: hasMore ? offset + pageSize : null,
      hasMore,
      source: 'supabase-paginated',
    };
  } catch {
    return { items: [], lastCursor: null, hasMore: false, source: 'memory-fallback' };
  }
}

export async function fetchPaginatedPayments(params: {
  userId: string;
  filters: ReportFilterState;
  cards: CreditCard[];
  pageSize?: number;
  cursor?: ReportCursor | null;
}): Promise<PaginatedQueryResult<LedgerPayment>> {
  if (!isSupabaseConfigured) {
    return { items: [], lastCursor: null, hasMore: false, source: 'memory-fallback' };
  }

  const pageSize = params.pageSize ?? REPORT_PAGE_SIZE;
  const offset = typeof params.cursor === 'number' && params.cursor >= 0 ? params.cursor : 0;

  try {
    let q = supabase
      .from('payments')
      .select('*')
      .eq('owner_id', params.userId)
      .eq('currency', params.filters.currency);

    if (params.filters.cardId !== 'ALL') {
      q = q.eq('card_id', params.filters.cardId);
    }
    if (params.filters.statusFilter !== 'ALL') {
      q = q.eq('status', params.filters.statusFilter);
    }

    const { startDate, endDate } = resolveFilterDateBounds(params.filters);
    if (startDate) q = q.gte('date', startDate);
    if (endDate) q = q.lte('date', endDate);

    if (params.filters.bank !== 'ALL') {
      const bankCardIds = params.cards
        .filter((c) => c.bank.toLowerCase() === params.filters.bank.toLowerCase())
        .map((c) => c.id);
      if (bankCardIds.length === 0) {
        return { items: [], lastCursor: null, hasMore: false, source: 'supabase-paginated' };
      }
      q = q.in('card_id', bankCardIds);
    }

    const { data, error } = await q
      .order('date', { ascending: false })
      .range(offset, offset + pageSize);

    if (error) throw error;

    const rows = data ?? [];
    const hasMore = rows.length > pageSize;
    const sliced = hasMore ? rows.slice(0, pageSize) : rows;
    const items = sliced.map((r) => mapPaymentRowToModel(String(r.id), r as Record<string, unknown>));

    return {
      items,
      lastCursor: hasMore ? offset + pageSize : null,
      hasMore,
      source: 'supabase-paginated',
    };
  } catch {
    return { items: [], lastCursor: null, hasMore: false, source: 'memory-fallback' };
  }
}

export async function fetchServerReportAggregates(params: {
  userId: string;
  filters: ReportFilterState;
}): Promise<ServerCurrencyAggregateResult | null> {
  if (!isSupabaseConfigured) return null;
  const { startDate, endDate } = resolveFilterDateBounds(params.filters);

  try {
    let txQ = supabase
      .from('transactions')
      .select('direction, amount_minor')
      .eq('owner_id', params.userId)
      .eq('currency', params.filters.currency)
      .eq('status', 'Contabilizado');
    let payQ = supabase
      .from('payments')
      .select('amount_minor')
      .eq('owner_id', params.userId)
      .eq('currency', params.filters.currency)
      .eq('status', 'Contabilizado');
    let incQ = supabase
      .from('incomes')
      .select('amount_minor')
      .eq('owner_id', params.userId)
      .eq('currency', params.filters.currency)
      .eq('status', 'Recibido');

    if (params.filters.cardId !== 'ALL') {
      txQ = txQ.eq('card_id', params.filters.cardId);
      payQ = payQ.eq('card_id', params.filters.cardId);
    }
    if (startDate) {
      txQ = txQ.gte('date', startDate);
      payQ = payQ.gte('date', startDate);
      incQ = incQ.gte('date', startDate);
    }
    if (endDate) {
      txQ = txQ.lte('date', endDate);
      payQ = payQ.lte('date', endDate);
      incQ = incQ.lte('date', endDate);
    }

    const [txRes, payRes, incRes] = await Promise.all([txQ, payQ, incQ]);
    if (txRes.error || payRes.error || incRes.error) {
      return null;
    }

    let chargesCount = 0;
    let chargesMinor = 0;
    let creditsCount = 0;
    let creditsMinor = 0;
    for (const row of txRes.data ?? []) {
      const amt = Math.round(Number(row.amount_minor ?? 0));
      if (row.direction === 'credit') {
        creditsCount++;
        creditsMinor += amt;
      } else {
        chargesCount++;
        chargesMinor += amt;
      }
    }

    const payments = payRes.data ?? [];
    const paymentsMinor = payments.reduce((sum, r) => sum + Math.round(Number(r.amount_minor ?? 0)), 0);

    const incomes = incRes.data ?? [];
    const receivedIncomesMinor = incomes.reduce(
      (sum, r) => sum + Math.round(Number(r.amount_minor ?? 0)),
      0,
    );

    return {
      chargesCount,
      chargesMinor,
      creditsCount,
      creditsMinor,
      paymentsCount: payments.length,
      paymentsMinor,
      receivedIncomesCount: incomes.length,
      receivedIncomesMinor,
      source: 'supabase-aggregate',
    };
  } catch {
    return null;
  }
}
