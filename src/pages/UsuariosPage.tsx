import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Eye,
  Filter,
  History,
  Lock,
  Pause,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  Users,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import {
  SYSTEM_USER_ROLES,
  TEAM_USER_STATUSES,
  type SystemUserRole,
  type TeamUserRecord,
  type TeamUserStatus,
  type UserActivityKind,
} from '../types/workspace';
import {
  computeSystemRoleCounts,
  computeUsuariosKpis,
  filterTeamUsers,
  formatRelativeActivityTimestamp,
} from '../utils/usuariosView';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';
import { UserAvatar } from '../components/usuarios/UserAvatar';
import { UserFormModal } from '../components/usuarios/UserFormModal';
import {
  UserAccessModals,
  type UserAccessModalMode,
} from '../components/usuarios/UserAccessModals';

const ACTIVITY_DOT_CLASS: Record<UserActivityKind, string> = {
  session: 'bg-[#10B981]',
  profile: 'bg-[#1668E8]',
  expense: 'bg-[#7C3AED]',
  permissions: 'bg-[#06A4C6]',
  security: 'bg-[#D97706]',
  status: 'bg-[#6366F1]',
};

export function UsuariosPage() {
  const { teamUsers, userActivities, deleteTeamUser } = useApp();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | SystemUserRole>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TeamUserStatus>('ALL');
  const [filterOpen, setFilterOpen] = useState(false);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<TeamUserRecord | null>(null);
  const [defaultRole, setDefaultRole] = useState<SystemUserRole>('Usuario');
  const [accessMode, setAccessMode] = useState<UserAccessModalMode>(null);
  const [accessTargetUserId, setAccessTargetUserId] = useState<string | undefined>(undefined);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<TeamUserRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const newMenuRef = useRef<HTMLDivElement>(null);
  const filterMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!newMenuOpen && !filterOpen) return;
    function handleOutside(e: MouseEvent) {
      if (newMenuRef.current && !newMenuRef.current.contains(e.target as Node)) {
        setNewMenuOpen(false);
      }
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [filterOpen, newMenuOpen]);

  const kpis = useMemo(
    () =>
      computeUsuariosKpis({
        users: teamUsers,
        activities: userActivities,
      }),
    [teamUsers, userActivities],
  );

  const roleCounts = useMemo(() => computeSystemRoleCounts(teamUsers), [teamUsers]);

  const filteredUsers = useMemo(
    () =>
      filterTeamUsers({
        users: teamUsers,
        search,
        roleFilter,
        statusFilter,
      }),
    [roleFilter, search, statusFilter, teamUsers],
  );

  const pageSize = 5;
  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageUsers = filteredUsers.slice(startIdx, startIdx + pageSize);

  useEffect(() => {
    setPage(1);
  }, [search, roleFilter, statusFilter, teamUsers.length]);

  const openCreateModal = (role: SystemUserRole = 'Usuario') => {
    setEditingUser(null);
    setDefaultRole(role);
    setNewMenuOpen(false);
    setFormOpen(true);
  };

  const openEditModal = (member: TeamUserRecord) => {
    setEditingUser(member);
    setDefaultRole(member.role);
    setFormOpen(true);
  };

  const openAccessModal = (mode: UserAccessModalMode, userId?: string) => {
    setAccessTargetUserId(userId);
    setAccessMode(mode);
    setNewMenuOpen(false);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteUser) return;
    setDeleting(true);
    try {
      await deleteTeamUser(confirmDeleteUser);
      toast.success(`Usuario ${confirmDeleteUser.name} eliminado.`);
      setConfirmDeleteUser(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar el usuario.');
    } finally {
      setDeleting(false);
    }
  };

  const activeFilterCount =
    (roleFilter !== 'ALL' ? 1 : 0) + (statusFilter !== 'ALL' ? 1 : 0);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2B7FFF] to-[#0D5CE6] text-white shadow-md shadow-blue-600/25">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-[#0B2247] dark:text-white">
              Usuarios
            </h1>
            <p className="text-sm font-medium text-[#1E3A6D]/80 dark:text-slate-300">
              Administra los usuarios de tu cuenta
            </p>
          </div>
        </div>

        {/* + Nuevo Usuario Split CTA */}
        <div ref={newMenuRef} className="relative inline-flex self-start rounded-xl shadow-md shadow-blue-600/25 sm:self-auto">
          <button
            type="button"
            onClick={() => openCreateModal('Usuario')}
            className="inline-flex h-10 items-center gap-2 rounded-l-xl bg-gradient-to-r from-[#1D6FF2] to-[#0F5CE0] pr-3 pl-4 text-sm font-bold text-white transition-all hover:from-[#1660DC] hover:to-[#0C4CC4] cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.75]" />
            <span>Nuevo Usuario</span>
          </button>
          <button
            type="button"
            aria-label="Opciones rápidas de nuevo usuario"
            aria-expanded={newMenuOpen}
            onClick={() => setNewMenuOpen((prev) => !prev)}
            className="inline-flex h-10 items-center justify-center rounded-r-xl border-l border-white/20 bg-gradient-to-r from-[#0F5CE0] to-[#0C4CC4] px-2.5 text-white hover:brightness-110 cursor-pointer"
          >
            <ChevronDown className="h-4 w-4" />
          </button>

          {newMenuOpen && (
            <div className="absolute top-11 right-0 z-30 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => openCreateModal('Usuario')}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[#1D63DC]" />
                Nuevo Usuario estándar
              </button>
              <button
                type="button"
                onClick={() => openCreateModal('Invitado')}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5 text-cyan-600" />
                Invitar solo lectura
              </button>
              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
              <button
                type="button"
                onClick={() => openAccessModal('permissions')}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5 text-slate-500" />
                Gestionar Permisos
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4 Gradient KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Total Usuarios */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0C50AC] to-[#0D6AE7] p-4 text-white shadow-md shadow-blue-900/15">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15">
              <Users className="h-7 w-7 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-blue-100">Total Usuarios</p>
              <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-tight tabular-nums">
                {kpis.totalUsers}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-blue-100/95">
                ↑ +{kpis.recentUsersCount} vs. mes anterior
              </p>
            </div>
          </div>
        </div>

        {/* Card 2: Usuarios Activos */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#009451] to-[#00BA5E] p-4 text-white shadow-md shadow-emerald-900/15">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#00A457] shadow-xs">
              <CheckCircle2 className="h-7 w-7 stroke-[2.5]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-emerald-50">Usuarios Activos</p>
              <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-tight tabular-nums">
                {kpis.activeUsers}
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/30">
                  <div
                    className="h-full rounded-full bg-white transition-all"
                    style={{ width: `${kpis.activePercent}%` }}
                  />
                </div>
                <span className="truncate text-[11px] font-semibold text-emerald-50/95">
                  ↑ {kpis.activePercent}% del total
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: Usuarios Invitados */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#6B2FD9] to-[#8743F6] p-4 text-white shadow-md shadow-purple-900/15">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#7637E6] shadow-xs">
              <Pause className="h-6 w-6 fill-current" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-purple-100">Usuarios Invitados</p>
              <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-tight tabular-nums">
                {kpis.invitedUsers}
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/30">
                  <div
                    className="h-full rounded-full bg-white transition-all"
                    style={{ width: `${kpis.invitedPercent}%` }}
                  />
                </div>
                <span className="truncate text-[11px] font-semibold text-purple-100/95">
                  {kpis.invitedPercent}% del total
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 4: Última Actividad */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#06A4C6] to-[#0DC2E2] p-4 text-white shadow-md shadow-cyan-900/15">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#08A9CB] shadow-xs">
              <Clock className="h-6 w-6 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-cyan-50">Última Actividad</p>
              <p className="mt-0.5 truncate text-xl font-extrabold tracking-tight sm:text-[21px]">
                {kpis.latestActivityLabel}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Asymmetric Content Grid */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.6fr_0.95fr]">
        {/* Left Column: Lista de Usuarios + Permisos y Accesos */}
        <div className="space-y-4">
          {/* Lista de Usuarios Card */}
          <section
            aria-label="Lista de Usuarios"
            className="flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-[#1D63DC]" />
                <h2 className="text-[17px] font-bold tracking-tight text-[#0B2247] dark:text-white">
                  Lista de Usuarios
                </h2>
                {roleFilter !== 'ALL' && (
                  <span className="rounded-lg bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#1D63DC] dark:bg-blue-950/60 dark:text-blue-300">
                    {roleFilter}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar usuario..."
                    aria-label="Buscar usuario en la lista"
                    className="h-9 w-44 rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-8 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#1D63DC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:w-52"
                  />
                </div>

                {/* Filter Popover */}
                <div ref={filterMenuRef} className="relative">
                  <button
                    type="button"
                    aria-expanded={filterOpen}
                    onClick={() => setFilterOpen((prev) => !prev)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer ${
                      activeFilterCount > 0
                        ? 'border-[#1D63DC] bg-blue-50 text-[#1D63DC] dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'border-slate-200 bg-white text-[#0B2247] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Filter className="h-3.5 w-3.5" />
                    <span>Filtrar</span>
                    {activeFilterCount > 0 && (
                      <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#1D63DC] px-1 text-[10px] text-white">
                        {activeFilterCount}
                      </span>
                    )}
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  </button>

                  {filterOpen && (
                    <div className="absolute top-10 right-0 z-30 w-60 space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                      <div>
                        <label
                          htmlFor="usr-filter-role"
                          className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300"
                        >
                          Rol del sistema
                        </label>
                        <select
                          id="usr-filter-role"
                          value={roleFilter}
                          onChange={(e) =>
                            setRoleFilter(e.target.value as 'ALL' | SystemUserRole)
                          }
                          className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-[#0B2247] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        >
                          <option value="ALL">Todos los roles</option>
                          {SYSTEM_USER_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="usr-filter-status"
                          className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300"
                        >
                          Estado
                        </label>
                        <select
                          id="usr-filter-status"
                          value={statusFilter}
                          onChange={(e) =>
                            setStatusFilter(e.target.value as 'ALL' | TeamUserStatus)
                          }
                          className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-[#0B2247] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        >
                          <option value="ALL">Todos los estados</option>
                          {TEAM_USER_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRoleFilter('ALL');
                            setStatusFilter('ALL');
                            setSearch('');
                          }}
                          className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
                        >
                          Limpiar
                        </button>
                        <button
                          type="button"
                          onClick={() => setFilterOpen(false)}
                          className="rounded-lg bg-[#1D63DC] px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          Aplicar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {pageUsers.length === 0 ? (
              <div className="border-t border-slate-100 px-5 py-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                No se encontraron usuarios con los filtros actuales.
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-[#E6EFFC] text-left text-xs font-bold text-[#0B2247] dark:bg-slate-800/90 dark:text-slate-200">
                        <th className="px-5 py-2.5">Foto</th>
                        <th className="px-3 py-2.5">Nombre</th>
                        <th className="px-3 py-2.5">Correo Electrónico</th>
                        <th className="px-3 py-2.5">Rol</th>
                        <th className="px-3 py-2.5">Estado</th>
                        <th className="px-5 py-2.5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {pageUsers.map((member) => (
                        <tr
                          key={member.id}
                          className="transition-colors hover:bg-blue-50/40 dark:hover:bg-slate-800/50"
                        >
                          <td className="px-5 py-3">
                            <UserAvatar
                              name={member.name}
                              avatarColor={member.avatarColor}
                              avatarInitials={member.avatarInitials}
                              photoUrl={member.photoUrl}
                              size="md"
                            />
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <p className="text-[13px] font-bold text-[#0B2247] dark:text-white">
                              {member.name}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-[13px] font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {member.email}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
                                member.role === 'Invitado'
                                  ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300'
                                  : 'bg-[#DBEAFE] text-[#1D4ED8] dark:bg-blue-950/70 dark:text-blue-300'
                              }`}
                            >
                              {member.role}
                            </span>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                                member.status === 'Activo'
                                  ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : member.status === 'Pendiente'
                                    ? 'bg-[#FEF3C7] text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              }`}
                            >
                              {member.status === 'Activo' ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : member.status === 'Pendiente' ? (
                                <Clock className="h-3.5 w-3.5" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5" />
                              )}
                              {member.status}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                aria-label={`Editar usuario ${member.name}`}
                                onClick={() => openEditModal(member)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EBF3FF] text-[#1D63DC] transition-colors hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Eliminar usuario ${member.name}`}
                                disabled={Boolean(member.isPrimaryOwner)}
                                title={
                                  member.isPrimaryOwner
                                    ? 'El propietario principal no puede eliminarse'
                                    : `Eliminar a ${member.name}`
                                }
                                onClick={() => setConfirmDeleteUser(member)}
                                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                                  member.isPrimaryOwner
                                    ? 'bg-[#FEE2E2]/60 text-[#DC2626]/45 cursor-not-allowed dark:bg-rose-950/30 dark:text-rose-500/40'
                                    : 'bg-[#FEE2E2] text-[#DC2626] hover:bg-rose-200 dark:bg-rose-950/60 dark:text-rose-400 cursor-pointer'
                                }`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="divide-y divide-slate-100 border-t border-slate-100 md:hidden dark:divide-slate-800 dark:border-slate-800">
                  {pageUsers.map((member) => (
                    <div key={member.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar
                          name={member.name}
                          avatarColor={member.avatarColor}
                          avatarInitials={member.avatarInitials}
                          photoUrl={member.photoUrl}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#0B2247] dark:text-white">
                            {member.name}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {member.email}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-[#DBEAFE] px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300">
                              {member.role}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                member.status === 'Activo'
                                  ? 'bg-[#DCFCE7] text-[#15803D]'
                                  : member.status === 'Pendiente'
                                    ? 'bg-[#FEF3C7] text-[#B45309]'
                                    : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {member.status}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Editar ${member.name}`}
                          onClick={() => openEditModal(member)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EBF3FF] text-[#1D63DC] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Eliminar ${member.name}`}
                          disabled={Boolean(member.isPrimaryOwner)}
                          onClick={() => setConfirmDeleteUser(member)}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                            member.isPrimaryOwner
                              ? 'bg-[#FEE2E2]/60 text-[#DC2626]/40 cursor-not-allowed'
                              : 'bg-[#FEE2E2] text-[#DC2626] cursor-pointer'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-xs font-medium text-slate-600 dark:border-slate-800 dark:text-slate-400 sm:px-5">
              <span>
                {filteredUsers.length === 0
                  ? 'Mostrando 0 usuarios'
                  : `Mostrando ${startIdx + 1}–${startIdx + pageUsers.length} de ${filteredUsers.length} usuarios`}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Página anterior"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-[#1668E8] px-2 font-bold text-white tabular-nums">
                  {safePage}
                </span>
                <button
                  type="button"
                  aria-label="Página siguiente"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>

          {/* Permisos y Accesos Card */}
          <section
            aria-label="Permisos y Accesos"
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5"
          >
            <div className="mb-3.5 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#10B981]" />
              <h2 className="text-[17px] font-bold tracking-tight text-[#0B2247] dark:text-white">
                Permisos y Accesos
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <button
                type="button"
                onClick={() => openAccessModal('permissions')}
                className="flex flex-col items-center rounded-2xl border border-blue-200/80 bg-[#EFF6FF] p-3.5 text-center transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-sm dark:border-blue-900/60 dark:bg-blue-950/30 cursor-pointer"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1668E8] text-white shadow-xs">
                  <Settings className="h-5 w-5" />
                </span>
                <span className="mt-2.5 text-xs font-extrabold text-[#0B2247] dark:text-white">
                  Gestionar Permisos
                </span>
                <span className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                  Configura qué puede hacer cada usuario
                </span>
              </button>

              <button
                type="button"
                onClick={() => openAccessModal('password')}
                className="flex flex-col items-center rounded-2xl border border-emerald-200/80 bg-[#ECFDF5] p-3.5 text-center transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-sm dark:border-emerald-900/60 dark:bg-emerald-950/30 cursor-pointer"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#00A859] text-white shadow-xs">
                  <Lock className="h-5 w-5" />
                </span>
                <span className="mt-2.5 text-xs font-extrabold text-[#0B2247] dark:text-white">
                  Cambiar Contraseña
                </span>
                <span className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                  Actualiza las contraseñas de los usuarios
                </span>
              </button>

              <button
                type="button"
                onClick={() => openAccessModal('status')}
                className="flex flex-col items-center rounded-2xl border border-purple-200/80 bg-[#F5F3FF] p-3.5 text-center transition-all hover:-translate-y-0.5 hover:border-purple-300 hover:shadow-sm dark:border-purple-900/60 dark:bg-purple-950/30 cursor-pointer"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#6D28D9] text-white shadow-xs">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <span className="mt-2.5 text-xs font-extrabold text-[#0B2247] dark:text-white">
                  Activar / Desactivar
                </span>
                <span className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                  Controla el acceso de usuarios
                </span>
              </button>

              <button
                type="button"
                onClick={() => openAccessModal('history')}
                className="flex flex-col items-center rounded-2xl border border-cyan-200/80 bg-[#ECFEFF] p-3.5 text-center transition-all hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-sm dark:border-cyan-900/60 dark:bg-cyan-950/30 cursor-pointer"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#06A4C6] text-white shadow-xs">
                  <History className="h-5 w-5" />
                </span>
                <span className="mt-2.5 text-xs font-extrabold text-[#0B2247] dark:text-white">
                  Ver Historial
                </span>
                <span className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                  Consulta la actividad de los usuarios
                </span>
              </button>
            </div>
          </section>
        </div>

        {/* Right Column: Roles del Sistema + Actividad Reciente */}
        <div className="space-y-4">
          {/* Roles del Sistema */}
          <section
            aria-label="Roles del Sistema"
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5"
          >
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#1D63DC]" />
                <h2 className="text-[17px] font-bold tracking-tight text-[#0B2247] dark:text-white">
                  Roles del Sistema
                </h2>
              </div>
              {roleFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setRoleFilter('ALL')}
                  className="text-[11px] font-bold text-[#1D63DC] hover:underline dark:text-blue-400 cursor-pointer"
                >
                  Ver todos
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {/* Administrador */}
              <button
                type="button"
                onClick={() =>
                  setRoleFilter((prev) => (prev === 'Administrador' ? 'ALL' : 'Administrador'))
                }
                className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                  roleFilter === 'Administrador'
                    ? 'border-[#1D63DC] bg-blue-50/70 ring-1 ring-blue-300 dark:border-blue-500 dark:bg-blue-950/40'
                    : 'border-slate-100 bg-[#F8FAFD] hover:border-blue-200 dark:border-slate-800 dark:bg-slate-800/60'
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#F59E0B] dark:bg-amber-950/60">
                    <Crown className="h-5 w-5 fill-current" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#0B2247] dark:text-white">
                      Administrador
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                      Acceso total al sistema
                    </p>
                  </div>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1668E8] text-xs font-extrabold text-white tabular-nums">
                  {roleCounts.Administrador}
                </span>
              </button>

              {/* Usuario */}
              <button
                type="button"
                onClick={() =>
                  setRoleFilter((prev) => (prev === 'Usuario' ? 'ALL' : 'Usuario'))
                }
                className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                  roleFilter === 'Usuario'
                    ? 'border-[#1D63DC] bg-blue-50/70 ring-1 ring-blue-300 dark:border-blue-500 dark:bg-blue-950/40'
                    : 'border-slate-100 bg-[#F8FAFD] hover:border-blue-200 dark:border-slate-800 dark:bg-slate-800/60'
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF3FF] text-[#1668E8] dark:bg-blue-950/60 dark:text-blue-300">
                    <UserIcon className="h-5 w-5 fill-current" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#0B2247] dark:text-white">
                      Usuario
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                      Puede registrar gastos, consultar reportes y usar las funciones básicas.
                    </p>
                  </div>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1668E8] text-xs font-extrabold text-white tabular-nums">
                  {roleCounts.Usuario}
                </span>
              </button>

              {/* Invitado */}
              <button
                type="button"
                onClick={() =>
                  setRoleFilter((prev) => (prev === 'Invitado' ? 'ALL' : 'Invitado'))
                }
                className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                  roleFilter === 'Invitado'
                    ? 'border-[#1D63DC] bg-blue-50/70 ring-1 ring-blue-300 dark:border-blue-500 dark:bg-blue-950/40'
                    : 'border-slate-100 bg-[#F8FAFD] hover:border-blue-200 dark:border-slate-800 dark:bg-slate-800/60'
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0D6AE7] dark:bg-cyan-950/60 dark:text-cyan-300">
                    <Eye className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#0B2247] dark:text-white">
                      Invitado
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                      Solo puede ver la información.
                    </p>
                  </div>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1668E8] text-xs font-extrabold text-white tabular-nums">
                  {roleCounts.Invitado}
                </span>
              </button>
            </div>
          </section>

          {/* Actividad Reciente */}
          <section
            aria-label="Actividad Reciente"
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5"
          >
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-[#1D63DC]" />
                <h2 className="text-[17px] font-bold tracking-tight text-[#0B2247] dark:text-white">
                  Actividad Reciente
                </h2>
              </div>
              {userActivities.length > 3 && (
                <button
                  type="button"
                  onClick={() => openAccessModal('history')}
                  className="text-[11px] font-bold text-[#1D63DC] hover:underline dark:text-blue-400 cursor-pointer"
                >
                  Ver todo
                </button>
              )}
            </div>

            {userActivities.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                Sin actividad reciente registrada.
              </p>
            ) : (
              <ul className="space-y-3.5">
                {userActivities.slice(0, 4).map((act) => (
                  <li key={act.id} className="flex items-start gap-3">
                    <span
                      className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${
                        ACTIVITY_DOT_CLASS[act.kind] || 'bg-[#1668E8]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs leading-snug text-[#0B2247] dark:text-slate-100">
                        <strong className="font-extrabold">{act.actorName}</strong>{' '}
                        {act.actionLabel}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {formatRelativeActivityTimestamp(act.timestampIso)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Nuevo / Editar Usuario Modal */}
      <UserFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        editingUser={editingUser}
        defaultRole={defaultRole}
      />

      {/* Permisos y Accesos Modals */}
      <UserAccessModals
        mode={accessMode}
        onClose={() => setAccessMode(null)}
        initialUserId={accessTargetUserId}
      />

      {/* Confirm Delete Dialog */}
      <Dialog
        open={Boolean(confirmDeleteUser)}
        onOpenChange={(open) => !open && setConfirmDeleteUser(null)}
      >
        <DialogContent className="max-w-md border-slate-200 dark:border-slate-700">
          <DialogTitle className="text-base font-extrabold text-[#0B2247] dark:text-white">
            Eliminar usuario
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600 dark:text-slate-300">
            ¿Deseas eliminar a <strong>{confirmDeleteUser?.name}</strong> (
            {confirmDeleteUser?.email}) de la lista de usuarios? Esta acción quedará registrada en
            el historial de actividad.
          </DialogDescription>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteUser(null)}
              className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="h-9 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
            >
              {deleting ? 'Eliminando...' : 'Eliminar usuario'}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
