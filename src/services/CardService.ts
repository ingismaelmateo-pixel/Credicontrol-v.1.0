import {
  assertSupabaseConfigured,
  handleSupabaseError,
  isSupabaseConfigured,
  OperationType,
  supabase,
  type Unsubscribe,
} from '../lib/supabase';
import type {
  CardBalanceAdjustment,
  CardStatus,
  CreditCard,
  Currency,
} from '../types/finance';
import { fromMinorUnits, toMinorUnits } from '../utils/calculations';
import { generateSafeId } from '../utils/finance';
import { deleteStatementPdf } from './StatementService';
import { deleteTransactionReceiptFile } from './TransactionService';

type RawCardData = Record<string, unknown>;

export function mapCardRowToModel(id: string, raw: RawCardData): CreditCard {
  const creditLimitMinor =
    raw.credit_limit_minor !== undefined
      ? Math.round(Number(raw.credit_limit_minor ?? 0))
      : raw.amountUnit === 'minor'
        ? Math.round(Number(raw.creditLimit ?? 0))
        : toMinorUnits(Number(raw.creditLimit ?? 0));

  const openingBalanceMinor =
    raw.opening_balance_minor !== undefined
      ? Math.round(Number(raw.opening_balance_minor ?? 0))
      : raw.amountUnit === 'minor'
        ? Math.round(Number(raw.openingBalance ?? 0))
        : toMinorUnits(Number(raw.openingBalance ?? 0));

  const digits = String(raw.last_four_digits ?? raw.lastFourDigits ?? raw.lastFour ?? '0000');
  const dueDay = Math.round(Number(raw.payment_due_day ?? raw.paymentDueDay ?? raw.dueDay ?? 1));
  const cutoffDay = Math.round(Number(raw.cutoff_day ?? raw.cutoffDay ?? 1));

  return {
    id,
    ownerId: String(raw.owner_id ?? raw.ownerId ?? ''),
    name: String(raw.name ?? ''),
    bank: String(raw.bank ?? ''),
    brand: (raw.brand as CreditCard['brand']) ?? 'Visa',
    lastFour: digits,
    lastFourDigits: digits,
    creditLimit: fromMinorUnits(creditLimitMinor),
    openingBalance: fromMinorUnits(openingBalanceMinor),
    creditLimitMinor,
    openingBalanceMinor,
    amountUnit: 'minor',
    cutoffDay,
    dueDay,
    paymentDueDay: dueDay,
    currency: (raw.currency as Currency) ?? 'DOP',
    annualInterestRate: Number(raw.annual_interest_rate ?? raw.annualInterestRate ?? 0),
    color: String(raw.color ?? '#0F172A'),
    status: (raw.status as CardStatus) ?? 'Activa',
    createdAt: raw.created_at ?? raw.createdAt,
    updatedAt: raw.updated_at ?? raw.updatedAt,
  };
}

// Legacy alias kept for minimal churn in callers/imports
export const mapFirestoreCardToModel = mapCardRowToModel;

export function buildCardDbRow(
  userId: string,
  card: Omit<CreditCard, 'ownerId' | 'createdAt' | 'updatedAt'>,
): Record<string, unknown> {
  const creditLimitMinor =
    typeof card.creditLimitMinor === 'number' && Number.isInteger(card.creditLimitMinor)
      ? card.creditLimitMinor
      : toMinorUnits(Number(card.creditLimit));

  const openingBalanceMinor =
    typeof card.openingBalanceMinor === 'number' && Number.isInteger(card.openingBalanceMinor)
      ? card.openingBalanceMinor
      : toMinorUnits(Number(card.openingBalance));

  const digits = (card.lastFourDigits || card.lastFour).trim();
  const paymentDueDay = Math.round(Number(card.paymentDueDay ?? card.dueDay));

  return {
    id: card.id,
    owner_id: userId,
    name: card.name.trim(),
    bank: card.bank.trim(),
    brand: card.brand,
    last_four_digits: digits,
    credit_limit_minor: creditLimitMinor,
    opening_balance_minor: openingBalanceMinor,
    currency: card.currency,
    cutoff_day: Math.round(Number(card.cutoffDay)),
    payment_due_day: paymentDueDay,
    annual_interest_rate: Number(card.annualInterestRate),
    color: card.color,
    status: card.status,
  };
}

export const buildCardFirestorePayload = buildCardDbRow;

export function subscribeToCards(
  userId: string,
  onData: (cards: CreditCard[]) => void,
): Unsubscribe {
  if (!isSupabaseConfigured) {
    onData([]);
    return () => {};
  }

  let active = true;
  const fetchCards = async () => {
    const { data, error } = await supabase
      .from('cards')
      .select('*')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (!active) return;
    if (error) {
      handleSupabaseError(error, OperationType.LIST, 'cards');
    }
    onData((data ?? []).map((row) => mapCardRowToModel(String(row.id), row as RawCardData)));
  };

  void fetchCards().catch((err) => console.warn('Error cargando tarjetas:', err));

  const channel = supabase
    .channel(`cards:${userId}:${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'cards', filter: `owner_id=eq.${userId}` },
      () => {
        void fetchCards().catch(() => {});
      },
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export async function createCard(
  userId: string,
  card: Omit<CreditCard, 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase.from('cards').insert(buildCardDbRow(userId, card));
  if (error) handleSupabaseError(error, OperationType.CREATE, `cards/${card.id}`);
}

export async function updateCard(
  userId: string,
  card: Omit<CreditCard, 'ownerId' | 'createdAt' | 'updatedAt'>,
  _createdAt?: unknown,
): Promise<void> {
  assertSupabaseConfigured();
  const row = buildCardDbRow(userId, card);
  delete row.id;
  delete row.owner_id;
  const { error } = await supabase
    .from('cards')
    .update(row)
    .eq('id', card.id)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.UPDATE, `cards/${card.id}`);
}

export async function updateCardStatus(
  userId: string,
  cardId: string,
  status: CardStatus,
): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('cards')
    .update({ status })
    .eq('id', cardId)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.UPDATE, `cards/${cardId}`);
}

export async function deleteCardWithHistory(userId: string, cardId: string): Promise<void> {
  assertSupabaseConfigured();
  try {
    // 1. Collect linked Storage paths & notification entity IDs before Postgres cascades
    const [txRes, payRes, stmtRes, reservesRes] = await Promise.all([
      supabase
        .from('transactions')
        .select('id, receipt')
        .eq('owner_id', userId)
        .eq('card_id', cardId),
      supabase
        .from('payments')
        .select('id, receipt')
        .eq('owner_id', userId)
        .eq('card_id', cardId),
      supabase
        .from('statement_records')
        .select('id, attachment')
        .eq('owner_id', userId)
        .eq('card_id', cardId),
      supabase
        .from('reserves')
        .select('id')
        .eq('owner_id', userId)
        .eq('card_id', cardId),
    ]);

    const receiptPaths: string[] = [];
    const pdfPaths: string[] = [];
    const matchedPaymentIds = new Set<string>();
    const matchedReserveIds = new Set<string>();

    for (const tx of txRes.data ?? []) {
      const receipt = tx.receipt as { storagePath?: unknown } | null;
      if (receipt && typeof receipt.storagePath === 'string' && receipt.storagePath) {
        receiptPaths.push(receipt.storagePath);
      }
    }
    for (const pay of payRes.data ?? []) {
      matchedPaymentIds.add(String(pay.id));
      const receipt = pay.receipt as { storagePath?: unknown } | null;
      if (receipt && typeof receipt.storagePath === 'string' && receipt.storagePath) {
        receiptPaths.push(receipt.storagePath);
      }
    }
    for (const stmt of stmtRes.data ?? []) {
      const attachment = stmt.attachment as { storagePath?: unknown } | null;
      if (attachment && typeof attachment.storagePath === 'string' && attachment.storagePath) {
        pdfPaths.push(attachment.storagePath);
      }
    }
    for (const res of reservesRes.data ?? []) {
      matchedReserveIds.add(String(res.id));
    }

    // 2. Clean up notifications pointing to this card, its payments, or its reserves
    const { data: notifRows } = await supabase
      .from('notifications')
      .select('id, entity_type, entity_id')
      .eq('owner_id', userId);
    const notifIdsToDelete = (notifRows ?? [])
      .filter((n) => {
        const type = String(n.entity_type ?? '');
        const eid = String(n.entity_id ?? '');
        return (
          (type === 'card' && eid === cardId) ||
          (type === 'reserve' && matchedReserveIds.has(eid)) ||
          (type === 'payment' && matchedPaymentIds.has(eid))
        );
      })
      .map((n) => String(n.id));

    if (notifIdsToDelete.length > 0) {
      await supabase
        .from('notifications')
        .delete()
        .eq('owner_id', userId)
        .in('id', notifIdsToDelete);
    }

    // 3. Delete the card row — Postgres ON DELETE CASCADE deletes adjustments, expenses,
    //    transactions + audit logs, payments, statements + audit logs, reserves + movements,
    //    and ON DELETE SET NULL unlinks general_expenses.
    const { error } = await supabase
      .from('cards')
      .delete()
      .eq('id', cardId)
      .eq('owner_id', userId);
    if (error) throw error;

    // 4. Best-effort cleanup of private Storage files
    await Promise.allSettled([
      ...receiptPaths.map((p) => deleteTransactionReceiptFile(p)),
      ...pdfPaths.map((p) => deleteStatementPdf(p)),
    ]);
  } catch (err) {
    handleSupabaseError(err, OperationType.DELETE, `cards/${cardId}`);
  }
}

export async function deleteCard(userId: string, cardId: string): Promise<void> {
  await deleteCardWithHistory(userId, cardId);
}

export async function recordCardBalanceAdjustment(
  userId: string,
  card: CreditCard,
  newOpeningBalanceMinor: number,
  reason: string,
): Promise<CardBalanceAdjustment> {
  assertSupabaseConfigured();
  const previousBalanceMinor =
    typeof card.openingBalanceMinor === 'number'
      ? Math.round(card.openingBalanceMinor)
      : toMinorUnits(card.openingBalance);
  const safeNewMinor = Math.round(newOpeningBalanceMinor);
  const deltaMinor = safeNewMinor - previousBalanceMinor;
  const adjustmentId = generateSafeId('adj');
  const trimmedReason = reason.trim();

  try {
    const { error: updErr } = await supabase
      .from('cards')
      .update({ opening_balance_minor: safeNewMinor })
      .eq('id', card.id)
      .eq('owner_id', userId);
    if (updErr) throw updErr;

    const { error: adjErr } = await supabase.from('card_balance_adjustments').insert({
      id: adjustmentId,
      owner_id: userId,
      card_id: card.id,
      previous_balance_minor: previousBalanceMinor,
      new_balance_minor: safeNewMinor,
      delta_minor: deltaMinor,
      currency: card.currency,
      reason: trimmedReason,
    });
    if (adjErr) throw adjErr;

    return {
      id: adjustmentId,
      ownerId: userId,
      cardId: card.id,
      previousBalanceMinor,
      newBalanceMinor: safeNewMinor,
      deltaMinor,
      currency: card.currency,
      reason: trimmedReason,
    };
  } catch (err) {
    handleSupabaseError(err, OperationType.WRITE, `card_balance_adjustments/${adjustmentId}`);
  }
}

function mapAdjustmentRow(row: Record<string, unknown>): CardBalanceAdjustment {
  return {
    id: String(row.id ?? ''),
    ownerId: String(row.owner_id ?? ''),
    cardId: String(row.card_id ?? ''),
    previousBalanceMinor: Math.round(Number(row.previous_balance_minor ?? 0)),
    newBalanceMinor: Math.round(Number(row.new_balance_minor ?? 0)),
    deltaMinor: Math.round(Number(row.delta_minor ?? 0)),
    currency: row.currency === 'USD' ? 'USD' : 'DOP',
    reason: String(row.reason ?? ''),
    createdAt: row.created_at,
  };
}

export function subscribeToCardAdjustments(
  userId: string,
  cardId: string,
  onData: (items: CardBalanceAdjustment[]) => void,
): Unsubscribe {
  if (!isSupabaseConfigured) {
    onData([]);
    return () => {};
  }

  let active = true;
  const fetchAdjustments = async () => {
    const { data, error } = await supabase
      .from('card_balance_adjustments')
      .select('*')
      .eq('owner_id', userId)
      .eq('card_id', cardId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (!active) return;
    if (error) {
      console.warn('No se pudieron cargar ajustes de tarjeta:', error);
      onData([]);
      return;
    }
    onData((data ?? []).map((r) => mapAdjustmentRow(r as Record<string, unknown>)));
  };

  void fetchAdjustments();

  const channel = supabase
    .channel(`card_adj:${userId}:${cardId}:${Date.now()}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'card_balance_adjustments',
        filter: `owner_id=eq.${userId}`,
      },
      () => {
        void fetchAdjustments();
      },
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}
