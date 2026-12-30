-- =====================================================================
-- CrediControl (Mi Control Financiero) — Esquema completo para Supabase
-- Motor: PostgreSQL + Auth + Row Level Security (RLS) + Storage + Realtime
-- Ejecuta este archivo completo en: Supabase Dashboard -> SQL Editor
-- =====================================================================

-- 1. Función de actualización automática de updated_at
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 2. Preferencias del usuario
create table if not exists public.preferences (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Usuario',
  primary_currency text not null default 'DOP' check (primary_currency in ('DOP', 'USD')),
  alert_days_before_due integer not null default 7,
  low_availability_threshold integer not null default 25,
  notify_budget_80 boolean not null default true,
  notify_budget_100 boolean not null default true,
  notify_due_date boolean not null default true,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 3. Tarjetas de crédito
create table if not exists public.cards (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  bank text not null,
  brand text not null default 'Visa',
  last_four_digits text not null default '0000',
  credit_limit_minor bigint not null default 0,
  opening_balance_minor bigint not null default 0,
  currency text not null default 'DOP' check (currency in ('DOP', 'USD')),
  cutoff_day integer not null default 15 check (cutoff_day between 1 and 31),
  payment_due_day integer not null default 5 check (payment_due_day between 1 and 31),
  annual_interest_rate numeric not null default 0,
  color text not null default '#0F172A',
  status text not null default 'Activa',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_cards_owner on public.cards (owner_id);

-- 4. Ajustes auditados de saldo inicial de tarjeta
create table if not exists public.card_balance_adjustments (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  card_id text not null references public.cards(id) on delete cascade,
  previous_balance_minor bigint not null,
  new_balance_minor bigint not null,
  delta_minor bigint not null,
  currency text not null check (currency in ('DOP', 'USD')),
  reason text not null default '',
  created_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_card_adj_owner_card on public.card_balance_adjustments (owner_id, card_id, created_at desc);

-- 5. Consumos históricos compatibles (legacy)
create table if not exists public.expenses (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  card_id text not null references public.cards(id) on delete cascade,
  date text not null,
  billing_period text not null,
  merchant text not null default '',
  description text not null default '',
  category text not null default 'Otros',
  amount numeric not null default 0,
  currency text not null check (currency in ('DOP', 'USD')),
  type text not null default 'Compra',
  installments integer not null default 1,
  notes text not null default '',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_expenses_owner_card on public.expenses (owner_id, card_id);

-- 6. Transacciones canónicas auditables
create table if not exists public.transactions (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  card_id text not null references public.cards(id) on delete cascade,
  date text not null,
  billing_period text not null,
  merchant text not null default '',
  description text not null default '',
  category text not null default 'Otros',
  amount_minor bigint not null default 0,
  currency text not null check (currency in ('DOP', 'USD')),
  type text not null default 'Compra',
  direction text not null default 'charge' check (direction in ('charge', 'credit')),
  status text not null default 'Contabilizado',
  installment_count integer not null default 1,
  installments_paid integer not null default 0,
  idempotency_key text not null,
  related_transaction_id text,
  receipt jsonb,
  notes text not null default '',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, idempotency_key)
);
create index if not exists idx_tx_owner_date on public.transactions (owner_id, currency, date desc);
create index if not exists idx_tx_owner_card on public.transactions (owner_id, card_id);

create table if not exists public.transaction_audit_logs (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  transaction_id text not null references public.transactions(id) on delete cascade,
  action text not null,
  reason text not null default '',
  previous_status text,
  new_status text,
  previous_amount_minor bigint,
  new_amount_minor bigint,
  created_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_tx_audit_owner_tx on public.transaction_audit_logs (owner_id, transaction_id, created_at desc);

-- 7. Pagos a tarjetas
create table if not exists public.payments (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  card_id text not null references public.cards(id) on delete cascade,
  date text not null,
  billing_period text not null,
  amount_minor bigint not null default 0,
  currency text not null check (currency in ('DOP', 'USD')),
  method text not null default '',
  source_account text not null default '',
  reference text not null default '',
  status text not null default 'Contabilizado',
  idempotency_key text not null,
  receipt jsonb,
  notes text not null default '',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, idempotency_key)
);
create index if not exists idx_pay_owner_date on public.payments (owner_id, currency, date desc);
create index if not exists idx_pay_owner_card on public.payments (owner_id, card_id);

-- 8. Estados de cuenta y conciliación
create table if not exists public.statement_records (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  card_id text not null references public.cards(id) on delete cascade,
  period text not null,
  currency text not null check (currency in ('DOP', 'USD')),
  cycle_start_date text not null default '',
  cutoff_date text not null default '',
  due_date text not null default '',
  dates_confirmed_from_bank boolean not null default false,
  previous_balance_minor bigint not null default 0,
  bank_purchases_minor bigint not null default 0,
  bank_payments_minor bigint not null default 0,
  bank_credits_minor bigint not null default 0,
  bank_interest_minor bigint not null default 0,
  bank_fees_minor bigint not null default 0,
  bank_balance_at_cutoff_minor bigint not null default 0,
  minimum_payment_minor bigint,
  full_payment_to_avoid_interest_minor bigint,
  reconciliation_status text not null default 'pending' check (reconciliation_status in ('pending', 'in_review', 'reconciled')),
  unidentified_items jsonb not null default '[]'::jsonb,
  attachment jsonb,
  reconciled_snapshot jsonb,
  reconciled_at text,
  notes text not null default '',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_stmt_owner_card on public.statement_records (owner_id, card_id, period desc);

create table if not exists public.statement_audit_logs (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  statement_id text not null references public.statement_records(id) on delete cascade,
  action text not null,
  reason text not null default '',
  previous_status text,
  new_status text,
  previous_balance_minor bigint,
  new_balance_minor bigint,
  previous_cutoff_date text,
  new_cutoff_date text,
  created_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_stmt_audit_owner_stmt on public.statement_audit_logs (owner_id, statement_id, created_at desc);

-- 9. Presupuestos mensuales
create table if not exists public.budgets (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  month text not null,
  currency text not null check (currency in ('DOP', 'USD')),
  limit_amount numeric not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_budgets_owner_month on public.budgets (owner_id, month desc);

-- 10. Ingresos
create table if not exists public.incomes (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null default 'Otros',
  amount_minor bigint not null default 0,
  currency text not null check (currency in ('DOP', 'USD')),
  date text not null,
  billing_period text not null,
  frequency text not null default 'Único',
  description text not null default '',
  status text not null default 'Pendiente',
  reconciled boolean not null default false,
  idempotency_key text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, idempotency_key)
);
create index if not exists idx_incomes_owner_date on public.incomes (owner_id, currency, date desc);

create table if not exists public.income_audit_logs (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  income_id text not null references public.incomes(id) on delete cascade,
  action text not null,
  reason text not null default '',
  previous_status text,
  new_status text,
  previous_amount_minor bigint,
  new_amount_minor bigint,
  created_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_income_audit_owner on public.income_audit_logs (owner_id, income_id, created_at desc);

-- 11. Reservas de pagos
create table if not exists public.reserves (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  card_id text not null references public.cards(id) on delete cascade,
  target_amount_minor bigint not null default 0,
  accumulated_amount_minor bigint not null default 0,
  currency text not null check (currency in ('DOP', 'USD')),
  target_date text not null,
  status text not null default 'Activa',
  notes text not null default '',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_reserves_owner_card on public.reserves (owner_id, card_id);

create table if not exists public.reserve_movements (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  reserve_id text not null references public.reserves(id) on delete cascade,
  type text not null check (type in ('contribution', 'withdrawal', 'utilization')),
  amount_minor bigint not null default 0,
  currency text not null check (currency in ('DOP', 'USD')),
  date text not null,
  card_id text,
  payment_id text,
  idempotency_key text not null,
  notes text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, idempotency_key)
);
create index if not exists idx_res_mov_owner_res on public.reserve_movements (owner_id, reserve_id, date desc);

-- 12. Notificaciones y dispositivos
create table if not exists public.notifications (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  dedupe_key text not null,
  type text not null,
  severity text not null,
  title text not null,
  message text not null,
  entity_type text not null,
  entity_id text not null,
  period text not null default '',
  reference_date text not null default '',
  currency text,
  action_route text not null default '/notificaciones',
  read boolean not null default false,
  read_at text,
  source text not null default 'client_preview',
  push_status text not null default 'not_requested',
  push_detail text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_notif_owner_date on public.notifications (owner_id, created_at desc);

create table if not exists public.notification_devices (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  token text not null,
  platform text not null default 'web',
  device_label text not null default 'Dispositivo',
  user_agent text not null default '',
  is_standalone_pwa boolean not null default false,
  active boolean not null default true,
  last_seen_at text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_notif_dev_owner on public.notification_devices (owner_id);

-- 13. Gastos generales
create table if not exists public.general_expenses (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  date text not null,
  billing_period text not null,
  description text not null,
  merchant text not null default '',
  category text not null default 'Otros',
  amount_minor bigint not null default 0,
  currency text not null check (currency in ('DOP', 'USD')),
  payment_method text not null default 'Efectivo',
  card_id text references public.cards(id) on delete set null,
  recurrence text not null default 'Único',
  status text not null default 'Pagado',
  notes text not null default '',
  attachment_name text,
  idempotency_key text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, idempotency_key)
);
create index if not exists idx_gexp_owner_date on public.general_expenses (owner_id, date desc);

-- 14. Usuarios del equipo y registro de actividad
create table if not exists public.team_users (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  role text not null default 'Usuario',
  status text not null default 'Activo',
  avatar_color text not null default '#0D54B5',
  avatar_initials text not null default 'US',
  photo_url text,
  permissions jsonb not null default '{}'::jsonb,
  last_active_at text not null default '',
  notes text not null default '',
  is_primary_owner boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_team_users_owner on public.team_users (owner_id);

create table if not exists public.user_activities (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  actor_name text not null,
  action_label text not null,
  kind text not null default 'session',
  target_user_id text,
  timestamp_iso text not null,
  created_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_user_act_owner on public.user_activities (owner_id, timestamp_iso desc);

-- 15. Préstamos, Deudas y Financiamientos + Historial de Abonos/Pagos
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
create index if not exists idx_loan_pay_loan on public.loan_payments (owner_id, loan_id, date desc);

-- =====================================================================
-- Triggers de updated_at
-- =====================================================================
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'preferences', 'cards', 'expenses', 'transactions', 'payments',
    'statement_records', 'budgets', 'incomes', 'reserves',
    'notifications', 'notification_devices', 'general_expenses', 'team_users',
    'loans', 'loan_payments'
  ] loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I;', tbl, tbl);
    execute format(
      'create trigger trg_%I_updated_at before update on public.%I for each row execute function public.handle_updated_at();',
      tbl, tbl
    );
  end loop;
end $$;

-- =====================================================================
-- Row Level Security (RLS) estricto por usuario autenticado (owner_id)
-- =====================================================================
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'preferences', 'cards', 'card_balance_adjustments', 'expenses',
    'transactions', 'transaction_audit_logs', 'payments',
    'statement_records', 'statement_audit_logs', 'budgets',
    'incomes', 'income_audit_logs', 'reserves', 'reserve_movements',
    'notifications', 'notification_devices', 'general_expenses',
    'team_users', 'user_activities', 'loans', 'loan_payments'
  ] loop
    execute format('alter table public.%I enable row level security;', tbl);
    execute format('drop policy if exists %I_owner_select on public.%I;', tbl, tbl);
    execute format('drop policy if exists %I_owner_insert on public.%I;', tbl, tbl);
    execute format('drop policy if exists %I_owner_update on public.%I;', tbl, tbl);
    execute format('drop policy if exists %I_owner_delete on public.%I;', tbl, tbl);

    execute format(
      'create policy %I_owner_select on public.%I for select using (auth.uid() = owner_id);',
      tbl, tbl
    );
    execute format(
      'create policy %I_owner_insert on public.%I for insert with check (auth.uid() = owner_id);',
      tbl, tbl
    );
    execute format(
      'create policy %I_owner_update on public.%I for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);',
      tbl, tbl
    );
    execute format(
      'create policy %I_owner_delete on public.%I for delete using (auth.uid() = owner_id);',
      tbl, tbl
    );
  end loop;
end $$;

-- =====================================================================
-- Bucket privado de Storage para facturas y estados de cuenta PDF
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'credicontrol-files',
  'credicontrol-files',
  false,
  15728640,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists "credicontrol_files_select_own" on storage.objects;
drop policy if exists "credicontrol_files_insert_own" on storage.objects;
drop policy if exists "credicontrol_files_update_own" on storage.objects;
drop policy if exists "credicontrol_files_delete_own" on storage.objects;

create policy "credicontrol_files_select_own"
on storage.objects for select
using (bucket_id = 'credicontrol-files' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "credicontrol_files_insert_own"
on storage.objects for insert
with check (bucket_id = 'credicontrol-files' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "credicontrol_files_update_own"
on storage.objects for update
using (bucket_id = 'credicontrol-files' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "credicontrol_files_delete_own"
on storage.objects for delete
using (bucket_id = 'credicontrol-files' and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
-- Publicación de Realtime para sincronización en vivo entre dispositivos
-- =====================================================================
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'preferences', 'cards', 'expenses', 'transactions', 'payments',
    'statement_records', 'budgets', 'incomes', 'reserves',
    'notifications', 'notification_devices', 'general_expenses',
    'team_users', 'user_activities', 'loans', 'loan_payments'
  ] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I;', tbl);
    end if;
  end loop;
end $$;
