import {
  assertSupabaseConfigured,
  createPrivateSignedUrl,
  handleSupabaseError,
  isSupabaseConfigured,
  OperationType,
  supabase,
  SUPABASE_STORAGE_BUCKET,
  type Unsubscribe,
} from '../lib/supabase';
import type {
  ReconciliationStatus,
  StatementAttachment,
  StatementAuditAction,
  StatementAuditEntry,
  StatementRecord,
  StatementSnapshot,
  UnidentifiedMovement,
} from '../types/statement';
import type { Currency } from '../types/finance';
import { generateSafeId, getCycleDateRange } from '../utils/finance';
import { sanitizeStorageFileName, validatePdfFile } from '../utils/statements';

export interface SaveStatementInput {
  id?: string;
  cardId: string;
  period: string;
  currency: Currency;
  cycleStartDate: string;
  cutoffDate: string;
  dueDate: string;
  datesConfirmedFromBank: boolean;
  previousBalanceMinor: number;
  bankPurchasesMinor: number;
  bankPaymentsMinor: number;
  bankCreditsMinor: number;
  bankInterestMinor: number;
  bankFeesMinor: number;
  bankBalanceAtCutoffMinor: number;
  minimumPaymentMinor: number | null;
  fullPaymentToAvoidInterestMinor: number | null;
  notes: string;
  reconciliationStatus?: ReconciliationStatus;
  unidentifiedItems?: UnidentifiedMovement[];
  attachment?: StatementAttachment | null;
  reconciledSnapshot?: StatementSnapshot | null;
  reconciledAt?: string | null;
}

function parseUnidentifiedItems(raw: unknown): UnidentifiedMovement[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((item) => ({
      id: String(item.id ?? generateSafeId('ui')),
      description: String(item.description ?? ''),
      date: String(item.date ?? ''),
      amountMinor: Math.max(0, Math.round(Number(item.amountMinor ?? 0))),
      direction: item.direction === 'credit' ? 'credit' : 'charge',
      status: item.status === 'resolved' ? 'resolved' : 'pending_investigation',
      notes: String(item.notes ?? ''),
    }));
}

function parseAttachment(raw: unknown): StatementAttachment | null {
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

function parseSnapshot(raw: unknown): StatementSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  return {
    cycleStartDate: String(o.cycleStartDate ?? ''),
    cutoffDate: String(o.cutoffDate ?? ''),
    dueDate: String(o.dueDate ?? ''),
    previousBalanceMinor: Math.round(Number(o.previousBalanceMinor ?? 0)),
    bankPurchasesMinor: Math.round(Number(o.bankPurchasesMinor ?? 0)),
    bankPaymentsMinor: Math.round(Number(o.bankPaymentsMinor ?? 0)),
    bankCreditsMinor: Math.round(Number(o.bankCreditsMinor ?? 0)),
    bankInterestMinor: Math.round(Number(o.bankInterestMinor ?? 0)),
    bankFeesMinor: Math.round(Number(o.bankFeesMinor ?? 0)),
    bankBalanceAtCutoffMinor: Math.round(Number(o.bankBalanceAtCutoffMinor ?? 0)),
    systemBalanceAtCutoffMinor: Math.round(Number(o.systemBalanceAtCutoffMinor ?? 0)),
    differenceMinor: Math.round(Number(o.differenceMinor ?? 0)),
    minimumPaymentMinor:
      o.minimumPaymentMinor === null || o.minimumPaymentMinor === undefined
        ? null
        : Math.round(Number(o.minimumPaymentMinor)),
    fullPaymentToAvoidInterestMinor:
      o.fullPaymentToAvoidInterestMinor === null || o.fullPaymentToAvoidInterestMinor === undefined
        ? null
        : Math.round(Number(o.fullPaymentToAvoidInterestMinor)),
    capturedAt: String(o.capturedAt ?? ''),
  };
}

export function mapStatementRowToModel(
  id: string,
  data: Record<string, unknown>,
): StatementRecord {
  const period = String(data.period ?? '');
  const cutoffDate = String(data.cutoff_date ?? data.cutoffDate ?? '');
  const dueDate = String(data.due_date ?? data.dueDate ?? '');
  const defaultDay = Number(cutoffDate.split('-')[2]) || 15;
  const fallbackRange = period ? getCycleDateRange(period, defaultDay) : { startDate: cutoffDate };

  const rawStatus = String(data.reconciliation_status ?? data.reconciliationStatus ?? 'pending');
  const status: ReconciliationStatus =
    rawStatus === 'reconciled' || rawStatus === 'in_review' ? rawStatus : 'pending';

  const minVal = data.minimum_payment_minor ?? data.minimumPaymentMinor;
  const fullVal = data.full_payment_to_avoid_interest_minor ?? data.fullPaymentToAvoidInterestMinor;

  return {
    id,
    ownerId: String(data.owner_id ?? data.ownerId ?? ''),
    cardId: String(data.card_id ?? data.cardId ?? ''),
    period,
    currency: data.currency === 'USD' ? 'USD' : 'DOP',
    cycleStartDate: String(data.cycle_start_date ?? data.cycleStartDate ?? fallbackRange.startDate),
    cutoffDate,
    dueDate,
    datesConfirmedFromBank: Boolean(data.dates_confirmed_from_bank ?? data.datesConfirmedFromBank),
    previousBalanceMinor: Math.round(Number(data.previous_balance_minor ?? data.previousBalanceMinor ?? 0)),
    bankPurchasesMinor: Math.round(Number(data.bank_purchases_minor ?? data.bankPurchasesMinor ?? 0)),
    bankPaymentsMinor: Math.round(Number(data.bank_payments_minor ?? data.bankPaymentsMinor ?? 0)),
    bankCreditsMinor: Math.round(Number(data.bank_credits_minor ?? data.bankCreditsMinor ?? 0)),
    bankInterestMinor: Math.round(Number(data.bank_interest_minor ?? data.bankInterestMinor ?? 0)),
    bankFeesMinor: Math.round(Number(data.bank_fees_minor ?? data.bankFeesMinor ?? 0)),
    bankBalanceAtCutoffMinor: Math.round(
      Number(data.bank_balance_at_cutoff_minor ?? data.bankBalanceAtCutoffMinor ?? 0),
    ),
    minimumPaymentMinor: minVal === null || minVal === undefined ? null : Math.round(Number(minVal)),
    fullPaymentToAvoidInterestMinor:
      fullVal === null || fullVal === undefined ? null : Math.round(Number(fullVal)),
    reconciliationStatus: status,
    unidentifiedItems: parseUnidentifiedItems(data.unidentified_items ?? data.unidentifiedItems),
    attachment: parseAttachment(data.attachment),
    reconciledSnapshot: parseSnapshot(data.reconciled_snapshot ?? data.reconciledSnapshot),
    reconciledAt:
      typeof data.reconciled_at === 'string'
        ? data.reconciled_at
        : typeof data.reconciledAt === 'string'
          ? data.reconciledAt
          : null,
    notes: String(data.notes ?? ''),
    amountUnit: 'minor',
    isLegacyV1: false,
    createdAt: data.created_at ?? data.createdAt,
    updatedAt: data.updated_at ?? data.updatedAt,
  };
}

export const mapFirestoreStatementToModel = mapStatementRowToModel;

function mapStatementAuditRow(row: Record<string, unknown>): StatementAuditEntry {
  return {
    id: String(row.id ?? ''),
    ownerId: String(row.owner_id ?? ''),
    statementId: String(row.statement_id ?? ''),
    action: (row.action as StatementAuditAction) ?? 'updated',
    reason: String(row.reason ?? ''),
    previousStatus: row.previous_status ? (row.previous_status as ReconciliationStatus) : undefined,
    newStatus: row.new_status ? (row.new_status as ReconciliationStatus) : undefined,
    previousBalanceMinor:
      row.previous_balance_minor !== null && row.previous_balance_minor !== undefined
        ? Math.round(Number(row.previous_balance_minor))
        : undefined,
    newBalanceMinor:
      row.new_balance_minor !== null && row.new_balance_minor !== undefined
        ? Math.round(Number(row.new_balance_minor))
        : undefined,
    previousCutoffDate:
      typeof row.previous_cutoff_date === 'string' ? row.previous_cutoff_date : undefined,
    newCutoffDate: typeof row.new_cutoff_date === 'string' ? row.new_cutoff_date : undefined,
    createdAt: row.created_at,
  };
}

export function subscribeToStatementAuditLog(
  userId: string,
  statementId: string,
  onData: (entries: StatementAuditEntry[]) => void,
): Unsubscribe {
  if (!isSupabaseConfigured) {
    onData([]);
    return () => {};
  }

  let active = true;
  const fetchLogs = async () => {
    const { data, error } = await supabase
      .from('statement_audit_logs')
      .select('*')
      .eq('owner_id', userId)
      .eq('statement_id', statementId)
      .order('created_at', { ascending: false })
      .limit(60);
    if (!active) return;
    if (error) {
      handleSupabaseError(error, OperationType.LIST, `statement_audit_logs/${statementId}`);
    }
    onData((data ?? []).map((r) => mapStatementAuditRow(r as Record<string, unknown>)));
  };

  void fetchLogs().catch(() => onData([]));

  const channel = supabase
    .channel(`stmt_audit:${userId}:${statementId}:${Date.now()}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'statement_audit_logs',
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

function buildStatementDbRow(
  id: string,
  userId: string,
  input: SaveStatementInput,
  existing?: StatementRecord,
) {
  return {
    id,
    owner_id: userId,
    card_id: input.cardId,
    period: input.period,
    currency: input.currency,
    cycle_start_date: input.cycleStartDate,
    cutoff_date: input.cutoffDate,
    due_date: input.dueDate,
    dates_confirmed_from_bank: Boolean(input.datesConfirmedFromBank),
    previous_balance_minor: Math.round(input.previousBalanceMinor),
    bank_purchases_minor: Math.round(input.bankPurchasesMinor),
    bank_payments_minor: Math.round(input.bankPaymentsMinor),
    bank_credits_minor: Math.round(input.bankCreditsMinor),
    bank_interest_minor: Math.round(input.bankInterestMinor),
    bank_fees_minor: Math.round(input.bankFeesMinor),
    bank_balance_at_cutoff_minor: Math.round(input.bankBalanceAtCutoffMinor),
    minimum_payment_minor:
      input.minimumPaymentMinor === null ? null : Math.round(input.minimumPaymentMinor),
    full_payment_to_avoid_interest_minor:
      input.fullPaymentToAvoidInterestMinor === null
        ? null
        : Math.round(input.fullPaymentToAvoidInterestMinor),
    reconciliation_status: input.reconciliationStatus ?? existing?.reconciliationStatus ?? 'pending',
    unidentified_items: (input.unidentifiedItems ?? existing?.unidentifiedItems ?? []).map((item) => ({
      id: item.id,
      description: item.description.trim().slice(0, 160),
      date: item.date,
      amountMinor: Math.round(item.amountMinor),
      direction: item.direction,
      status: item.status,
      notes: item.notes.trim().slice(0, 240),
    })),
    attachment: input.attachment !== undefined ? input.attachment : existing?.attachment ?? null,
    reconciled_snapshot:
      input.reconciledSnapshot !== undefined
        ? input.reconciledSnapshot
        : existing?.reconciledSnapshot ?? null,
    reconciled_at:
      input.reconciledAt !== undefined ? input.reconciledAt : existing?.reconciledAt ?? null,
    notes: input.notes.trim().slice(0, 400),
  };
}

export async function saveStatementAtomic(
  userId: string,
  input: SaveStatementInput,
  existing: StatementRecord | null,
  reason = 'Registro de estado de cuenta bancario',
): Promise<string> {
  assertSupabaseConfigured();
  const docId = existing?.id || input.id || generateSafeId('stmt');

  const datesChanged = Boolean(
    existing &&
      (existing.cycleStartDate !== input.cycleStartDate ||
        existing.cutoffDate !== input.cutoffDate ||
        existing.dueDate !== input.dueDate),
  );
  const action: StatementAuditAction = !existing
    ? 'created'
    : datesChanged
      ? 'dates_adjusted'
      : 'updated';

  try {
    const payload = buildStatementDbRow(docId, userId, input, existing ?? undefined);
    const { error } = await supabase
      .from('statement_records')
      .upsert(payload, { onConflict: 'id' });
    if (error) throw error;

    await supabase.from('statement_audit_logs').insert({
      id: generateSafeId('aud'),
      owner_id: userId,
      statement_id: docId,
      action,
      reason: (reason.trim() || 'Actualización del estado de cuenta').slice(0, 240),
      previous_status: existing?.reconciliationStatus ?? null,
      new_status: payload.reconciliation_status,
      previous_balance_minor: existing?.bankBalanceAtCutoffMinor ?? null,
      new_balance_minor: payload.bank_balance_at_cutoff_minor,
      previous_cutoff_date: existing?.cutoffDate ?? null,
      new_cutoff_date: payload.cutoff_date,
    });

    return docId;
  } catch (err) {
    handleSupabaseError(
      err,
      existing ? OperationType.UPDATE : OperationType.CREATE,
      `statement_records/${docId}`,
    );
  }
}

export async function updateStatementReconciliationAtomic(
  userId: string,
  existing: StatementRecord,
  nextStatus: ReconciliationStatus,
  snapshot: StatementSnapshot | null,
  reason: string,
): Promise<void> {
  assertSupabaseConfigured();
  const action: StatementAuditAction =
    nextStatus === 'reconciled'
      ? 'reconciled'
      : existing.reconciliationStatus === 'reconciled'
        ? 'reopened'
        : 'updated';

  try {
    const { error } = await supabase
      .from('statement_records')
      .update({
        reconciliation_status: nextStatus,
        reconciled_snapshot: nextStatus === 'reconciled' ? snapshot : existing.reconciledSnapshot,
        reconciled_at:
          nextStatus === 'reconciled' ? new Date().toISOString() : existing.reconciledAt,
      })
      .eq('id', existing.id)
      .eq('owner_id', userId);
    if (error) throw error;

    await supabase.from('statement_audit_logs').insert({
      id: generateSafeId('aud'),
      owner_id: userId,
      statement_id: existing.id,
      action,
      reason: reason.trim().slice(0, 240),
      previous_status: existing.reconciliationStatus,
      new_status: nextStatus,
      previous_balance_minor: existing.bankBalanceAtCutoffMinor,
      new_balance_minor: existing.bankBalanceAtCutoffMinor,
    });
  } catch (err) {
    handleSupabaseError(err, OperationType.UPDATE, `statement_records/${existing.id}`);
  }
}

export async function saveStatementUnidentifiedItemsAtomic(
  userId: string,
  existing: StatementRecord,
  items: UnidentifiedMovement[],
  reason: string,
): Promise<void> {
  assertSupabaseConfigured();
  try {
    const cleaned = items.map((item) => ({
      id: item.id,
      description: item.description.trim().slice(0, 160),
      date: item.date,
      amountMinor: Math.round(item.amountMinor),
      direction: item.direction,
      status: item.status,
      notes: item.notes.trim().slice(0, 240),
    }));
    const { error } = await supabase
      .from('statement_records')
      .update({ unidentified_items: cleaned })
      .eq('id', existing.id)
      .eq('owner_id', userId);
    if (error) throw error;

    await supabase.from('statement_audit_logs').insert({
      id: generateSafeId('aud'),
      owner_id: userId,
      statement_id: existing.id,
      action: 'unidentified_updated',
      reason: reason.trim().slice(0, 240),
      previous_status: existing.reconciliationStatus,
      new_status: existing.reconciliationStatus,
    });
  } catch (err) {
    handleSupabaseError(err, OperationType.UPDATE, `statement_records/${existing.id}`);
  }
}

export async function uploadStatementPdf(
  userId: string,
  statementId: string,
  file: File,
): Promise<StatementAttachment> {
  assertSupabaseConfigured();
  const validationError = validatePdfFile(file);
  if (validationError) throw new Error(validationError);

  const safeName = sanitizeStorageFileName(file.name);
  const storagePath = `${userId}/statements/${statementId}/${Date.now()}_${safeName}`;

  const { error } = await supabase.storage
    .from(SUPABASE_STORAGE_BUCKET)
    .upload(storagePath, file, { contentType: 'application/pdf', upsert: false });
  if (error) throw new Error(error.message || 'No se pudo subir el PDF del estado de cuenta.');

  const downloadUrl = await createPrivateSignedUrl(storagePath);

  return {
    fileName: file.name,
    storagePath,
    downloadUrl,
    contentType: 'application/pdf',
    sizeBytes: file.size,
    uploadedAt: new Date().toISOString(),
  };
}

export async function deleteStatementPdf(storagePath: string): Promise<void> {
  if (!storagePath || !isSupabaseConfigured) return;
  try {
    await supabase.storage.from(SUPABASE_STORAGE_BUCKET).remove([storagePath]);
  } catch {
    // Ignore missing object errors so metadata cleanup still completes cleanly
  }
}

export async function setStatementAttachmentAtomic(
  userId: string,
  existing: StatementRecord,
  attachment: StatementAttachment | null,
  reason: string,
): Promise<void> {
  assertSupabaseConfigured();
  const action: StatementAuditAction = attachment ? 'document_attached' : 'document_removed';
  try {
    const { error } = await supabase
      .from('statement_records')
      .update({ attachment })
      .eq('id', existing.id)
      .eq('owner_id', userId);
    if (error) throw error;

    await supabase.from('statement_audit_logs').insert({
      id: generateSafeId('aud'),
      owner_id: userId,
      statement_id: existing.id,
      action,
      reason: reason.trim().slice(0, 240),
    });
  } catch (err) {
    handleSupabaseError(err, OperationType.UPDATE, `statement_records/${existing.id}`);
  }
}

export async function deleteStatementIfUnreconciled(
  userId: string,
  statement: StatementRecord,
): Promise<void> {
  if (statement.reconciliationStatus === 'reconciled') {
    throw new Error('No se puede eliminar un estado de cuenta conciliado.');
  }
  if (statement.attachment?.storagePath) {
    await deleteStatementPdf(statement.attachment.storagePath);
  }
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('statement_records')
    .delete()
    .eq('id', statement.id)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.DELETE, `statement_records/${statement.id}`);
}
