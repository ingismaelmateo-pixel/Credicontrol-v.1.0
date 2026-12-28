import {
  assertSupabaseConfigured,
  handleSupabaseError,
  isSupabaseConfigured,
  OperationType,
  supabase,
  type Unsubscribe,
} from '../lib/supabase';
import type {
  BankStatement,
  CreditCard,
  Expense,
  MonthlyBudget,
  Payment,
  UserPreferences,
} from '../types/finance';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import type { IncomeRecord, ReserveRecord } from '../types/planning';
import type { StatementRecord } from '../types/statement';
import { fromMinorUnits } from '../utils/calculations';
import {
  buildCardDbRow,
  createCard as createCardService,
  deleteCard as deleteCardService,
  mapCardRowToModel,
  updateCard as updateCardService,
} from './CardService';
import { mapPaymentRowToModel, mapTransactionRowToModel } from './TransactionService';
import {
  mapIncomeRowToModel,
  mapReserveRowToModel,
  recordReserveCashflowAtomic,
} from './PlanningService';
import { mapStatementRowToModel, saveStatementAtomic } from './StatementService';
import type { CrediControlBackupPayloadV2 } from '../utils/backup';

export interface UserCollectionSubscriptions {
  onCards: (items: CreditCard[]) => void;
  onExpenses: (items: Expense[]) => void;
  onTransactions: (items: LedgerTransaction[]) => void;
  onPayments: (items: Payment[]) => void;
  onLedgerPayments: (items: LedgerPayment[]) => void;
  onStatements: (items: BankStatement[]) => void;
  onStatementRecords: (items: StatementRecord[]) => void;
  onBudgets: (items: MonthlyBudget[]) => void;
  onIncomes: (items: IncomeRecord[]) => void;
  onReserves: (items: ReserveRecord[]) => void;
  onPreferences: (prefs: UserPreferences | null) => void;
}

function mapExpenseRow(row: Record<string, unknown>): Expense {
  return {
    id: String(row.id ?? ''),
    ownerId: String(row.owner_id ?? ''),
    cardId: String(row.card_id ?? ''),
    date: String(row.date ?? ''),
    billingPeriod: String(row.billing_period ?? ''),
    merchant: String(row.merchant ?? ''),
    description: String(row.description ?? ''),
    category: (row.category as Expense['category']) ?? 'Otros',
    amount: Number(row.amount ?? 0),
    currency: row.currency === 'USD' ? 'USD' : 'DOP',
    type: (row.type as Expense['type']) ?? 'Compra',
    installments: Math.max(1, Math.round(Number(row.installments ?? 1))),
    notes: String(row.notes ?? ''),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapBudgetRow(row: Record<string, unknown>): MonthlyBudget {
  return {
    id: String(row.id ?? ''),
    ownerId: String(row.owner_id ?? ''),
    category: (row.category as MonthlyBudget['category']) ?? 'Otros',
    month: String(row.month ?? ''),
    currency: row.currency === 'USD' ? 'USD' : 'DOP',
    limitAmount: Number(row.limit_amount ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPreferencesRow(row: Record<string, unknown>): UserPreferences {
  const extra = (row.data && typeof row.data === 'object' ? row.data : {}) as Record<string, unknown>;
  return {
    id: 'preferences',
    ownerId: String(row.owner_id ?? ''),
    displayName: String(row.display_name ?? 'Usuario'),
    primaryCurrency: row.primary_currency === 'USD' ? 'USD' : 'DOP',
    alertDaysBeforeDue: Number(row.alert_days_before_due ?? 7),
    lowAvailabilityThreshold: Number(row.low_availability_threshold ?? 25),
    notifyBudget80: Boolean(row.notify_budget_80 ?? true),
    notifyBudget100: Boolean(row.notify_budget_100 ?? true),
    notifyDueDate: Boolean(row.notify_due_date ?? true),
    alertDaysBeforeCutoff:
      typeof extra.alertDaysBeforeCutoff === 'number' ? extra.alertDaysBeforeCutoff : undefined,
    inAppNotificationsEnabled:
      typeof extra.inAppNotificationsEnabled === 'boolean'
        ? extra.inAppNotificationsEnabled
        : undefined,
    pushNotificationsEnabled:
      typeof extra.pushNotificationsEnabled === 'boolean'
        ? extra.pushNotificationsEnabled
        : undefined,
    allowedHoursStart:
      typeof extra.allowedHoursStart === 'string' ? extra.allowedHoursStart : undefined,
    allowedHoursEnd: typeof extra.allowedHoursEnd === 'string' ? extra.allowedHoursEnd : undefined,
    notifyCutoffDate:
      typeof extra.notifyCutoffDate === 'boolean' ? extra.notifyCutoffDate : undefined,
    notifyUtilization50:
      typeof extra.notifyUtilization50 === 'boolean' ? extra.notifyUtilization50 : undefined,
    notifyUtilization80:
      typeof extra.notifyUtilization80 === 'boolean' ? extra.notifyUtilization80 : undefined,
    notifyLowAvailability:
      typeof extra.notifyLowAvailability === 'boolean' ? extra.notifyLowAvailability : undefined,
    notifyReserveIncomplete:
      typeof extra.notifyReserveIncomplete === 'boolean' ? extra.notifyReserveIncomplete : undefined,
    notifyPendingPayment:
      typeof extra.notifyPendingPayment === 'boolean' ? extra.notifyPendingPayment : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function ledgerPaymentToCompatRow(lp: LedgerPayment): Payment {
  return {
    id: lp.id,
    ownerId: lp.ownerId,
    cardId: lp.cardId,
    date: lp.date,
    billingPeriod: lp.billingPeriod,
    amount: fromMinorUnits(lp.amountMinor),
    currency: lp.currency,
    method: lp.method,
    reference: lp.reference,
    notes: lp.notes,
    createdAt: lp.createdAt,
    updatedAt: lp.updatedAt,
  };
}

function statementRecordToCompatRow(sr: StatementRecord): BankStatement {
  return {
    id: sr.id,
    ownerId: sr.ownerId,
    cardId: sr.cardId,
    period: sr.period,
    currency: sr.currency,
    previousBalance: fromMinorUnits(sr.previousBalanceMinor),
    bankBalanceAtCutoff: fromMinorUnits(sr.bankBalanceAtCutoffMinor),
    minimumPayment: sr.minimumPaymentMinor !== null ? fromMinorUnits(sr.minimumPaymentMinor) : 0,
    fullPaymentToAvoidInterest:
      sr.fullPaymentToAvoidInterestMinor !== null
        ? fromMinorUnits(sr.fullPaymentToAvoidInterestMinor)
        : 0,
    bankInterest: fromMinorUnits(sr.bankInterestMinor),
    bankFees: fromMinorUnits(sr.bankFeesMinor),
    bankCredits: fromMinorUnits(sr.bankCreditsMinor),
    cutoffDate: sr.cutoffDate,
    dueDate: sr.dueDate,
    notes: sr.notes,
    createdAt: sr.createdAt,
    updatedAt: sr.updatedAt,
  };
}

export function subscribeToUserData(
  userId: string,
  callbacks: UserCollectionSubscriptions,
): Unsubscribe {
  if (!isSupabaseConfigured) {
    callbacks.onCards([]);
    callbacks.onExpenses([]);
    callbacks.onTransactions([]);
    callbacks.onPayments([]);
    callbacks.onLedgerPayments([]);
    callbacks.onStatements([]);
    callbacks.onStatementRecords([]);
    callbacks.onBudgets([]);
    callbacks.onIncomes([]);
    callbacks.onReserves([]);
    callbacks.onPreferences(null);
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
    if (error) handleSupabaseError(error, OperationType.LIST, 'cards');
    callbacks.onCards((data ?? []).map((r) => mapCardRowToModel(String(r.id), r as Record<string, unknown>)));
  };

  const fetchExpenses = async () => {
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('owner_id', userId)
      .order('date', { ascending: false })
      .limit(500);
    if (!active) return;
    if (error) handleSupabaseError(error, OperationType.LIST, 'expenses');
    callbacks.onExpenses((data ?? []).map((r) => mapExpenseRow(r as Record<string, unknown>)));
  };

  const fetchTransactions = async () => {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('owner_id', userId)
      .order('date', { ascending: false })
      .limit(500);
    if (!active) return;
    if (error) handleSupabaseError(error, OperationType.LIST, 'transactions');
    callbacks.onTransactions(
      (data ?? []).map((r) => mapTransactionRowToModel(String(r.id), r as Record<string, unknown>)),
    );
  };

  const fetchPayments = async () => {
    const { data, error } = await supabase
      .from('payments')
      .select('*')
      .eq('owner_id', userId)
      .order('date', { ascending: false })
      .limit(500);
    if (!active) return;
    if (error) handleSupabaseError(error, OperationType.LIST, 'payments');
    const mappedLedger = (data ?? []).map((r) =>
      mapPaymentRowToModel(String(r.id), r as Record<string, unknown>),
    );
    callbacks.onLedgerPayments(mappedLedger);
    callbacks.onPayments(mappedLedger.map(ledgerPaymentToCompatRow));
  };

  const fetchStatements = async () => {
    const { data, error } = await supabase
      .from('statement_records')
      .select('*')
      .eq('owner_id', userId)
      .order('period', { ascending: false })
      .limit(250);
    if (!active) return;
    if (error) handleSupabaseError(error, OperationType.LIST, 'statement_records');
    const mapped = (data ?? []).map((r) =>
      mapStatementRowToModel(String(r.id), r as Record<string, unknown>),
    );
    callbacks.onStatementRecords(mapped);
    callbacks.onStatements(mapped.map(statementRecordToCompatRow));
  };

  const fetchBudgets = async () => {
    const { data, error } = await supabase
      .from('budgets')
      .select('*')
      .eq('owner_id', userId)
      .order('month', { ascending: false })
      .limit(200);
    if (!active) return;
    if (error) handleSupabaseError(error, OperationType.LIST, 'budgets');
    callbacks.onBudgets((data ?? []).map((r) => mapBudgetRow(r as Record<string, unknown>)));
  };

  const fetchIncomes = async () => {
    const { data, error } = await supabase
      .from('incomes')
      .select('*')
      .eq('owner_id', userId)
      .order('date', { ascending: false })
      .limit(300);
    if (!active) return;
    if (error) handleSupabaseError(error, OperationType.LIST, 'incomes');
    callbacks.onIncomes(
      (data ?? []).map((r) => mapIncomeRowToModel(String(r.id), r as Record<string, unknown>)),
    );
  };

  const fetchReserves = async () => {
    const { data, error } = await supabase
      .from('reserves')
      .select('*')
      .eq('owner_id', userId)
      .limit(100);
    if (!active) return;
    if (error) handleSupabaseError(error, OperationType.LIST, 'reserves');
    callbacks.onReserves(
      (data ?? []).map((r) => mapReserveRowToModel(String(r.id), r as Record<string, unknown>)),
    );
  };

  const fetchPreferences = async () => {
    const { data, error } = await supabase
      .from('preferences')
      .select('*')
      .eq('owner_id', userId)
      .maybeSingle();
    if (!active) return;
    if (error) handleSupabaseError(error, OperationType.GET, 'preferences');
    callbacks.onPreferences(data ? mapPreferencesRow(data as Record<string, unknown>) : null);
  };

  void Promise.allSettled([
    fetchCards(),
    fetchExpenses(),
    fetchTransactions(),
    fetchPayments(),
    fetchStatements(),
    fetchBudgets(),
    fetchIncomes(),
    fetchReserves(),
    fetchPreferences(),
  ]);

  const filter = `owner_id=eq.${userId}`;
  const channel = supabase
    .channel(`userdata:${userId}:${Date.now()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'cards', filter }, () => void fetchCards().catch(() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter }, () => void fetchExpenses().catch(() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter }, () => void fetchTransactions().catch(() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'payments', filter }, () => void fetchPayments().catch(() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'statement_records', filter }, () => void fetchStatements().catch(() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'budgets', filter }, () => void fetchBudgets().catch(() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'incomes', filter }, () => void fetchIncomes().catch(() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'reserves', filter }, () => void fetchReserves().catch(() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'preferences', filter }, () => void fetchPreferences().catch(() => {}))
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

// ---- Preferences ----
export async function savePreferencesDoc(
  userId: string,
  data: Omit<UserPreferences, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  _exists: boolean,
): Promise<void> {
  assertSupabaseConfigured();
  const extended: Record<string, unknown> = {};
  if (typeof data.alertDaysBeforeCutoff === 'number') {
    extended.alertDaysBeforeCutoff = Math.min(20, Math.max(1, Math.round(data.alertDaysBeforeCutoff)));
  }
  if (typeof data.inAppNotificationsEnabled === 'boolean') {
    extended.inAppNotificationsEnabled = data.inAppNotificationsEnabled;
  }
  if (typeof data.pushNotificationsEnabled === 'boolean') {
    extended.pushNotificationsEnabled = data.pushNotificationsEnabled;
  }
  if (typeof data.allowedHoursStart === 'string') {
    extended.allowedHoursStart = data.allowedHoursStart;
  }
  if (typeof data.allowedHoursEnd === 'string') {
    extended.allowedHoursEnd = data.allowedHoursEnd;
  }
  if (typeof data.notifyCutoffDate === 'boolean') {
    extended.notifyCutoffDate = data.notifyCutoffDate;
  }
  if (typeof data.notifyUtilization50 === 'boolean') {
    extended.notifyUtilization50 = data.notifyUtilization50;
  }
  if (typeof data.notifyUtilization80 === 'boolean') {
    extended.notifyUtilization80 = data.notifyUtilization80;
  }
  if (typeof data.notifyLowAvailability === 'boolean') {
    extended.notifyLowAvailability = data.notifyLowAvailability;
  }
  if (typeof data.notifyReserveIncomplete === 'boolean') {
    extended.notifyReserveIncomplete = data.notifyReserveIncomplete;
  }
  if (typeof data.notifyPendingPayment === 'boolean') {
    extended.notifyPendingPayment = data.notifyPendingPayment;
  }

  const { error } = await supabase.from('preferences').upsert(
    {
      owner_id: userId,
      display_name: data.displayName.trim(),
      primary_currency: data.primaryCurrency,
      alert_days_before_due: data.alertDaysBeforeDue,
      low_availability_threshold: data.lowAvailabilityThreshold,
      notify_budget_80: data.notifyBudget80,
      notify_budget_100: data.notifyBudget100,
      notify_due_date: data.notifyDueDate,
      data: extended,
    },
    { onConflict: 'owner_id' },
  );
  if (error) handleSupabaseError(error, OperationType.WRITE, 'preferences');
}

// ---- Cards (delegated to CardService) ----
export async function saveCardDoc(
  userId: string,
  card: Omit<CreditCard, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isUpdate: boolean,
  createdAt?: unknown,
): Promise<void> {
  if (isUpdate) {
    await updateCardService(userId, card, createdAt);
  } else {
    await createCardService(userId, card);
  }
}

export async function deleteCardDoc(userId: string, cardId: string): Promise<void> {
  await deleteCardService(userId, cardId);
}

// ---- Expenses ----
export async function saveExpenseDoc(
  userId: string,
  expense: Omit<Expense, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isUpdate: boolean,
): Promise<void> {
  assertSupabaseConfigured();
  const payload = {
    card_id: expense.cardId,
    date: expense.date,
    billing_period: expense.billingPeriod,
    merchant: expense.merchant.trim(),
    description: expense.description.trim(),
    category: expense.category,
    amount: Number(expense.amount),
    currency: expense.currency,
    type: expense.type,
    installments: Math.round(Number(expense.installments)),
    notes: expense.notes.trim(),
  };
  const { error } = isUpdate
    ? await supabase
        .from('expenses')
        .update(payload)
        .eq('id', expense.id)
        .eq('owner_id', userId)
    : await supabase.from('expenses').insert({
        id: expense.id,
        owner_id: userId,
        ...payload,
      });
  if (error) {
    handleSupabaseError(
      error,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `expenses/${expense.id}`,
    );
  }
}

export async function deleteExpenseDoc(userId: string, expenseId: string): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('expenses')
    .delete()
    .eq('id', expenseId)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.DELETE, `expenses/${expenseId}`);
}

// ---- Payments ----
export async function savePaymentDoc(
  userId: string,
  payment: Omit<Payment, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isUpdate: boolean,
): Promise<void> {
  assertSupabaseConfigured();
  const amountMinor = Math.round(Number(payment.amount) * 100);
  const payload = {
    card_id: payment.cardId,
    date: payment.date,
    billing_period: payment.billingPeriod,
    amount_minor: amountMinor,
    currency: payment.currency,
    method: payment.method.trim(),
    source_account: payment.method.trim(),
    reference: payment.reference.trim(),
    notes: payment.notes.trim(),
  };
  const { error } = isUpdate
    ? await supabase
        .from('payments')
        .update(payload)
        .eq('id', payment.id)
        .eq('owner_id', userId)
    : await supabase.from('payments').insert({
        id: payment.id,
        owner_id: userId,
        status: 'Contabilizado',
        idempotency_key: payment.id,
        ...payload,
      });
  if (error) {
    handleSupabaseError(
      error,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `payments/${payment.id}`,
    );
  }
}

export async function deletePaymentDoc(userId: string, paymentId: string): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('payments')
    .delete()
    .eq('id', paymentId)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.DELETE, `payments/${paymentId}`);
}

// ---- Statements ----
export async function saveStatementDoc(
  userId: string,
  statement: Omit<BankStatement, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isUpdate: boolean,
): Promise<void> {
  assertSupabaseConfigured();
  const payload = {
    card_id: statement.cardId,
    period: statement.period,
    currency: statement.currency,
    previous_balance_minor: Math.round(Number(statement.previousBalance) * 100),
    bank_balance_at_cutoff_minor: Math.round(Number(statement.bankBalanceAtCutoff) * 100),
    minimum_payment_minor: Math.round(Number(statement.minimumPayment) * 100),
    full_payment_to_avoid_interest_minor: Math.round(
      Number(statement.fullPaymentToAvoidInterest) * 100,
    ),
    bank_interest_minor: Math.round(Number(statement.bankInterest) * 100),
    bank_fees_minor: Math.round(Number(statement.bankFees) * 100),
    bank_credits_minor: Math.round(Number(statement.bankCredits) * 100),
    cutoff_date: statement.cutoffDate,
    due_date: statement.dueDate,
    notes: statement.notes.trim(),
  };
  const { error } = isUpdate
    ? await supabase
        .from('statement_records')
        .update(payload)
        .eq('id', statement.id)
        .eq('owner_id', userId)
    : await supabase.from('statement_records').insert({
        id: statement.id,
        owner_id: userId,
        ...payload,
      });
  if (error) {
    handleSupabaseError(
      error,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `statement_records/${statement.id}`,
    );
  }
}

export async function deleteStatementDoc(userId: string, statementId: string): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('statement_records')
    .delete()
    .eq('id', statementId)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.DELETE, `statement_records/${statementId}`);
}

// ---- Budgets ----
export async function saveBudgetDoc(
  userId: string,
  budget: Omit<MonthlyBudget, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isUpdate: boolean,
): Promise<void> {
  assertSupabaseConfigured();
  const payload = {
    category: budget.category,
    month: budget.month,
    currency: budget.currency,
    limit_amount: Number(budget.limitAmount),
  };
  const { error } = isUpdate
    ? await supabase
        .from('budgets')
        .update(payload)
        .eq('id', budget.id)
        .eq('owner_id', userId)
    : await supabase.from('budgets').insert({
        id: budget.id,
        owner_id: userId,
        ...payload,
      });
  if (error) {
    handleSupabaseError(
      error,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `budgets/${budget.id}`,
    );
  }
}

export async function deleteBudgetDoc(userId: string, budgetId: string): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('budgets')
    .delete()
    .eq('id', budgetId)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.DELETE, `budgets/${budgetId}`);
}

/**
 * Restores a validated CrediControl v2 backup into Supabase PostgreSQL.
 * Existing rows with the same ID are skipped (never overwritten) to protect audit trails.
 */
export async function restoreUserBackup(
  userId: string,
  backup: CrediControlBackupPayloadV2,
): Promise<{ imported: number; skipped: number }> {
  assertSupabaseConfigured();
  let imported = 0;
  let skipped = 0;

  try {
    // 1. Cards first (required by foreign keys on dependent tables)
    for (const card of backup.cards) {
      const { data: exists } = await supabase
        .from('cards')
        .select('id')
        .eq('id', card.id)
        .eq('owner_id', userId)
        .maybeSingle();
      if (exists) {
        skipped++;
        continue;
      }
      const { error } = await supabase.from('cards').insert(buildCardDbRow(userId, card));
      if (error) throw error;
      imported++;
    }

    // 2. Preferences (only create if absent)
    const { data: prefExists } = await supabase
      .from('preferences')
      .select('owner_id')
      .eq('owner_id', userId)
      .maybeSingle();
    if (!prefExists) {
      await savePreferencesDoc(userId, backup.preferences, false);
      imported++;
    } else {
      skipped++;
    }

    // 3. Monthly budgets
    for (const b of backup.budgets) {
      const { data: exists } = await supabase
        .from('budgets')
        .select('id')
        .eq('id', b.id)
        .eq('owner_id', userId)
        .maybeSingle();
      if (exists) {
        skipped++;
        continue;
      }
      await saveBudgetDoc(userId, b, false);
      imported++;
    }

    // 4. Incomes + initial audit entry
    for (const inc of backup.incomes) {
      const { data: exists } = await supabase
        .from('incomes')
        .select('id')
        .eq('id', inc.id)
        .eq('owner_id', userId)
        .maybeSingle();
      if (exists) {
        skipped++;
        continue;
      }
      const { error } = await supabase.from('incomes').insert({
        id: inc.id,
        owner_id: userId,
        name: inc.name.trim(),
        category: inc.category,
        amount_minor: Math.round(inc.amountMinor),
        currency: inc.currency,
        date: inc.date,
        billing_period: inc.billingPeriod,
        frequency: inc.frequency,
        description: inc.description.trim(),
        status: inc.status,
        reconciled: Boolean(inc.reconciled),
        idempotency_key: inc.idempotencyKey || inc.id,
      });
      if (error) throw error;
      await supabase.from('income_audit_logs').insert({
        id: `aud_${inc.id}_restored`,
        owner_id: userId,
        income_id: inc.id,
        action: 'created',
        reason: 'Restaurado desde respaldo JSON',
        new_status: inc.status,
        new_amount_minor: Math.round(inc.amountMinor),
      });
      imported++;
    }

    // 5. Transactions + initial audit entry
    for (const tx of backup.transactions) {
      const { data: exists } = await supabase
        .from('transactions')
        .select('id')
        .eq('id', tx.id)
        .eq('owner_id', userId)
        .maybeSingle();
      if (exists) {
        skipped++;
        continue;
      }
      const { error } = await supabase.from('transactions').insert({
        id: tx.id,
        owner_id: userId,
        card_id: tx.cardId,
        date: tx.date,
        billing_period: tx.billingPeriod,
        merchant: tx.merchant.trim(),
        description: tx.description.trim(),
        category: tx.category,
        amount_minor: Math.round(tx.amountMinor),
        currency: tx.currency,
        type: tx.type,
        direction: tx.direction,
        status: tx.status,
        installment_count: Math.max(1, Math.round(tx.installmentCount)),
        installments_paid: Math.min(
          Math.max(1, Math.round(tx.installmentCount)),
          Math.max(0, Math.round(tx.installmentsPaid)),
        ),
        idempotency_key: tx.idempotencyKey || tx.id,
        related_transaction_id: tx.relatedTransactionId || null,
        notes: tx.notes.trim(),
      });
      if (error) throw error;
      await supabase.from('transaction_audit_logs').insert({
        id: `aud_${tx.id}_restored`,
        owner_id: userId,
        transaction_id: tx.id,
        action: 'created',
        reason: 'Restaurado desde respaldo JSON',
        new_status: tx.status,
        new_amount_minor: Math.round(tx.amountMinor),
      });
      imported++;
    }

    // 6. Payments
    for (const pay of backup.payments) {
      const { data: exists } = await supabase
        .from('payments')
        .select('id')
        .eq('id', pay.id)
        .eq('owner_id', userId)
        .maybeSingle();
      if (exists) {
        skipped++;
        continue;
      }
      const { error } = await supabase.from('payments').insert({
        id: pay.id,
        owner_id: userId,
        card_id: pay.cardId,
        date: pay.date,
        billing_period: pay.billingPeriod,
        amount_minor: Math.round(pay.amountMinor),
        currency: pay.currency,
        method: pay.method.trim(),
        source_account: pay.sourceAccount.trim(),
        reference: pay.reference.trim(),
        status: pay.status,
        idempotency_key: pay.idempotencyKey || pay.id,
        notes: pay.notes.trim(),
      });
      if (error) throw error;
      imported++;
    }

    // 7. Statement records
    for (const stmt of backup.statementRecords) {
      const { data: exists } = await supabase
        .from('statement_records')
        .select('id')
        .eq('id', stmt.id)
        .eq('owner_id', userId)
        .maybeSingle();
      if (exists) {
        skipped++;
        continue;
      }
      await saveStatementAtomic(
        userId,
        {
          ...stmt,
          attachment: null,
        },
        null,
        'Restaurado desde respaldo JSON',
      );
      imported++;
    }

    // 8. Reserves (create with 0 accumulated, then append initial movement)
    for (const res of backup.reserves) {
      const { data: exists } = await supabase
        .from('reserves')
        .select('id')
        .eq('id', res.id)
        .eq('owner_id', userId)
        .maybeSingle();
      if (exists) {
        skipped++;
        continue;
      }
      const initialStatus =
        res.status === 'Completada' && res.accumulatedAmountMinor > 0 ? 'Activa' : res.status;
      const { error } = await supabase.from('reserves').insert({
        id: res.id,
        owner_id: userId,
        name: res.name.trim(),
        card_id: res.cardId,
        target_amount_minor: Math.round(res.targetAmountMinor),
        accumulated_amount_minor: 0,
        currency: res.currency,
        target_date: res.targetDate,
        status: initialStatus,
        notes: res.notes.trim(),
      });
      if (error) throw error;
      if (res.accumulatedAmountMinor > 0) {
        const movDate = res.targetDate || new Date().toISOString().slice(0, 10);
        await recordReserveCashflowAtomic(
          userId,
          res.id,
          'contribution',
          res.accumulatedAmountMinor,
          movDate,
          'Saldo acumulado restaurado desde respaldo JSON',
          `rest_${res.id}_init`,
        );
      }
      imported++;
    }

    return { imported, skipped };
  } catch (err) {
    handleSupabaseError(err, OperationType.WRITE, 'restore');
  }
}
