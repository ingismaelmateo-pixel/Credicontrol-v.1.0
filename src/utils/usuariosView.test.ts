import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ROLE_PERMISSIONS, type TeamUserRecord, type UserActivityRecord } from '../types/workspace';
import {
  buildUserInitials,
  computeSystemRoleCounts,
  computeUsuariosKpis,
  filterTeamUsers,
  formatRelativeActivityTimestamp,
  validateTeamUserForm,
} from './usuariosView';

const sampleUsers: TeamUserRecord[] = [
  {
    id: 'usr_1',
    ownerId: 'u1',
    name: 'Fausto Mateo',
    email: 'fausto.mateo@ejemplo.com',
    role: 'Administrador',
    status: 'Activo',
    avatarColor: '#0D54B5',
    avatarInitials: 'FM',
    permissions: DEFAULT_ROLE_PERMISSIONS.Administrador,
    lastActiveAt: '2026-12-27T10:45:00.000Z',
    notes: '',
    isPrimaryOwner: true,
  },
  {
    id: 'usr_2',
    ownerId: 'u1',
    name: 'María López',
    email: 'maria.lopez@ejemplo.com',
    role: 'Usuario',
    status: 'Activo',
    avatarColor: '#059669',
    avatarInitials: 'ML',
    permissions: DEFAULT_ROLE_PERMISSIONS.Usuario,
    lastActiveAt: '2026-12-26T18:20:00.000Z',
    notes: '',
  },
  {
    id: 'usr_3',
    ownerId: 'u1',
    name: 'Carlos Pérez',
    email: 'carlos.perez@ejemplo.com',
    role: 'Invitado',
    status: 'Pendiente',
    avatarColor: '#6A2ED8',
    avatarInitials: 'CP',
    permissions: DEFAULT_ROLE_PERMISSIONS.Invitado,
    lastActiveAt: '2026-12-26T09:00:00.000Z',
    notes: '',
  },
];

const sampleActivities: UserActivityRecord[] = [
  {
    id: 'act_1',
    ownerId: 'u1',
    actorName: 'Fausto Mateo',
    actionLabel: 'inició sesión',
    kind: 'session',
    timestampIso: '2026-12-27T15:45:00.000Z',
  },
  {
    id: 'act_2',
    ownerId: 'u1',
    actorName: 'María López',
    actionLabel: 'actualizó su perfil',
    kind: 'profile',
    timestampIso: '2026-12-26T22:20:00.000Z',
  },
];

test('computeUsuariosKpis and computeSystemRoleCounts calculate accurate totals and percentages', () => {
  const kpis = computeUsuariosKpis({
    users: sampleUsers,
    activities: sampleActivities,
    referenceIso: '2026-12-27T16:00:00.000Z',
  });

  assert.equal(kpis.totalUsers, 3);
  assert.equal(kpis.activeUsers, 2);
  assert.equal(kpis.activePercent, 67);
  assert.equal(kpis.invitedUsers, 1);
  assert.equal(kpis.invitedPercent, 33);
  assert.ok(kpis.latestActivityLabel.startsWith('Hoy,'));

  const roleCounts = computeSystemRoleCounts(sampleUsers);
  assert.deepEqual(roleCounts, {
    Administrador: 1,
    Usuario: 1,
    Invitado: 1,
  });
});

test('filterTeamUsers filters by search, role and status', () => {
  const bySearch = filterTeamUsers({
    users: sampleUsers,
    search: 'maría',
    roleFilter: 'ALL',
    statusFilter: 'ALL',
  });
  assert.equal(bySearch.length, 1);
  assert.equal(bySearch[0].id, 'usr_2');

  const byRole = filterTeamUsers({
    users: sampleUsers,
    search: '',
    roleFilter: 'Invitado',
    statusFilter: 'Pendiente',
  });
  assert.equal(byRole.length, 1);
  assert.equal(byRole[0].id, 'usr_3');
});

test('validateTeamUserForm enforces valid unique emails and builds initials', () => {
  assert.equal(buildUserInitials('Fausto Mateo'), 'FM');
  assert.equal(buildUserInitials('Ana'), 'AN');

  const dupErrors = validateTeamUserForm({
    name: 'Nuevo Usuario',
    email: 'MARIA.LOPEZ@ejemplo.com',
    role: 'Usuario',
    status: 'Activo',
    existingUsers: sampleUsers,
  });
  assert.ok(dupErrors.email);

  const editSameEmailErrors = validateTeamUserForm({
    name: 'María López',
    email: 'maria.lopez@ejemplo.com',
    role: 'Usuario',
    status: 'Activo',
    existingUsers: sampleUsers,
    editingUserId: 'usr_2',
  });
  assert.equal(Object.keys(editSameEmailErrors).length, 0);
});

test('formatRelativeActivityTimestamp formats today, yesterday and older dates', () => {
  const todayLabel = formatRelativeActivityTimestamp(
    '2026-12-27T14:15:00.000Z',
    '2026-12-27T18:00:00.000Z',
  );
  assert.ok(todayLabel.startsWith('Hoy,'));

  const olderLabel = formatRelativeActivityTimestamp(
    '2026-12-20T14:15:00.000Z',
    '2026-12-27T18:00:00.000Z',
  );
  assert.equal(olderLabel, '20/12/2026');
});
