import {
  assertSupabaseConfigured,
  handleSupabaseError,
  isSupabaseConfigured,
  isUniqueViolation,
  OperationType,
  supabase,
  type Unsubscribe,
} from '../lib/supabase';
import type { Currency } from '../types/finance';
import {
  INCOME_CATEGORIES,
  INCOME_FREQUENCIES,
  INCOME_STATUSES,
  RESERVE_STATUSES,
  type IncomeAuditEntry,
  type IncomeCategory,
  type IncomeFrequency,
  type IncomeRecord,
  type IncomeStatus,
  type ReserveMovementRecord,
  type ReserveMovementType,
  type ReserveRecord,
  type ReserveStatus,
} from '../types/planning';
import { toMinorUnits } from '../utils/calculations';
import { computeBillingPeriod, generateSafeId } from '../utils/finance';

export interface SaveIncomeInput {
  name: string;
  category: IncomeCategory;
  amountMinor: number;
  currency: Currency;
  date: string;
  frequency: IncomeFrequency;
  description: string;
  status: IncomeStatus;
  reconciled?: boolean;
  idempotencyKey: string;
}

export interface SaveReserveInput {
  id?: string;
  name: string;
  cardId: string;
  targetAmountMinor: number;
  currency: Currency;
  targetDate: string;
  status: ReserveStatus;
  notes: string;
}

export function mapIncomeRowToModel(
  id: string,
  data: Record<string, unknown>,
): IncomeRecord {
  const amountMinor =
    data.amount_minor !== undefined
      ? Math.round(Number(data.amount_minor ?? 0))
      : data.amountUnit === 'minor'
        ? Math.round(Number(data.amount ?? 0))
        : toMinorUnits(Number(data.amount ?? 0));
  const rawCat = String(data.category ?? 'Otros');
  const rawFreq = String(data.frequency ?? 'Único');
  const rawStatus = String(data.status ?? 'Pendiente');

  return {
    id,
    ownerId: String(data.owner_id ?? data.ownerId ?? ''),
    name: String(data.name ?? ''),
    category: INCOME_CATEGORIES.includes(rawCat as IncomeCategory)
      ? (rawCat as IncomeCategory)
      : 'Otros',
    amountMinor,
    currency: data.currency === 'USD' ? 'USD' : 'DOP',
    date: String(data.date ?? ''),
    billingPeriod: String(data.billing_period ?? data.billingPeriod ?? String(data.date ?? '').slice(0, 7)),
    frequency: INCOME_FREQUENCIES.includes(rawFreq as IncomeFrequency)
      ? (rawFreq as IncomeFrequency)
      : 'Único',
    description: String(data.description ?? ''),
    status: INCOME_STATUSES.includes(rawStatus as IncomeStatus)
      ? (rawStatus as IncomeStatus)
      : 'Pendiente',
    reconciled: Boolean(data.reconciled),
    idempotencyKey: String(data.idempotency_key ?? data.idempotencyKey ?? id),
    amountUnit: 'minor',
    createdAt: data.created_at ?? data.createdAt,
    updatedAt: data.updated_at ?? data.updatedAt,
  };
}

export const mapFirestoreIncomeToModel = mapIncomeRowToModel;

export function mapReserveRowToModel(
  id: string,
  data: Record<string, unknown>,
): ReserveRecord {
  const targetAmountMinor =
    data.target_amount_minor !== undefined
      ? Math.round(Number(data.target_amount_minor ?? 0))
      : data.amountUnit === 'minor'
        ? Math.round(Number(data.targetAmount ?? 0))
        : toMinorUnits(Number(data.targetAmount ?? 0));
  const accumulatedAmountMinor =
    data.accumulated_amount_minor !== undefined
      ? Math.round(Number(data.accumulated_amount_minor ?? 0))
      : data.amountUnit === 'minor'
        ? Math.round(Number(data.accumulatedAmount ?? 0))
        : toMinorUnits(Number(data.accumulatedAmount ?? 0));
  const rawStatus = String(data.status ?? 'Activa');

  return {
    id,
    ownerId: String(data.owner_id ?? data.ownerId ?? ''),
    name: String(data.name ?? ''),
    cardId: String(data.card_id ?? data.cardId ?? ''),
    targetAmountMinor,
    accumulatedAmountMinor,
    currency: data.currency === 'USD' ? 'USD' : 'DOP',
    targetDate: String(data.target_date ?? data.targetDate ?? ''),
    status: RESERVE_STATUSES.includes(rawStatus as ReserveStatus)
      ? (rawStatus as ReserveStatus)
      : 'Activa',
    notes: String(data.notes ?? ''),
    amountUnit: 'minor',
    createdAt: data.created_at ?? data.createdAt,
    updatedAt: data.updated_at ?? data.updatedAt,
  };
}

export const mapFirestoreReserveToModel = mapReserveRowToModel;

function mapIncomeAuditRow(row: Record<string, unknown>): IncomeAuditEntry {
  return {
    id: String(row.id ?? ''),
    ownerId: String(row.owner_id ?? ''),
    entityId: String(row.income_id ?? ''),
    action: (row.action as IncomeAuditEntry['action']) ?? 'updated',
    reason: String(row.reason ?? ''),
    previousStatus: row.previous_status ? (row.previous_status as IncomeStatus) : undefined,
    newStatus: row.new_status ? (row.new_status as IncomeStatus) : undefined,
    previousAmountMinor:
      row.previous_amount_minor !== null && row.previous_amount_minor !== undefined
        ? Math.round(Number(row.previous_amount_minor))
        : undefined,
    newAmountMinor:
      row.new_amount_minor !== null && row.new_amount_minor !== undefined
        ? Math.round(Number(row.new_amount_minor))
        : undefined,
    createdAt: row.created_at,
  };
}

export function subscribeToIncomeAuditLog(
  userId: string,
  incomeId: string,
  onData: (entries: IncomeAuditEntry[]) => void,
): Unsubscribe {
  if (!isSupabaseConfigured) {
    onData([]);
    return () => {};
  }

  let active = true;
  const fetchLogs = async () => {
    const { data, error } = await supabase
      .from('income_audit_logs')
      .select('*')
      .eq('owner_id', userId)
      .eq('income_id', incomeId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (!active) return;
    if (error) {
      handleSupabaseError(error, OperationType.LIST, `income_audit_logs/${incomeId}`);
    }
    onData((data ?? []).map((r) => mapIncomeAuditRow(r as Record<string, unknown>)));
  };

  void fetchLogs().catch(() => onData([]));

  const channel = supabase
    .channel(`inc_audit:${userId}:${incomeId}:${Date.now()}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'income_audit_logs',
        filter: `owner_id=eq.${userId}`,
      },
      () => {
        void fetchLogs().catch(() => {});
      },
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export function subscribeToReserveMovements(
  userId: string,
  reserveId: string,
  onData: (entries: ReserveMovementRecord[]) => void,
): Unsubscribe {
  if (!isSupabaseConfigured) {
    onData([]);
    return () => {};
  }

  let active = true;
  const fetchMovs = async () => {
    const { data, error } = await supabase
      .from('reserve_movements')
      .select('*')
      .eq('owner_id', userId)
      .eq('reserve_id', reserveId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(100);
    if (!active) return;
    if (error) {
      handleSupabaseError(error, OperationType.LIST, `reserve_movements/${reserveId}`);
    }
    onData(
      (data ?? []).map((d) => ({
        id: String(d.id ?? ''),
        ownerId: String(d.owner_id ?? ''),
        reserveId: String(d.reserve_id ?? reserveId),
        type: (d.type as ReserveMovementType) ?? 'contribution',
        amountMinor: Math.round(Number(d.amount_minor ?? 0)),
        currency: d.currency === 'USD' ? 'USD' : 'DOP',
        date: String(d.date ?? ''),
        cardId: typeof d.card_id === 'string' && d.card_id ? d.card_id : undefined,
        paymentId: typeof d.payment_id === 'string' && d.payment_id ? d.payment_id : undefined,
        idempotencyKey: String(d.idempotency_key ?? d.id),
        notes: String(d.notes ?? ''),
        amountUnit: 'minor' as const,
        createdAt: d.created_at,
      })),
    );
  };

  void fetchMovs().catch(() => onData([]));

  const channel = supabase
    .channel(`res_mov:${userId}:${reserveId}:${Date.now()}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'reserve_movements',
        filter: `owner_id=eq.${userId}`,
      },
      () => {
        void fetchMovs().catch(() => {});
      },
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

// ---- Incomes ----

export async function createIncomeIdempotent(
  userId: string,
  input: SaveIncomeInput,
): Promise<{ id: string; duplicate: boolean }> {
  assertSupabaseConfigured();
  const docId = input.idempotencyKey.startsWith('inc_')
    ? input.idempotencyKey
    : `inc_${input.idempotencyKey}`;

  try {
    const { error } = await supabase.from('incomes').insert({
      id: docId,
      owner_id: userId,
      name: input.name.trim(),
      category: input.category,
      amount_minor: Math.round(input.amountMinor),
      currency: input.currency,
      date: input.date,
      billing_period: input.date.slice(0, 7),
      frequency: input.frequency,
      description: input.description.trim(),
      status: input.status,
      reconciled: Boolean(input.reconciled),
      idempotency_key: docId,
    });

    if (error) {
      if (isUniqueViolation(error)) {
        return { id: docId, duplicate: true };
      }
      throw error;
    }

    await supabase.from('income_audit_logs').insert({
      id: `aud_${docId}_created`,
      owner_id: userId,
      income_id: docId,
      action: 'created',
      reason: `Ingreso registrado (${input.category} · ${input.status})`,
      new_status: input.status,
      new_amount_minor: Math.round(input.amountMinor),
    });

    return { id: docId, duplicate: false };
  } catch (err) {
    handleSupabaseError(err, OperationType.CREATE, `incomes/${docId}`);
  }
}

export async function updateIncomeAudited(
  userId: string,
  existing: IncomeRecord,
  patch: Omit<SaveIncomeInput, 'idempotencyKey'>,
  reason: string,
): Promise<void> {
  assertSupabaseConfigured();
  const action =
    patch.reconciled && !existing.reconciled
      ? 'reconciled'
      : patch.status === 'Recibido' && existing.status !== 'Recibido'
        ? 'received'
        : 'updated';

  try {
    const { error } = await supabase
      .from('incomes')
      .update({
        name: patch.name.trim(),
        category: patch.category,
        amount_minor: Math.round(patch.amountMinor),
        currency: patch.currency,
        date: patch.date,
        billing_period: patch.date.slice(0, 7),
        frequency: patch.frequency,
        description: patch.description.trim(),
        status: patch.status,
        reconciled: Boolean(patch.reconciled ?? existing.reconciled),
      })
      .eq('id', existing.id)
      .eq('owner_id', userId);
    if (error) throw error;

    await supabase.from('income_audit_logs').insert({
      id: generateSafeId('aud'),
      owner_id: userId,
      income_id: existing.id,
      action,
      reason: reason.trim().slice(0, 240),
      previous_status: existing.status,
      new_status: patch.status,
      previous_amount_minor: existing.amountMinor,
      new_amount_minor: Math.round(patch.amountMinor),
    });
  } catch (err) {
    handleSupabaseError(err, OperationType.UPDATE, `incomes/${existing.id}`);
  }
}

export async function deleteIncomeIfUnreconciled(
  userId: string,
  income: IncomeRecord,
): Promise<void> {
  if (income.reconciled) {
    throw new Error('No se puede eliminar un ingreso que ya ha sido conciliado.');
  }
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('incomes')
    .delete()
    .eq('id', income.id)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.DELETE, `incomes/${income.id}`);
}

// ---- Reserves ----

export async function createOrUpdateReserveDoc(
  userId: string,
  input: SaveReserveInput,
  isUpdate: boolean,
): Promise<string> {
  assertSupabaseConfigured();
  const docId = input.id || generateSafeId('res');

  try {
    if (isUpdate) {
      const { error } = await supabase
        .from('reserves')
        .update({
          name: input.name.trim(),
          card_id: input.cardId,
          target_amount_minor: Math.round(input.targetAmountMinor),
          target_date: input.targetDate,
          status: input.status,
          notes: input.notes.trim(),
        })
        .eq('id', docId)
        .eq('owner_id', userId);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('reserves').insert({
        id: docId,
        owner_id: userId,
        name: input.name.trim(),
        card_id: input.cardId,
        target_amount_minor: Math.round(input.targetAmountMinor),
        accumulated_amount_minor: 0,
        currency: input.currency,
        target_date: input.targetDate,
        status: input.status,
        notes: input.notes.trim(),
      });
      if (error) throw error;
    }
    return docId;
  } catch (err) {
    handleSupabaseError(
      err,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `reserves/${docId}`,
    );
  }
}

export async function deleteReserveIfEmpty(
  userId: string,
  reserve: ReserveRecord,
): Promise<void> {
  if (reserve.accumulatedAmountMinor > 0) {
    throw new Error('Retira o utiliza los fondos acumulados antes de eliminar esta reserva.');
  }
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('reserves')
    .delete()
    .eq('id', reserve.id)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.DELETE, `reserves/${reserve.id}`);
}

export async function recordReserveCashflowAtomic(
  userId: string,
  reserveId: string,
  type: 'contribution' | 'withdrawal',
  amountMinor: number,
  date: string,
  notes: string,
  idempotencyKey: string,
): Promise<{ duplicate: boolean }> {
  assertSupabaseConfigured();
  const movId = idempotencyKey.startsWith('rmov_') ? idempotencyKey : `rmov_${idempotencyKey}`;

  try {
    const { data: existingMov } = await supabase
      .from('reserve_movements')
      .select('id')
      .eq('owner_id', userId)
      .eq('idempotency_key', movId)
      .maybeSingle();
    if (existingMov) return { duplicate: true };

    const { data: resData, error: resErr } = await supabase
      .from('reserves')
      .select('*')
      .eq('id', reserveId)
      .eq('owner_id', userId)
      .single();
    if (resErr || !resData) throw new Error('Reserva no encontrada.');

    const currentAcc = Math.round(Number(resData.accumulated_amount_minor ?? 0));
    const targetAmt = Math.round(Number(resData.target_amount_minor ?? 0));
    const delta = Math.round(amountMinor);

    if (type === 'withdrawal' && delta > currentAcc) {
      throw new Error('El retiro supera el monto acumulado en la reserva.');
    }
    const nextAcc = type === 'contribution' ? currentAcc + delta : currentAcc - delta;
    const nextStatus: ReserveStatus =
      resData.status === 'Cerrada'
        ? 'Cerrada'
        : nextAcc >= targetAmt && targetAmt > 0
          ? 'Completada'
          : 'Activa';

    const { error: movErr } = await supabase.from('reserve_movements').insert({
      id: movId,
      owner_id: userId,
      reserve_id: reserveId,
      type,
      amount_minor: delta,
      currency: resData.currency === 'USD' ? 'USD' : 'DOP',
      date,
      card_id: String(resData.card_id ?? ''),
      idempotency_key: movId,
      notes: notes.trim(),
    });
    if (movErr) {
      if (isUniqueViolation(movErr)) return { duplicate: true };
      throw movErr;
    }

    const { error: updErr } = await supabase
      .from('reserves')
      .update({
        accumulated_amount_minor: nextAcc,
        status: nextStatus,
      })
      .eq('id', reserveId)
      .eq('owner_id', userId);
    if (updErr) throw updErr;

    return { duplicate: false };
  } catch (err) {
    handleSupabaseError(err, OperationType.UPDATE, `reserves/${reserveId}`);
  }
}

export async function utilizeReserveForCardPaymentAtomic(
  userId: string,
  params: {
    reserveId: string;
    cardId: string;
    cardCutoffDay: number;
    amountMinor: number;
    date: string;
    reference: string;
    notes: string;
    idempotencyKey: string;
  },
): Promise<{ duplicate: boolean; paymentId: string }> {
  assertSupabaseConfigured();
  const payId = params.idempotencyKey.startsWith('pay_')
    ? params.idempotencyKey
    : `pay_${params.idempotencyKey}`;
  const movId = `rmov_${payId}`;

  try {
    const [{ data: existingPay }, { data: resData }, { data: cardData }] = await Promise.all([
      supabase
        .from('payments')
        .select('id')
        .eq('owner_id', userId)
        .eq('idempotency_key', payId)
        .maybeSingle(),
      supabase
        .from('reserves')
        .select('*')
        .eq('id', params.reserveId)
        .eq('owner_id', userId)
        .maybeSingle(),
      supabase
        .from('cards')
        .select('id, currency')
        .eq('id', params.cardId)
        .eq('owner_id', userId)
        .maybeSingle(),
    ]);

    if (existingPay) return { duplicate: true, paymentId: payId };
    if (!resData) throw new Error('Reserva no encontrada.');
    if (!cardData) throw new Error('Tarjeta destino no encontrada.');

    const resCurrency: Currency = resData.currency === 'USD' ? 'USD' : 'DOP';
    const cardCurrency: Currency = cardData.currency === 'USD' ? 'USD' : 'DOP';
    if (resCurrency !== cardCurrency) {
      throw new Error('La moneda de la reserva debe coincidir con la moneda de la tarjeta.');
    }

    const currentAcc = Math.round(Number(resData.accumulated_amount_minor ?? 0));
    const delta = Math.round(params.amountMinor);
    if (delta <= 0 || delta > currentAcc) {
      throw new Error('Fondos insuficientes en la reserva para realizar este pago.');
    }

    const billingPeriod = computeBillingPeriod(params.date, params.cardCutoffDay);
    const nextAcc = currentAcc - delta;
    const targetAmt = Math.round(Number(resData.target_amount_minor ?? 0));
    const nextStatus: ReserveStatus =
      nextAcc >= targetAmt && targetAmt > 0 ? 'Completada' : 'Activa';

    const { error: payErr } = await supabase.from('payments').insert({
      id: payId,
      owner_id: userId,
      card_id: params.cardId,
      date: params.date,
      billing_period: billingPeriod,
      amount_minor: delta,
      currency: resCurrency,
      method: 'Reserva financiera',
      source_account: `Reserva: ${String(resData.name ?? 'Fondo')}`.slice(0, 80),
      reference: (params.reference.trim() || `RES-${payId.slice(-6).toUpperCase()}`).slice(0, 80),
      status: 'Contabilizado',
      idempotency_key: payId,
      notes: params.notes.trim() || `Utilización de reserva "${String(resData.name ?? '')}"`,
    });
    if (payErr) {
      if (isUniqueViolation(payErr)) return { duplicate: true, paymentId: payId };
      throw payErr;
    }

    await Promise.all([
      supabase.from('reserve_movements').insert({
        id: movId,
        owner_id: userId,
        reserve_id: params.reserveId,
        type: 'utilization',
        amount_minor: delta,
        currency: resCurrency,
        date: params.date,
        card_id: params.cardId,
        payment_id: payId,
        idempotency_key: movId,
        notes:
          params.notes.trim() ||
          `Pago aplicado a tarjeta desde reserva "${String(resData.name ?? '')}"`,
      }),
      supabase
        .from('reserves')
        .update({
          accumulated_amount_minor: nextAcc,
          status: nextStatus,
        })
        .eq('id', params.reserveId)
        .eq('owner_id', userId),
    ]);

    return { duplicate: false, paymentId: payId };
  } catch (err) {
    handleSupabaseError(err, OperationType.WRITE, `reserves/${params.reserveId}`);
  }
}
