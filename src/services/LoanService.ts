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
  LOAN_CATEGORIES,
  LOAN_FREQUENCIES,
  LOAN_STATUSES,
  resolveLoanKindFromCategory,
  type LoanCategory,
  type LoanFrequency,
  type LoanPaymentRecord,
  type LoanPaymentType,
  type LoanRecord,
  type LoanStatus,
} from '../types/loan';
import {
  GENERAL_PAYMENT_METHODS,
  type GeneralPaymentMethod,
} from '../types/workspace';
import { generateSafeId } from '../utils/finance';
import { computeLoanPaymentBreakdown } from '../utils/loansView';

export interface SaveLoanInput {
  id?: string;
  name: string;
  lender: string;
  category: LoanCategory;
  currency: Currency;
  principalMinor: number;
  remainingBalanceMinor: number;
  annualInterestRate: number;
  installmentAmountMinor: number;
  termMonths: number;
  installmentsPaid: number;
  startDate: string;
  nextDueDate: string;
  frequency: LoanFrequency;
  status: LoanStatus;
  linkedCardId?: string;
  notes: string;
  idempotencyKey?: string;
}

export interface RecordLoanPaymentInput {
  loan: LoanRecord;
  date: string;
  amountMinor: number;
  paymentType: LoanPaymentType;
  paymentMethod: GeneralPaymentMethod;
  reference: string;
  notes: string;
  linkedExpenseId?: string;
  idempotencyKey: string;
}

export const LOANS_MIGRATION_SQL = `-- Ejecutar en Supabase SQL Editor para sincronizar Préstamos y Deudas en la nube
create table if not exists public.loans (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  lender text not null,
  category text not null default 'Préstamo personal',
  kind text not null default 'Préstamo',
  currency text not null default 'DOP' check (currency in ('DOP', 'USD')),
  principal_minor bigint not null check (principal_minor > 0),
  remaining_balance_minor bigint not null check (remaining_balance_minor >= 0),
  annual_interest_rate numeric(6, 2) not null default 0,
  installment_amount_minor bigint not null check (installment_amount_minor > 0),
  term_months integer not null default 1 check (term_months >= 1),
  installments_paid integer not null default 0 check (installments_paid >= 0),
  start_date text not null,
  next_due_date text not null,
  frequency text not null default 'Mensual',
  status text not null default 'Activo' check (status in ('Activo', 'Pendiente', 'Vencido', 'Pagado')),
  linked_card_id text,
  notes text not null default '',
  idempotency_key text not null,
  amount_unit text not null default 'minor',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, idempotency_key)
);
create index if not exists idx_loans_owner_due on public.loans (owner_id, next_due_date asc);

create table if not exists public.loan_payments (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  loan_id text not null references public.loans(id) on delete cascade,
  date text not null,
  billing_period text not null,
  amount_minor bigint not null check (amount_minor > 0),
  principal_paid_minor bigint not null default 0 check (principal_paid_minor >= 0),
  interest_paid_minor bigint not null default 0 check (interest_paid_minor >= 0),
  currency text not null default 'DOP' check (currency in ('DOP', 'USD')),
  payment_type text not null default 'Cuota',
  payment_method text not null default 'Transferencia bancaria',
  reference text not null default '',
  notes text not null default '',
  linked_expense_id text,
  idempotency_key text not null,
  amount_unit text not null default 'minor',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, idempotency_key)
);
create index if not exists idx_loan_pay_owner_date on public.loan_payments (owner_id, date desc);

alter table public.loans enable row level security;
alter table public.loan_payments enable row level security;

create policy loans_owner_select on public.loans for select using (auth.uid() = owner_id);
create policy loans_owner_insert on public.loans for insert with check (auth.uid() = owner_id);
create policy loans_owner_update on public.loans for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy loans_owner_delete on public.loans for delete using (auth.uid() = owner_id);

create policy loan_payments_owner_select on public.loan_payments for select using (auth.uid() = owner_id);
create policy loan_payments_owner_insert on public.loan_payments for insert with check (auth.uid() = owner_id);
create policy loan_payments_owner_update on public.loan_payments for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy loan_payments_owner_delete on public.loan_payments for delete using (auth.uid() = owner_id);`;

function isMissingLoanTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = String((error as { code?: unknown }).code ?? '');
  const message = String((error as { message?: unknown }).message ?? '');
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    /could not find the table|relation .* does not exist|schema cache/i.test(message)
  );
}

function loansStorageKey(userId: string): string {
  return `credicontrol_loans_v1_${userId}`;
}

function loanPaymentsStorageKey(userId: string): string {
  return `credicontrol_loan_payments_v1_${userId}`;
}

export function readLocalLoansFallback(userId: string): LoanRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(loansStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LoanRecord[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalLoansFallback(userId: string, loans: LoanRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(loansStorageKey(userId), JSON.stringify(loans));
  } catch {
    // ignore quota errors
  }
}

export function readLocalLoanPaymentsFallback(userId: string): LoanPaymentRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(loanPaymentsStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LoanPaymentRecord[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalLoanPaymentsFallback(userId: string, items: LoanPaymentRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(loanPaymentsStorageKey(userId), JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export function mapLoanRowToModel(id: string, data: Record<string, unknown>): LoanRecord {
  const rawCategory = String(data.category ?? 'Préstamo personal');
  const category: LoanCategory = LOAN_CATEGORIES.includes(rawCategory as LoanCategory)
    ? (rawCategory as LoanCategory)
    : 'Préstamo personal';
  const rawFreq = String(data.frequency ?? 'Mensual');
  const frequency: LoanFrequency = LOAN_FREQUENCIES.includes(rawFreq as LoanFrequency)
    ? (rawFreq as LoanFrequency)
    : 'Mensual';
  const rawStatus = String(data.status ?? 'Activo');
  const status: LoanStatus = LOAN_STATUSES.includes(rawStatus as LoanStatus)
    ? (rawStatus as LoanStatus)
    : 'Activo';

  return {
    id,
    ownerId: String(data.owner_id ?? data.ownerId ?? ''),
    name: String(data.name ?? ''),
    lender: String(data.lender ?? ''),
    category,
    kind: resolveLoanKindFromCategory(category),
    currency: data.currency === 'USD' ? 'USD' : 'DOP',
    principalMinor: Math.max(1, Math.round(Number(data.principal_minor ?? data.principalMinor ?? 100))),
    remainingBalanceMinor: Math.max(
      0,
      Math.round(Number(data.remaining_balance_minor ?? data.remainingBalanceMinor ?? 0)),
    ),
    annualInterestRate: Math.max(
      0,
      Number(data.annual_interest_rate ?? data.annualInterestRate ?? 0),
    ),
    installmentAmountMinor: Math.max(
      1,
      Math.round(Number(data.installment_amount_minor ?? data.installmentAmountMinor ?? 100)),
    ),
    termMonths: Math.max(1, Math.round(Number(data.term_months ?? data.termMonths ?? 1))),
    installmentsPaid: Math.max(
      0,
      Math.round(Number(data.installments_paid ?? data.installmentsPaid ?? 0)),
    ),
    startDate: String(data.start_date ?? data.startDate ?? ''),
    nextDueDate: String(data.next_due_date ?? data.nextDueDate ?? ''),
    frequency,
    status,
    linkedCardId:
      typeof data.linked_card_id === 'string' && data.linked_card_id
        ? data.linked_card_id
        : undefined,
    notes: String(data.notes ?? ''),
    idempotencyKey: String(data.idempotency_key ?? data.idempotencyKey ?? id),
    amountUnit: 'minor',
    createdAt: data.created_at ?? data.createdAt,
    updatedAt: data.updated_at ?? data.updatedAt,
  };
}

export function mapLoanPaymentRowToModel(
  id: string,
  data: Record<string, unknown>,
): LoanPaymentRecord {
  const rawType = String(data.payment_type ?? data.paymentType ?? 'Cuota');
  const paymentType: LoanPaymentType =
    rawType === 'Abono a capital' || rawType === 'Liquidación' ? rawType : 'Cuota';
  const rawMethod = String(data.payment_method ?? data.paymentMethod ?? 'Transferencia bancaria');
  const paymentMethod: GeneralPaymentMethod = GENERAL_PAYMENT_METHODS.includes(
    rawMethod as GeneralPaymentMethod,
  )
    ? (rawMethod as GeneralPaymentMethod)
    : 'Transferencia bancaria';

  return {
    id,
    ownerId: String(data.owner_id ?? data.ownerId ?? ''),
    loanId: String(data.loan_id ?? data.loanId ?? ''),
    date: String(data.date ?? ''),
    billingPeriod: String(data.billing_period ?? data.billingPeriod ?? String(data.date ?? '').slice(0, 7)),
    amountMinor: Math.max(0, Math.round(Number(data.amount_minor ?? data.amountMinor ?? 0))),
    principalPaidMinor: Math.max(
      0,
      Math.round(Number(data.principal_paid_minor ?? data.principalPaidMinor ?? 0)),
    ),
    interestPaidMinor: Math.max(
      0,
      Math.round(Number(data.interest_paid_minor ?? data.interestPaidMinor ?? 0)),
    ),
    currency: data.currency === 'USD' ? 'USD' : 'DOP',
    paymentType,
    paymentMethod,
    reference: String(data.reference ?? ''),
    notes: String(data.notes ?? ''),
    linkedExpenseId:
      typeof data.linked_expense_id === 'string' && data.linked_expense_id
        ? data.linked_expense_id
        : undefined,
    idempotencyKey: String(data.idempotency_key ?? data.idempotencyKey ?? id),
    amountUnit: 'minor',
    createdAt: data.created_at ?? data.createdAt,
    updatedAt: data.updated_at ?? data.updatedAt,
  };
}

export function subscribeToLoanCollections(
  userId: string,
  callbacks: {
    onLoans: (items: LoanRecord[]) => void;
    onLoanPayments: (items: LoanPaymentRecord[]) => void;
    onMigrationStatus: (pendingMigration: boolean) => void;
  },
): Unsubscribe {
  if (!isSupabaseConfigured) {
    callbacks.onLoans(readLocalLoansFallback(userId));
    callbacks.onLoanPayments(readLocalLoanPaymentsFallback(userId));
    callbacks.onMigrationStatus(false);
    return () => {};
  }

  let active = true;

  const fetchLoans = async () => {
    const { data, error } = await supabase
      .from('loans')
      .select('*')
      .eq('owner_id', userId)
      .order('next_due_date', { ascending: true })
      .limit(200);
    if (!active) return;
    if (error) {
      if (isMissingLoanTableError(error)) {
        callbacks.onMigrationStatus(true);
        callbacks.onLoans(readLocalLoansFallback(userId));
        return;
      }
      handleSupabaseError(error, OperationType.LIST, 'loans');
    }
    callbacks.onMigrationStatus(false);
    callbacks.onLoans(
      (data ?? []).map((r) => mapLoanRowToModel(String(r.id), r as Record<string, unknown>)),
    );
  };

  const fetchLoanPayments = async () => {
    const { data, error } = await supabase
      .from('loan_payments')
      .select('*')
      .eq('owner_id', userId)
      .order('date', { ascending: false })
      .limit(500);
    if (!active) return;
    if (error) {
      if (isMissingLoanTableError(error)) {
        callbacks.onMigrationStatus(true);
        callbacks.onLoanPayments(readLocalLoanPaymentsFallback(userId));
        return;
      }
      handleSupabaseError(error, OperationType.LIST, 'loan_payments');
    }
    callbacks.onLoanPayments(
      (data ?? []).map((r) => mapLoanPaymentRowToModel(String(r.id), r as Record<string, unknown>)),
    );
  };

  void Promise.allSettled([fetchLoans(), fetchLoanPayments()]);

  const filter = `owner_id=eq.${userId}`;
  const channel = supabase
    .channel(`loans:${userId}:${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'loans', filter },
      () => void fetchLoans().catch(() => {}),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'loan_payments', filter },
      () => void fetchLoanPayments().catch(() => {}),
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export async function saveLoanDoc(
  userId: string,
  input: SaveLoanInput,
  existing: LoanRecord | null,
): Promise<{ id: string; duplicate: boolean; storedLocally: boolean; record: LoanRecord }> {
  assertSupabaseConfigured();
  const rawKey = input.idempotencyKey || input.id || generateSafeId('loan');
  const docId = existing?.id || (rawKey.startsWith('loan_') ? rawKey : `loan_${rawKey}`);
  const kind = resolveLoanKindFromCategory(input.category);
  const nowIso = new Date().toISOString();

  const record: LoanRecord = {
    id: docId,
    ownerId: userId,
    name: input.name.trim().slice(0, 80),
    lender: input.lender.trim().slice(0, 80),
    category: input.category,
    kind,
    currency: input.currency,
    principalMinor: Math.max(1, Math.round(input.principalMinor)),
    remainingBalanceMinor: Math.max(0, Math.round(input.remainingBalanceMinor)),
    annualInterestRate: Math.max(0, Number(input.annualInterestRate || 0)),
    installmentAmountMinor: Math.max(1, Math.round(input.installmentAmountMinor)),
    termMonths: Math.max(1, Math.round(input.termMonths)),
    installmentsPaid: Math.max(0, Math.round(input.installmentsPaid)),
    startDate: input.startDate,
    nextDueDate: input.nextDueDate,
    frequency: input.frequency,
    status: input.remainingBalanceMinor <= 0 ? 'Pagado' : input.status,
    linkedCardId: input.linkedCardId || undefined,
    notes: input.notes.trim().slice(0, 400),
    idempotencyKey: docId,
    amountUnit: 'minor',
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  try {
    if (existing) {
      const { error } = await supabase
        .from('loans')
        .update({
          name: record.name,
          lender: record.lender,
          category: record.category,
          kind: record.kind,
          currency: record.currency,
          principal_minor: record.principalMinor,
          remaining_balance_minor: record.remainingBalanceMinor,
          annual_interest_rate: record.annualInterestRate,
          installment_amount_minor: record.installmentAmountMinor,
          term_months: record.termMonths,
          installments_paid: record.installmentsPaid,
          start_date: record.startDate,
          next_due_date: record.nextDueDate,
          frequency: record.frequency,
          status: record.status,
          linked_card_id: record.linkedCardId ?? null,
          notes: record.notes,
        })
        .eq('id', docId)
        .eq('owner_id', userId);
      if (error) throw error;
      return { id: docId, duplicate: false, storedLocally: false, record };
    }

    const { error } = await supabase.from('loans').insert({
      id: docId,
      owner_id: userId,
      name: record.name,
      lender: record.lender,
      category: record.category,
      kind: record.kind,
      currency: record.currency,
      principal_minor: record.principalMinor,
      remaining_balance_minor: record.remainingBalanceMinor,
      annual_interest_rate: record.annualInterestRate,
      installment_amount_minor: record.installmentAmountMinor,
      term_months: record.termMonths,
      installments_paid: record.installmentsPaid,
      start_date: record.startDate,
      next_due_date: record.nextDueDate,
      frequency: record.frequency,
      status: record.status,
      linked_card_id: record.linkedCardId ?? null,
      notes: record.notes,
      idempotency_key: docId,
      amount_unit: 'minor',
    });

    if (error) {
      if (isUniqueViolation(error)) {
        return { id: docId, duplicate: true, storedLocally: false, record };
      }
      throw error;
    }

    return { id: docId, duplicate: false, storedLocally: false, record };
  } catch (err) {
    if (isMissingLoanTableError(err)) {
      const current = readLocalLoansFallback(userId);
      if (!existing && current.some((l) => l.id === docId || l.idempotencyKey === docId)) {
        return { id: docId, duplicate: true, storedLocally: true, record };
      }
      const next = existing
        ? current.map((l) => (l.id === docId ? record : l))
        : [record, ...current];
      writeLocalLoansFallback(userId, next);
      return { id: docId, duplicate: false, storedLocally: true, record };
    }
    handleSupabaseError(
      err,
      existing ? OperationType.UPDATE : OperationType.CREATE,
      `loans/${docId}`,
    );
  }
}

export async function deleteLoanDoc(
  userId: string,
  loanId: string,
): Promise<{ storedLocally: boolean }> {
  assertSupabaseConfigured();
  try {
    const { error } = await supabase
      .from('loans')
      .delete()
      .eq('id', loanId)
      .eq('owner_id', userId);
    if (error) throw error;
    return { storedLocally: false };
  } catch (err) {
    if (isMissingLoanTableError(err)) {
      writeLocalLoansFallback(
        userId,
        readLocalLoansFallback(userId).filter((l) => l.id !== loanId),
      );
      writeLocalLoanPaymentsFallback(
        userId,
        readLocalLoanPaymentsFallback(userId).filter((p) => p.loanId !== loanId),
      );
      return { storedLocally: true };
    }
    handleSupabaseError(err, OperationType.DELETE, `loans/${loanId}`);
  }
}

export async function recordLoanPaymentAtomic(
  userId: string,
  input: RecordLoanPaymentInput,
): Promise<{
  id: string;
  duplicate: boolean;
  storedLocally: boolean;
  payment: LoanPaymentRecord;
  updatedLoan: LoanRecord;
}> {
  assertSupabaseConfigured();
  const payId = input.idempotencyKey.startsWith('lpay_')
    ? input.idempotencyKey
    : `lpay_${input.idempotencyKey}`;

  const breakdown = computeLoanPaymentBreakdown({
    loan: input.loan,
    amountMinor: input.amountMinor,
    paymentType: input.paymentType,
  });

  const nowIso = new Date().toISOString();
  const payment: LoanPaymentRecord = {
    id: payId,
    ownerId: userId,
    loanId: input.loan.id,
    date: input.date,
    billingPeriod: input.date.slice(0, 7),
    amountMinor: breakdown.effectiveAmountMinor,
    principalPaidMinor: breakdown.principalPaidMinor,
    interestPaidMinor: breakdown.interestPaidMinor,
    currency: input.loan.currency,
    paymentType: input.paymentType,
    paymentMethod: input.paymentMethod,
    reference: input.reference.trim().slice(0, 80),
    notes: input.notes.trim().slice(0, 400),
    linkedExpenseId: input.linkedExpenseId,
    idempotencyKey: payId,
    amountUnit: 'minor',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const updatedLoan: LoanRecord = {
    ...input.loan,
    remainingBalanceMinor: breakdown.nextRemainingBalanceMinor,
    installmentsPaid: breakdown.newInstallmentsPaid,
    nextDueDate: breakdown.nextDueDate,
    status: breakdown.nextStatus,
    updatedAt: nowIso,
  };

  try {
    const { error: insertErr } = await supabase.from('loan_payments').insert({
      id: payId,
      owner_id: userId,
      loan_id: input.loan.id,
      date: payment.date,
      billing_period: payment.billingPeriod,
      amount_minor: payment.amountMinor,
      principal_paid_minor: payment.principalPaidMinor,
      interest_paid_minor: payment.interestPaidMinor,
      currency: payment.currency,
      payment_type: payment.paymentType,
      payment_method: payment.paymentMethod,
      reference: payment.reference,
      notes: payment.notes,
      linked_expense_id: payment.linkedExpenseId ?? null,
      idempotency_key: payId,
      amount_unit: 'minor',
    });

    if (insertErr) {
      if (isUniqueViolation(insertErr)) {
        return {
          id: payId,
          duplicate: true,
          storedLocally: false,
          payment,
          updatedLoan: input.loan,
        };
      }
      throw insertErr;
    }

    const { error: updateErr } = await supabase
      .from('loans')
      .update({
        remaining_balance_minor: updatedLoan.remainingBalanceMinor,
        installments_paid: updatedLoan.installmentsPaid,
        next_due_date: updatedLoan.nextDueDate,
        status: updatedLoan.status,
      })
      .eq('id', input.loan.id)
      .eq('owner_id', userId);

    if (updateErr) {
      // Compensating rollback so payment never orphans loan balance
      await supabase.from('loan_payments').delete().eq('id', payId).eq('owner_id', userId);
      throw updateErr;
    }

    return { id: payId, duplicate: false, storedLocally: false, payment, updatedLoan };
  } catch (err) {
    if (isMissingLoanTableError(err)) {
      const existingPays = readLocalLoanPaymentsFallback(userId);
      if (existingPays.some((p) => p.id === payId || p.idempotencyKey === payId)) {
        return {
          id: payId,
          duplicate: true,
          storedLocally: true,
          payment,
          updatedLoan: input.loan,
        };
      }
      writeLocalLoanPaymentsFallback(userId, [payment, ...existingPays]);
      const currentLoans = readLocalLoansFallback(userId);
      writeLocalLoansFallback(
        userId,
        currentLoans.map((l) => (l.id === updatedLoan.id ? updatedLoan : l)),
      );
      return { id: payId, duplicate: false, storedLocally: true, payment, updatedLoan };
    }
    handleSupabaseError(err, OperationType.CREATE, `loan_payments/${payId}`);
  }
}

export async function deleteLoanPaymentAtomic(
  userId: string,
  payment: LoanPaymentRecord,
  loan: LoanRecord | undefined,
): Promise<{ storedLocally: boolean; restoredLoan?: LoanRecord }> {
  assertSupabaseConfigured();

  const restoredLoan: LoanRecord | undefined = loan
    ? {
        ...loan,
        remainingBalanceMinor: Math.min(
          loan.principalMinor,
          loan.remainingBalanceMinor + payment.principalPaidMinor,
        ),
        installmentsPaid:
          payment.paymentType === 'Abono a capital'
            ? loan.installmentsPaid
            : Math.max(0, loan.installmentsPaid - 1),
        status:
          loan.remainingBalanceMinor + payment.principalPaidMinor > 0 ? 'Activo' : loan.status,
      }
    : undefined;

  try {
    const { error: delErr } = await supabase
      .from('loan_payments')
      .delete()
      .eq('id', payment.id)
      .eq('owner_id', userId);
    if (delErr) throw delErr;

    if (restoredLoan) {
      const { error: updErr } = await supabase
        .from('loans')
        .update({
          remaining_balance_minor: restoredLoan.remainingBalanceMinor,
          installments_paid: restoredLoan.installmentsPaid,
          status: restoredLoan.status,
        })
        .eq('id', restoredLoan.id)
        .eq('owner_id', userId);
      if (updErr) throw updErr;
    }

    return { storedLocally: false, restoredLoan };
  } catch (err) {
    if (isMissingLoanTableError(err)) {
      writeLocalLoanPaymentsFallback(
        userId,
        readLocalLoanPaymentsFallback(userId).filter((p) => p.id !== payment.id),
      );
      if (restoredLoan) {
        writeLocalLoansFallback(
          userId,
          readLocalLoansFallback(userId).map((l) => (l.id === restoredLoan.id ? restoredLoan : l)),
        );
      }
      return { storedLocally: true, restoredLoan };
    }
    handleSupabaseError(err, OperationType.DELETE, `loan_payments/${payment.id}`);
  }
}
