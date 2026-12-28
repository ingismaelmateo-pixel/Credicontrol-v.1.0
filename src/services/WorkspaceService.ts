import {
  assertSupabaseConfigured,
  handleSupabaseError,
  isSupabaseConfigured,
  isUniqueViolation,
  OperationType,
  supabase,
  type Unsubscribe,
} from '../lib/supabase';
import {
  EXPENSE_CATEGORIES,
  type Currency,
  type ExpenseCategory,
} from '../types/finance';
import {
  DEFAULT_ROLE_PERMISSIONS,
  EXPENSE_RECURRENCES,
  GENERAL_EXPENSE_STATUSES,
  GENERAL_PAYMENT_METHODS,
  SYSTEM_USER_ROLES,
  TEAM_USER_STATUSES,
  type ExpenseRecurrence,
  type GeneralExpenseRecord,
  type GeneralExpenseStatus,
  type GeneralPaymentMethod,
  type SystemUserRole,
  type TeamUserRecord,
  type TeamUserStatus,
  type UserActivityKind,
  type UserActivityRecord,
  type UserPermissionSet,
} from '../types/workspace';
import { generateSafeId } from '../utils/finance';
import { buildUserInitials } from '../utils/usuariosView';

export interface SaveGeneralExpenseInput {
  id?: string;
  date: string;
  description: string;
  merchant: string;
  category: ExpenseCategory;
  amountMinor: number;
  currency: Currency;
  paymentMethod: GeneralPaymentMethod;
  cardId?: string;
  recurrence: ExpenseRecurrence;
  status: GeneralExpenseStatus;
  notes: string;
  attachmentName?: string;
  idempotencyKey?: string;
}

export interface SaveTeamUserInput {
  id?: string;
  name: string;
  email: string;
  role: SystemUserRole;
  status: TeamUserStatus;
  avatarColor: string;
  photoUrl?: string;
  permissions: UserPermissionSet;
  notes: string;
  isPrimaryOwner?: boolean;
}

export interface CreateUserActivityInput {
  actorName: string;
  actionLabel: string;
  kind: UserActivityKind;
  targetUserId?: string;
  timestampIso?: string;
}

function normalizePermissions(raw: unknown, role: SystemUserRole): UserPermissionSet {
  const defaults = DEFAULT_ROLE_PERMISSIONS[role];
  if (!raw || typeof raw !== 'object') return { ...defaults };
  const obj = raw as Record<string, unknown>;
  return {
    canRegisterExpenses:
      typeof obj.canRegisterExpenses === 'boolean'
        ? obj.canRegisterExpenses
        : defaults.canRegisterExpenses,
    canViewReports:
      typeof obj.canViewReports === 'boolean' ? obj.canViewReports : defaults.canViewReports,
    canManageBudgets:
      typeof obj.canManageBudgets === 'boolean'
        ? obj.canManageBudgets
        : defaults.canManageBudgets,
    canManageCards:
      typeof obj.canManageCards === 'boolean' ? obj.canManageCards : defaults.canManageCards,
    canManageUsers:
      typeof obj.canManageUsers === 'boolean' ? obj.canManageUsers : defaults.canManageUsers,
    canExportData:
      typeof obj.canExportData === 'boolean' ? obj.canExportData : defaults.canExportData,
  };
}

export function mapGeneralExpenseRowToModel(
  id: string,
  data: Record<string, unknown>,
): GeneralExpenseRecord {
  const rawCat = String(data.category ?? 'Otros');
  const rawMethod = String(data.payment_method ?? data.paymentMethod ?? 'Efectivo');
  const rawRec = String(data.recurrence ?? 'Único');
  const rawStatus = String(data.status ?? 'Pagado');

  return {
    id,
    ownerId: String(data.owner_id ?? data.ownerId ?? ''),
    date: String(data.date ?? ''),
    billingPeriod: String(data.billing_period ?? data.billingPeriod ?? String(data.date ?? '').slice(0, 7)),
    description: String(data.description ?? ''),
    merchant: String(data.merchant ?? ''),
    category: EXPENSE_CATEGORIES.includes(rawCat as ExpenseCategory)
      ? (rawCat as ExpenseCategory)
      : 'Otros',
    amountMinor: Math.max(0, Math.round(Number(data.amount_minor ?? data.amount ?? 0))),
    currency: data.currency === 'USD' ? 'USD' : 'DOP',
    paymentMethod: GENERAL_PAYMENT_METHODS.includes(rawMethod as GeneralPaymentMethod)
      ? (rawMethod as GeneralPaymentMethod)
      : 'Efectivo',
    cardId:
      typeof data.card_id === 'string' && data.card_id
        ? data.card_id
        : typeof data.cardId === 'string' && data.cardId
          ? data.cardId
          : undefined,
    recurrence: EXPENSE_RECURRENCES.includes(rawRec as ExpenseRecurrence)
      ? (rawRec as ExpenseRecurrence)
      : 'Único',
    status: GENERAL_EXPENSE_STATUSES.includes(rawStatus as GeneralExpenseStatus)
      ? (rawStatus as GeneralExpenseStatus)
      : 'Pagado',
    notes: String(data.notes ?? ''),
    attachmentName:
      typeof data.attachment_name === 'string' && data.attachment_name
        ? data.attachment_name
        : typeof data.attachmentName === 'string' && data.attachmentName
          ? data.attachmentName
          : undefined,
    idempotencyKey: String(data.idempotency_key ?? data.idempotencyKey ?? id),
    amountUnit: 'minor',
    createdAt: data.created_at ?? data.createdAt,
    updatedAt: data.updated_at ?? data.updatedAt,
  };
}

export const mapFirestoreGeneralExpenseToModel = mapGeneralExpenseRowToModel;

export function mapTeamUserRowToModel(
  id: string,
  data: Record<string, unknown>,
): TeamUserRecord {
  const rawRole = String(data.role ?? 'Usuario');
  const role: SystemUserRole = SYSTEM_USER_ROLES.includes(rawRole as SystemUserRole)
    ? (rawRole as SystemUserRole)
    : 'Usuario';
  const rawStatus = String(data.status ?? 'Activo');
  const status: TeamUserStatus = TEAM_USER_STATUSES.includes(rawStatus as TeamUserStatus)
    ? (rawStatus as TeamUserStatus)
    : 'Activo';
  const name = String(data.name ?? 'Usuario');
  const avatarColor = String(data.avatar_color ?? data.avatarColor ?? '#0D54B5');
  const photoUrl = data.photo_url ?? data.photoUrl;

  return {
    id,
    ownerId: String(data.owner_id ?? data.ownerId ?? ''),
    name,
    email: String(data.email ?? ''),
    role,
    status,
    avatarColor: /^#[0-9a-fA-F]{6}$/.test(avatarColor) ? avatarColor : '#0D54B5',
    avatarInitials: String(data.avatar_initials ?? data.avatarInitials ?? buildUserInitials(name)),
    photoUrl: typeof photoUrl === 'string' && photoUrl ? photoUrl : undefined,
    permissions: normalizePermissions(data.permissions, role),
    lastActiveAt: String(data.last_active_at ?? data.lastActiveAt ?? new Date().toISOString()),
    notes: String(data.notes ?? ''),
    isPrimaryOwner: Boolean(data.is_primary_owner ?? data.isPrimaryOwner),
    createdAt: data.created_at ?? data.createdAt,
    updatedAt: data.updated_at ?? data.updatedAt,
  };
}

export const mapFirestoreTeamUserToModel = mapTeamUserRowToModel;

export function mapUserActivityRowToModel(
  id: string,
  data: Record<string, unknown>,
): UserActivityRecord {
  const targetUserId = data.target_user_id ?? data.targetUserId;
  return {
    id,
    ownerId: String(data.owner_id ?? data.ownerId ?? ''),
    actorName: String(data.actor_name ?? data.actorName ?? ''),
    actionLabel: String(data.action_label ?? data.actionLabel ?? ''),
    kind: (data.kind as UserActivityKind) ?? 'session',
    targetUserId: typeof targetUserId === 'string' && targetUserId ? targetUserId : undefined,
    timestampIso: String(data.timestamp_iso ?? data.timestampIso ?? new Date().toISOString()),
    createdAt: data.created_at ?? data.createdAt,
  };
}

export const mapFirestoreUserActivityToModel = mapUserActivityRowToModel;

export function subscribeToWorkspaceCollections(
  userId: string,
  callbacks: {
    onGeneralExpenses: (items: GeneralExpenseRecord[]) => void;
    onTeamUsers: (items: TeamUserRecord[]) => void;
    onUserActivities: (items: UserActivityRecord[]) => void;
  },
): Unsubscribe {
  if (!isSupabaseConfigured) {
    callbacks.onGeneralExpenses([]);
    callbacks.onTeamUsers([]);
    callbacks.onUserActivities([]);
    return () => {};
  }

  let active = true;

  const fetchExpenses = async () => {
    const { data, error } = await supabase
      .from('general_expenses')
      .select('*')
      .eq('owner_id', userId)
      .order('date', { ascending: false })
      .limit(400);
    if (!active) return;
    if (error) {
      handleSupabaseError(error, OperationType.LIST, 'general_expenses');
    }
    callbacks.onGeneralExpenses(
      (data ?? []).map((r) =>
        mapGeneralExpenseRowToModel(String(r.id), r as Record<string, unknown>),
      ),
    );
  };

  const fetchTeamUsers = async () => {
    const { data, error } = await supabase
      .from('team_users')
      .select('*')
      .eq('owner_id', userId)
      .limit(100);
    if (!active) return;
    if (error) {
      handleSupabaseError(error, OperationType.LIST, 'team_users');
    }
    const items = (data ?? [])
      .map((r) => mapTeamUserRowToModel(String(r.id), r as Record<string, unknown>))
      .sort((a, b) => {
        if (a.isPrimaryOwner && !b.isPrimaryOwner) return -1;
        if (!a.isPrimaryOwner && b.isPrimaryOwner) return 1;
        return a.name.localeCompare(b.name, 'es');
      });
    callbacks.onTeamUsers(items);
  };

  const fetchActivities = async () => {
    const { data, error } = await supabase
      .from('user_activities')
      .select('*')
      .eq('owner_id', userId)
      .order('timestamp_iso', { ascending: false })
      .limit(120);
    if (!active) return;
    if (error) {
      handleSupabaseError(error, OperationType.LIST, 'user_activities');
    }
    callbacks.onUserActivities(
      (data ?? []).map((r) =>
        mapUserActivityRowToModel(String(r.id), r as Record<string, unknown>),
      ),
    );
  };

  void Promise.allSettled([fetchExpenses(), fetchTeamUsers(), fetchActivities()]);

  const filter = `owner_id=eq.${userId}`;
  const channel = supabase
    .channel(`workspace:${userId}:${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'general_expenses', filter },
      () => void fetchExpenses().catch(() => {}),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'team_users', filter },
      () => void fetchTeamUsers().catch(() => {}),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'user_activities', filter },
      () => void fetchActivities().catch(() => {}),
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export async function saveGeneralExpenseDoc(
  userId: string,
  input: SaveGeneralExpenseInput,
  existing: GeneralExpenseRecord | null,
): Promise<{ id: string; duplicate: boolean }> {
  assertSupabaseConfigured();
  const rawKey = input.idempotencyKey || input.id || generateSafeId('gexp');
  const docId = existing?.id || (rawKey.startsWith('gexp_') ? rawKey : `gexp_${rawKey}`);
  const resolvedCardId =
    input.paymentMethod === 'Tarjeta de Crédito' && input.cardId ? input.cardId.trim() : null;

  try {
    if (existing) {
      const { error } = await supabase
        .from('general_expenses')
        .update({
          date: input.date,
          billing_period: input.date.slice(0, 7),
          description: input.description.trim().slice(0, 160),
          merchant: input.merchant.trim().slice(0, 80),
          category: input.category,
          amount_minor: Math.round(input.amountMinor),
          currency: input.currency,
          payment_method: input.paymentMethod,
          card_id: resolvedCardId,
          recurrence: input.recurrence,
          status: input.status,
          notes: input.notes.trim().slice(0, 400),
          attachment_name: (input.attachmentName || '').trim().slice(0, 160) || null,
        })
        .eq('id', docId)
        .eq('owner_id', userId);
      if (error) throw error;
      return { id: docId, duplicate: false };
    }

    const { error } = await supabase.from('general_expenses').insert({
      id: docId,
      owner_id: userId,
      date: input.date,
      billing_period: input.date.slice(0, 7),
      description: input.description.trim().slice(0, 160),
      merchant: input.merchant.trim().slice(0, 80),
      category: input.category,
      amount_minor: Math.round(input.amountMinor),
      currency: input.currency,
      payment_method: input.paymentMethod,
      card_id: resolvedCardId,
      recurrence: input.recurrence,
      status: input.status,
      notes: input.notes.trim().slice(0, 400),
      attachment_name: (input.attachmentName || '').trim().slice(0, 160) || null,
      idempotency_key: docId,
    });

    if (error) {
      if (isUniqueViolation(error)) {
        return { id: docId, duplicate: true };
      }
      throw error;
    }

    return { id: docId, duplicate: false };
  } catch (err) {
    handleSupabaseError(
      err,
      existing ? OperationType.UPDATE : OperationType.CREATE,
      `general_expenses/${docId}`,
    );
  }
}

export async function deleteGeneralExpenseDoc(
  userId: string,
  expenseId: string,
): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('general_expenses')
    .delete()
    .eq('id', expenseId)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.DELETE, `general_expenses/${expenseId}`);
}

export async function saveTeamUserDoc(
  userId: string,
  input: SaveTeamUserInput,
  existing: TeamUserRecord | null,
): Promise<string> {
  assertSupabaseConfigured();
  const docId = existing?.id || input.id || generateSafeId('usr');
  const safePhoto =
    input.photoUrl && /^https:\/\/.*/.test(input.photoUrl.trim())
      ? input.photoUrl.trim().slice(0, 1500)
      : null;
  const initials = buildUserInitials(input.name);
  const nowIso = new Date().toISOString();

  try {
    if (existing) {
      const { error } = await supabase
        .from('team_users')
        .update({
          name: input.name.trim().slice(0, 80),
          email: input.email.trim().toLowerCase().slice(0, 120),
          role: input.role,
          status: input.status,
          avatar_color: input.avatarColor,
          avatar_initials: initials,
          photo_url: safePhoto,
          permissions: normalizePermissions(input.permissions, input.role),
          last_active_at: existing.lastActiveAt || nowIso,
          notes: input.notes.trim().slice(0, 240),
          is_primary_owner: Boolean(existing.isPrimaryOwner),
        })
        .eq('id', docId)
        .eq('owner_id', userId);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('team_users').insert({
        id: docId,
        owner_id: userId,
        name: input.name.trim().slice(0, 80),
        email: input.email.trim().toLowerCase().slice(0, 120),
        role: input.role,
        status: input.status,
        avatar_color: input.avatarColor,
        avatar_initials: initials,
        photo_url: safePhoto,
        permissions: normalizePermissions(input.permissions, input.role),
        last_active_at: nowIso,
        notes: input.notes.trim().slice(0, 240),
        is_primary_owner: Boolean(input.isPrimaryOwner),
      });
      if (error) throw error;
    }
    return docId;
  } catch (err) {
    handleSupabaseError(
      err,
      existing ? OperationType.UPDATE : OperationType.CREATE,
      `team_users/${docId}`,
    );
  }
}

export async function deleteTeamUserDoc(
  userId: string,
  member: TeamUserRecord,
): Promise<void> {
  if (member.isPrimaryOwner) {
    throw new Error('No se puede eliminar al administrador principal de la cuenta.');
  }
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('team_users')
    .delete()
    .eq('id', member.id)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.DELETE, `team_users/${member.id}`);
}

export async function createUserActivityDoc(
  userId: string,
  input: CreateUserActivityInput,
): Promise<string> {
  assertSupabaseConfigured();
  const actId = generateSafeId('act');
  const { error } = await supabase.from('user_activities').insert({
    id: actId,
    owner_id: userId,
    actor_name: input.actorName.trim().slice(0, 80),
    action_label: input.actionLabel.trim().slice(0, 140),
    kind: input.kind,
    target_user_id: input.targetUserId ? input.targetUserId.slice(0, 128) : null,
    timestamp_iso: input.timestampIso || new Date().toISOString(),
  });
  if (error) handleSupabaseError(error, OperationType.CREATE, `user_activities/${actId}`);
  return actId;
}
