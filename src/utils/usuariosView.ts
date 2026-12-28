import {
  DEFAULT_ROLE_PERMISSIONS,
  SYSTEM_USER_ROLES,
  TEAM_USER_STATUSES,
  type SystemUserRole,
  type TeamUserRecord,
  type TeamUserStatus,
  type UserActivityRecord,
} from '../types/workspace';

export const USER_AVATAR_PALETTE = [
  '#0D54B5',
  '#059669',
  '#6A2ED8',
  '#0EA5C6',
  '#1E3A8A',
  '#D97706',
] as const;

export interface UsuariosKpiSummary {
  totalUsers: number;
  activeUsers: number;
  activePercent: number;
  invitedUsers: number;
  invitedPercent: number;
  latestActivityLabel: string;
  recentUsersCount: number;
}

export function buildUserInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'US';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

export function formatRelativeActivityTimestamp(
  timestampIso: string,
  referenceIso = new Date().toISOString(),
): string {
  const parsed = Date.parse(timestampIso);
  if (Number.isNaN(parsed)) return 'Reciente';
  const target = new Date(parsed);
  const ref = new Date(Date.parse(referenceIso) || Date.now());

  const targetDay = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
  const refDay = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}-${String(ref.getDate()).padStart(2, '0')}`;

  const yesterdayDate = new Date(ref);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yestDay = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`;

  const timeStr = target.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  if (targetDay === refDay) return `Hoy, ${timeStr}`;
  if (targetDay === yestDay) return `Ayer, ${timeStr}`;
  return `${String(target.getDate()).padStart(2, '0')}/${String(target.getMonth() + 1).padStart(2, '0')}/${target.getFullYear()}`;
}

export function computeUsuariosKpis(params: {
  users: TeamUserRecord[];
  activities: UserActivityRecord[];
  referenceIso?: string;
}): UsuariosKpiSummary {
  const { users, activities, referenceIso } = params;
  const totalUsers = users.length;
  const activeUsers = users.filter((u) => u.status === 'Activo').length;
  const invitedUsers = users.filter((u) => u.role === 'Invitado').length;

  const activePercent = totalUsers > 0 ? Math.round((activeUsers / totalUsers) * 100) : 0;
  const invitedPercent = totalUsers > 0 ? Math.round((invitedUsers / totalUsers) * 100) : 0;

  const sortedActivities = [...activities].sort((a, b) =>
    b.timestampIso.localeCompare(a.timestampIso),
  );
  const latestActivityLabel =
    sortedActivities.length > 0
      ? formatRelativeActivityTimestamp(sortedActivities[0].timestampIso, referenceIso)
      : 'Sin actividad';

  const currentMonthPrefix = (referenceIso || new Date().toISOString()).slice(0, 7);
  const recentUsersCount = users.filter((u) => {
    const ts = typeof u.createdAt === 'string' ? u.createdAt : u.lastActiveAt;
    return typeof ts === 'string' && ts.startsWith(currentMonthPrefix);
  }).length;

  return {
    totalUsers,
    activeUsers,
    activePercent,
    invitedUsers,
    invitedPercent,
    latestActivityLabel,
    recentUsersCount,
  };
}

export function computeSystemRoleCounts(users: TeamUserRecord[]): Record<SystemUserRole, number> {
  const counts: Record<SystemUserRole, number> = {
    Administrador: 0,
    Usuario: 0,
    Invitado: 0,
  };
  for (const user of users) {
    if (counts[user.role] !== undefined) {
      counts[user.role]++;
    }
  }
  return counts;
}

export function filterTeamUsers(params: {
  users: TeamUserRecord[];
  search: string;
  roleFilter: 'ALL' | SystemUserRole;
  statusFilter: 'ALL' | TeamUserStatus;
}): TeamUserRecord[] {
  const { users, search, roleFilter, statusFilter } = params;
  const q = search.trim().toLowerCase();

  return users.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
    if (q) {
      const hay = `${u.name} ${u.email} ${u.role} ${u.status}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export interface ValidateTeamUserInput {
  name: string;
  email: string;
  role: SystemUserRole;
  status: TeamUserStatus;
  existingUsers: TeamUserRecord[];
  editingUserId?: string | null;
}

export function validateTeamUserForm(input: ValidateTeamUserInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const cleanName = input.name.trim();
  const cleanEmail = input.email.trim().toLowerCase();

  if (cleanName.length < 2) {
    errors.name = 'Ingresa un nombre completo (mínimo 2 caracteres).';
  } else if (cleanName.length > 80) {
    errors.name = 'El nombre no debe superar 80 caracteres.';
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    errors.email = 'Ingresa un correo electrónico válido.';
  } else if (cleanEmail.length > 120) {
    errors.email = 'El correo electrónico es demasiado largo.';
  } else {
    const duplicate = input.existingUsers.find(
      (u) => u.email.trim().toLowerCase() === cleanEmail && u.id !== input.editingUserId,
    );
    if (duplicate) {
      errors.email = 'Ya existe un usuario registrado con este correo electrónico.';
    }
  }

  if (!SYSTEM_USER_ROLES.includes(input.role)) {
    errors.role = 'Selecciona un rol válido.';
  }

  if (!TEAM_USER_STATUSES.includes(input.status)) {
    errors.status = 'Selecciona un estado válido.';
  }

  return errors;
}

export function countEnabledPermissions(user: TeamUserRecord): number {
  return Object.values(user.permissions || DEFAULT_ROLE_PERMISSIONS[user.role]).filter(Boolean)
    .length;
}
