import {
  assertSupabaseConfigured,
  createPrivateSignedUrl,
  handleSupabaseError,
  isSupabaseConfigured,
  isUniqueViolation,
  OperationType,
  supabase,
  SUPABASE_STORAGE_BUCKET,
  type Unsubscribe,
} from '../lib/supabase';
import type { Currency, ExpenseCategory } from '../types/finance';
import {
  LEDGER_STATUSES,
  TRANSACTION_TYPES,
  type LedgerAuditEntry,
  type LedgerPayment,
  type LedgerStatus,
  type LedgerTransaction,
  type TransactionDirection,
  type TransactionReceipt,
  type TransactionType,
} from '../types/transaction';
import { toMinorUnits } from '../utils/calculations';
import { generateSafeId } from '../utils/finance';
import {
  buildFirestoreReceiptPayload,
  resolveReceiptMimeType,
  sanitizeReceiptFileName,
  validateReceiptFile,
} from '../utils/receipts';

export interface CreateTransactionInput {
  cardId: string;
  date: string;
  billingPeriod: string;
  merchant: string;
  description: string;
  category: ExpenseCategory;
  amountMinor: number;
  currency: Currency;
  type: TransactionType;
  direction: TransactionDirection;
  status: LedgerStatus;
  installmentCount: number;
  idempotencyKey: string;
  relatedTransactionId?: string;
  receipt?: TransactionReceipt | null;
  receiptFile?: File | null;
  notes: string;
}

export interface CreatePaymentInput {
  cardId: string;
  date: string;
  billingPeriod: string;
  amountMinor: number;
  currency: Currency;
  method: string;
  sourceAccount: string;
  reference: string;
  status: LedgerStatus;
  idempotencyKey: string;
  receipt?: TransactionReceipt | null;
  receiptFile?: File | null;
  notes: string;
}

function parseReceipt(raw: unknown): TransactionReceipt | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!o.downloadUrl || !o.fileName) return null;
  return {
    fileName: String(o.fileName),
    storagePath: String(o.storagePath ?? ''),
    downloadUrl: String(o.downloadUrl),
    contentType: String(o.contentType ?? 'application/pdf'),
    sizeBytes: Math.max(0, Math.round(Number(o.sizeBytes ?? 0))),
    uploadedAt: String(o.uploadedAt ?? ''),
  };
}

export function mapTransactionRowToModel(
  id: string,
  data: Record<string, unknown>,
): LedgerTransaction {
  const amountMinor =
    data.amount_minor !== undefined
      ? Math.round(Number(data.amount_minor ?? 0))
      : data.amountUnit === 'minor'
        ? Math.round(Number(data.amount ?? 0))
        : toMinorUnits(Number(data.amount ?? 0));

  const rawType = String(data.type ?? 'Compra');
  const type: TransactionType = TRANSACTION_TYPES.includes(rawType as TransactionType)
    ? (rawType as TransactionType)
    : 'Compra';

  const rawDirection = String(data.direction ?? 'charge');
  const direction: TransactionDirection = rawDirection === 'credit' ? 'credit' : 'charge';

  const rawStatus = String(data.status ?? 'Contabilizado');
  const status: LedgerStatus = LEDGER_STATUSES.includes(rawStatus as LedgerStatus)
    ? (rawStatus as LedgerStatus)
    : 'Contabilizado';

  const installmentCount = Math.max(
    1,
    Math.round(Number(data.installment_count ?? data.installmentCount ?? 1)),
  );
  const installmentsPaid = Math.min(
    installmentCount,
    Math.max(0, Math.round(Number(data.installments_paid ?? data.installmentsPaid ?? 0))),
  );

  return {
    id,
    ownerId: String(data.owner_id ?? data.ownerId ?? ''),
    cardId: String(data.card_id ?? data.cardId ?? ''),
    date: String(data.date ?? ''),
    billingPeriod: String(data.billing_period ?? data.billingPeriod ?? ''),
    merchant: String(data.merchant ?? ''),
    description: String(data.description ?? ''),
    category: (data.category as ExpenseCategory) ?? 'Otros',
    amountMinor,
    currency: data.currency === 'USD' ? 'USD' : 'DOP',
    type,
    direction,
    status,
    installmentCount,
    installmentsPaid,
    idempotencyKey: String(data.idempotency_key ?? data.idempotencyKey ?? id),
    relatedTransactionId:
      typeof data.related_transaction_id === 'string' && data.related_transaction_id
        ? data.related_transaction_id
        : typeof data.relatedTransactionId === 'string'
          ? data.relatedTransactionId
          : undefined,
    receipt: parseReceipt(data.receipt),
    notes: String(data.notes ?? ''),
    amountUnit: 'minor',
    sourceCollection: 'transactions',
    createdAt: data.created_at ?? data.createdAt,
    updatedAt: data.updated_at ?? data.updatedAt,
  };
}

export const mapFirestoreTransactionToModel = mapTransactionRowToModel;

export function mapPaymentRowToModel(
  id: string,
  data: Record<string, unknown>,
): LedgerPayment {
  const amountMinor =
    data.amount_minor !== undefined
      ? Math.round(Number(data.amount_minor ?? 0))
      : data.amountUnit === 'minor'
        ? Math.round(Number(data.amount ?? 0))
        : toMinorUnits(Number(data.amount ?? 0));

  const rawStatus = String(data.status ?? 'Contabilizado');
  const status: LedgerStatus = LEDGER_STATUSES.includes(rawStatus as LedgerStatus)
    ? (rawStatus as LedgerStatus)
    : 'Contabilizado';

  return {
    id,
    ownerId: String(data.owner_id ?? data.ownerId ?? ''),
    cardId: String(data.card_id ?? data.cardId ?? ''),
    date: String(data.date ?? ''),
    billingPeriod: String(data.billing_period ?? data.billingPeriod ?? ''),
    amountMinor,
    currency: data.currency === 'USD' ? 'USD' : 'DOP',
    method: String(data.method ?? ''),
    sourceAccount: String(data.source_account ?? data.sourceAccount ?? data.method ?? 'Cuenta bancaria'),
    reference: String(data.reference ?? ''),
    status,
    idempotencyKey: String(data.idempotency_key ?? data.idempotencyKey ?? `legacy_pay_${id}`),
    receipt: parseReceipt(data.receipt),
    notes: String(data.notes ?? ''),
    amountUnit: 'minor',
    createdAt: data.created_at ?? data.createdAt,
    updatedAt: data.updated_at ?? data.updatedAt,
  };
}

export const mapFirestorePaymentToModel = mapPaymentRowToModel;

function mapAuditRow(row: Record<string, unknown>): LedgerAuditEntry {
  return {
    id: String(row.id ?? ''),
    ownerId: String(row.owner_id ?? ''),
    entityId: String(row.transaction_id ?? ''),
    action: (row.action as LedgerAuditEntry['action']) ?? 'created',
    reason: String(row.reason ?? ''),
    previousStatus: row.previous_status ? (row.previous_status as LedgerStatus) : undefined,
    newStatus: row.new_status ? (row.new_status as LedgerStatus) : undefined,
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

export function subscribeToTransactions(
  userId: string,
  onData: (items: LedgerTransaction[]) => void,
): Unsubscribe {
  if (!isSupabaseConfigured) {
    onData([]);
    return () => {};
  }

  let active = true;
  const fetchAll = async () => {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('owner_id', userId)
      .order('date', { ascending: false })
      .limit(500);
    if (!active) return;
    if (error) {
      handleSupabaseError(error, OperationType.LIST, 'transactions');
    }
    onData((data ?? []).map((r) => mapTransactionRowToModel(String(r.id), r as Record<string, unknown>)));
  };

  void fetchAll().catch((err) => console.warn('Error cargando transacciones:', err));

  const channel = supabase
    .channel(`transactions:${userId}:${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'transactions', filter: `owner_id=eq.${userId}` },
      () => {
        void fetchAll().catch(() => {});
      },
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export function subscribeToTransactionAuditLog(
  userId: string,
  transactionId: string,
  onData: (entries: LedgerAuditEntry[]) => void,
): Unsubscribe {
  if (!isSupabaseConfigured) {
    onData([]);
    return () => {};
  }

  let active = true;
  const fetchLogs = async () => {
    const { data, error } = await supabase
      .from('transaction_audit_logs')
      .select('*')
      .eq('owner_id', userId)
      .eq('transaction_id', transactionId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (!active) return;
    if (error) {
      handleSupabaseError(error, OperationType.LIST, `transaction_audit_logs/${transactionId}`);
    }
    onData((data ?? []).map((r) => mapAuditRow(r as Record<string, unknown>)));
  };

  void fetchLogs().catch(() => onData([]));

  const channel = supabase
    .channel(`tx_audit:${userId}:${transactionId}:${Date.now()}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'transaction_audit_logs',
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

export async function uploadTransactionReceipt(
  userId: string,
  transactionId: string,
  file: File,
): Promise<TransactionReceipt> {
  assertSupabaseConfigured();
  const validationError = validateReceiptFile(file);
  if (validationError) throw new Error(validationError);

  const contentType = resolveReceiptMimeType(file) ?? 'application/pdf';
  const fallbackExt =
    contentType === 'image/jpeg'
      ? '.jpg'
      : contentType === 'image/png'
        ? '.png'
        : contentType === 'image/webp'
          ? '.webp'
          : '.pdf';
  const safeName = sanitizeReceiptFileName(file.name, fallbackExt);
  // First folder segment must match auth.uid() to satisfy private Storage RLS policies
  const storagePath = `${userId}/transactions/${transactionId}/${Date.now()}_${safeName}`;

  const { error } = await supabase.storage
    .from(SUPABASE_STORAGE_BUCKET)
    .upload(storagePath, file, { contentType, upsert: false });
  if (error) throw new Error(error.message || 'No se pudo subir la factura.');

  const downloadUrl = await createPrivateSignedUrl(storagePath);

  return {
    fileName: file.name.trim().slice(0, 160),
    storagePath,
    downloadUrl,
    contentType,
    sizeBytes: file.size,
    uploadedAt: new Date().toISOString(),
  };
}

export async function uploadPaymentReceipt(
  userId: string,
  paymentId: string,
  file: File,
): Promise<TransactionReceipt> {
  assertSupabaseConfigured();
  const validationError = validateReceiptFile(file);
  if (validationError) throw new Error(validationError);

  const contentType = resolveReceiptMimeType(file) ?? 'application/pdf';
  const fallbackExt =
    contentType === 'image/jpeg'
      ? '.jpg'
      : contentType === 'image/png'
        ? '.png'
        : contentType === 'image/webp'
          ? '.webp'
          : '.pdf';
  const safeName = sanitizeReceiptFileName(file.name, fallbackExt);
  const storagePath = `${userId}/payments/${paymentId}/${Date.now()}_${safeName}`;

  const { error } = await supabase.storage
    .from(SUPABASE_STORAGE_BUCKET)
    .upload(storagePath, file, { contentType, upsert: false });
  if (error) throw new Error(error.message || 'No se pudo subir el comprobante.');

  const downloadUrl = await createPrivateSignedUrl(storagePath);

  return {
    fileName: file.name.trim().slice(0, 160),
    storagePath,
    downloadUrl,
    contentType,
    sizeBytes: file.size,
    uploadedAt: new Date().toISOString(),
  };
}

export async function deleteTransactionReceiptFile(storagePath: string): Promise<void> {
  if (!storagePath || !isSupabaseConfigured) return;
  try {
    await supabase.storage.from(SUPABASE_STORAGE_BUCKET).remove([storagePath]);
  } catch {
    // Ignore missing object errors so metadata cleanup still completes cleanly
  }
}

export async function setPaymentReceiptAtomic(
  userId: string,
  payment: LedgerPayment,
  receipt: TransactionReceipt | null,
): Promise<void> {
  assertSupabaseConfigured();
  const cleanReceipt = buildFirestoreReceiptPayload(receipt);
  const { error } = await supabase
    .from('payments')
    .update({
      receipt: cleanReceipt,
      source_account: payment.sourceAccount || payment.method,
      amount_minor: Math.round(payment.amountMinor),
      idempotency_key: payment.idempotencyKey || payment.id,
    })
    .eq('id', payment.id)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.UPDATE, `payments/${payment.id}`);
}

export async function setTransactionReceiptAtomic(
  userId: string,
  tx: LedgerTransaction,
  receipt: TransactionReceipt | null,
  reason: string,
): Promise<void> {
  assertSupabaseConfigured();
  const cleanReceipt = buildFirestoreReceiptPayload(receipt);
  const action = cleanReceipt ? 'receipt_attached' : 'receipt_removed';

  try {
    const { error } = await supabase
      .from('transactions')
      .update({ receipt: cleanReceipt })
      .eq('id', tx.id)
      .eq('owner_id', userId);
    if (error) throw error;

    const { error: auditErr } = await supabase.from('transaction_audit_logs').insert({
      id: generateSafeId('aud'),
      owner_id: userId,
      transaction_id: tx.id,
      action,
      reason: reason.trim().slice(0, 240),
    });
    if (auditErr) throw auditErr;
  } catch (err) {
    handleSupabaseError(err, OperationType.UPDATE, `transactions/${tx.id}`);
  }
}

export async function createTransactionIdempotent(
  userId: string,
  input: CreateTransactionInput,
): Promise<{ id: string; duplicate: boolean }> {
  assertSupabaseConfigured();
  const docId = input.idempotencyKey.startsWith('tx_')
    ? input.idempotencyKey
    : `tx_${input.idempotencyKey}`;

  let uploadedReceipt: TransactionReceipt | null = input.receipt ?? null;
  let didUploadNow = false;

  if (input.receiptFile) {
    uploadedReceipt = await uploadTransactionReceipt(userId, docId, input.receiptFile);
    didUploadNow = true;
  }

  try {
    const cleanReceipt = buildFirestoreReceiptPayload(uploadedReceipt);
    const { error } = await supabase.from('transactions').insert({
      id: docId,
      owner_id: userId,
      card_id: input.cardId,
      date: input.date,
      billing_period: input.billingPeriod,
      merchant: input.merchant.trim(),
      description: input.description.trim(),
      category: input.category,
      amount_minor: Math.round(input.amountMinor),
      currency: input.currency,
      type: input.type,
      direction: input.direction,
      status: input.status,
      installment_count: Math.max(1, Math.round(input.installmentCount)),
      installments_paid: 0,
      idempotency_key: docId,
      related_transaction_id: input.relatedTransactionId || null,
      receipt: cleanReceipt,
      notes: input.notes.trim(),
    });

    if (error) {
      if (isUniqueViolation(error)) {
        if (didUploadNow && uploadedReceipt?.storagePath) {
          await deleteTransactionReceiptFile(uploadedReceipt.storagePath);
        }
        return { id: docId, duplicate: true };
      }
      throw error;
    }

    await supabase.from('transaction_audit_logs').insert({
      id: `aud_${docId}_created`,
      owner_id: userId,
      transaction_id: docId,
      action: 'created',
      reason: cleanReceipt
        ? `Registro inicial (${input.type} · ${input.status}) con factura adjunta`
        : `Registro inicial (${input.type} · ${input.status})`,
      new_status: input.status,
      new_amount_minor: Math.round(input.amountMinor),
    });

    return { id: docId, duplicate: false };
  } catch (err) {
    if (didUploadNow && uploadedReceipt?.storagePath) {
      await deleteTransactionReceiptFile(uploadedReceipt.storagePath);
    }
    handleSupabaseError(err, OperationType.CREATE, `transactions/${docId}`);
  }
}

export async function createPaymentIdempotent(
  userId: string,
  input: CreatePaymentInput,
): Promise<{ id: string; duplicate: boolean }> {
  assertSupabaseConfigured();
  const docId = input.idempotencyKey.startsWith('pay_')
    ? input.idempotencyKey
    : `pay_${input.idempotencyKey}`;

  let uploadedReceipt: TransactionReceipt | null = input.receipt ?? null;
  let didUploadNow = false;

  if (input.receiptFile) {
    uploadedReceipt = await uploadPaymentReceipt(userId, docId, input.receiptFile);
    didUploadNow = true;
  }

  try {
    const cleanReceipt = buildFirestoreReceiptPayload(uploadedReceipt);
    const { error } = await supabase.from('payments').insert({
      id: docId,
      owner_id: userId,
      card_id: input.cardId,
      date: input.date,
      billing_period: input.billingPeriod,
      amount_minor: Math.round(input.amountMinor),
      currency: input.currency,
      method: input.method.trim(),
      source_account: input.sourceAccount.trim(),
      reference: input.reference.trim(),
      status: input.status,
      idempotency_key: docId,
      receipt: cleanReceipt,
      notes: input.notes.trim(),
    });

    if (error) {
      if (isUniqueViolation(error)) {
        if (didUploadNow && uploadedReceipt?.storagePath) {
          await deleteTransactionReceiptFile(uploadedReceipt.storagePath);
        }
        return { id: docId, duplicate: true };
      }
      throw error;
    }

    return { id: docId, duplicate: false };
  } catch (err) {
    if (didUploadNow && uploadedReceipt?.storagePath) {
      await deleteTransactionReceiptFile(uploadedReceipt.storagePath);
    }
    handleSupabaseError(err, OperationType.CREATE, `payments/${docId}`);
  }
}

export async function confirmPendingTransaction(
  userId: string,
  tx: LedgerTransaction,
  reason = 'Confirmado como contabilizado',
): Promise<void> {
  assertSupabaseConfigured();
  try {
    const { error } = await supabase
      .from('transactions')
      .update({ status: 'Contabilizado' })
      .eq('id', tx.id)
      .eq('owner_id', userId);
    if (error) throw error;

    await supabase.from('transaction_audit_logs').insert({
      id: generateSafeId('aud'),
      owner_id: userId,
      transaction_id: tx.id,
      action: 'confirmed',
      reason: reason.trim().slice(0, 240),
      previous_status: tx.status,
      new_status: 'Contabilizado',
    });
  } catch (err) {
    handleSupabaseError(err, OperationType.UPDATE, `transactions/${tx.id}`);
  }
}

export async function reverseTransactionAudited(
  userId: string,
  tx: LedgerTransaction,
  reason: string,
): Promise<void> {
  assertSupabaseConfigured();
  try {
    const { error } = await supabase
      .from('transactions')
      .update({ status: 'Revertido' })
      .eq('id', tx.id)
      .eq('owner_id', userId);
    if (error) throw error;

    await supabase.from('transaction_audit_logs').insert({
      id: generateSafeId('aud'),
      owner_id: userId,
      transaction_id: tx.id,
      action: 'reversed',
      reason: reason.trim().slice(0, 240),
      previous_status: tx.status,
      new_status: 'Revertido',
      previous_amount_minor: tx.amountMinor,
      new_amount_minor: 0,
    });
  } catch (err) {
    handleSupabaseError(err, OperationType.UPDATE, `transactions/${tx.id}`);
  }
}

export async function correctTransactionAudited(
  userId: string,
  tx: LedgerTransaction,
  patch: {
    merchant: string;
    description: string;
    amountMinor: number;
    category: ExpenseCategory;
    notes: string;
  },
  reason: string,
): Promise<void> {
  assertSupabaseConfigured();
  const nextMinor = Math.round(patch.amountMinor);
  try {
    const { error } = await supabase
      .from('transactions')
      .update({
        merchant: patch.merchant.trim(),
        description: patch.description.trim(),
        amount_minor: nextMinor,
        category: patch.category,
        notes: patch.notes.trim(),
      })
      .eq('id', tx.id)
      .eq('owner_id', userId);
    if (error) throw error;

    await supabase.from('transaction_audit_logs').insert({
      id: generateSafeId('aud'),
      owner_id: userId,
      transaction_id: tx.id,
      action: 'corrected',
      reason: reason.trim().slice(0, 240),
      previous_amount_minor: tx.amountMinor,
      new_amount_minor: nextMinor,
    });
  } catch (err) {
    handleSupabaseError(err, OperationType.UPDATE, `transactions/${tx.id}`);
  }
}

export async function updateInstallmentsPaid(
  userId: string,
  tx: LedgerTransaction,
  paidCount: number,
): Promise<void> {
  assertSupabaseConfigured();
  const bounded = Math.min(tx.installmentCount, Math.max(0, Math.round(paidCount)));
  try {
    const { error } = await supabase
      .from('transactions')
      .update({ installments_paid: bounded })
      .eq('id', tx.id)
      .eq('owner_id', userId);
    if (error) throw error;

    await supabase.from('transaction_audit_logs').insert({
      id: generateSafeId('aud'),
      owner_id: userId,
      transaction_id: tx.id,
      action: 'installment_updated',
      reason: `Cuotas pagadas actualizadas: ${bounded} de ${tx.installmentCount}`,
    });
  } catch (err) {
    handleSupabaseError(err, OperationType.UPDATE, `transactions/${tx.id}`);
  }
}

export async function confirmPendingPayment(
  userId: string,
  payment: LedgerPayment,
): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('payments')
    .update({
      status: 'Contabilizado',
      source_account: payment.sourceAccount || payment.method,
      amount_minor: Math.round(payment.amountMinor),
      idempotency_key: payment.idempotencyKey || payment.id,
    })
    .eq('id', payment.id)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.UPDATE, `payments/${payment.id}`);
}

export async function reversePaymentAudited(
  userId: string,
  payment: LedgerPayment,
  reason: string,
): Promise<void> {
  assertSupabaseConfigured();
  const nextNotes = payment.notes
    ? `${payment.notes} | Revertido: ${reason.trim()}`.slice(0, 400)
    : `Revertido: ${reason.trim()}`.slice(0, 400);
  const { error } = await supabase
    .from('payments')
    .update({
      status: 'Revertido',
      source_account: payment.sourceAccount || payment.method,
      amount_minor: Math.round(payment.amountMinor),
      idempotency_key: payment.idempotencyKey || payment.id,
      notes: nextNotes,
    })
    .eq('id', payment.id)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.UPDATE, `payments/${payment.id}`);
}
