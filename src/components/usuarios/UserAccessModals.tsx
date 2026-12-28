import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  History,
  KeyRound,
  Mail,
  Save,
  Settings,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import {
  PERMISSION_DEFINITIONS,
  TEAM_USER_STATUSES,
  type TeamUserRecord,
  type TeamUserStatus,
  type UserActivityKind,
  type UserPermissionSet,
} from '../../types/workspace';
import { formatRelativeActivityTimestamp } from '../../utils/usuariosView';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { UserAvatar } from './UserAvatar';

export type UserAccessModalMode =
  | 'permissions'
  | 'password'
  | 'status'
  | 'history'
  | null;

interface UserAccessModalsProps {
  mode: UserAccessModalMode;
  onClose: () => void;
  initialUserId?: string;
}

const ACTIVITY_DOT_COLOR: Record<UserActivityKind, string> = {
  session: 'bg-emerald-500',
  profile: 'bg-[#1D63DC]',
  expense: 'bg-purple-600',
  permissions: 'bg-[#0EA5C6]',
  security: 'bg-amber-500',
  status: 'bg-indigo-600',
};

export function UserAccessModals({ mode, onClose, initialUserId }: UserAccessModalsProps) {
  const { teamUsers, userActivities, saveTeamUser, logUserActivity } = useApp();
  const { resetPassword } = useAuth();

  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [draftPerms, setDraftPerms] = useState<UserPermissionSet | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'ALL' | UserActivityKind>('ALL');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!mode) return;
    const defaultTarget =
      teamUsers.find((u) => u.id === initialUserId) || teamUsers[0] || null;
    if (defaultTarget) {
      setSelectedUserId(defaultTarget.id);
      setDraftPerms({ ...defaultTarget.permissions });
    } else {
      setSelectedUserId('');
      setDraftPerms(null);
    }
    setHistoryFilter('ALL');
  }, [initialUserId, mode, teamUsers]);

  const selectedUser: TeamUserRecord | null = useMemo(
    () => teamUsers.find((u) => u.id === selectedUserId) || null,
    [selectedUserId, teamUsers],
  );

  const handleSelectUser = (nextId: string) => {
    setSelectedUserId(nextId);
    const found = teamUsers.find((u) => u.id === nextId);
    if (found) {
      setDraftPerms({ ...found.permissions });
    }
  };

  const handleSavePermissions = async () => {
    if (!selectedUser || !draftPerms) return;
    setSaving(true);
    try {
      await saveTeamUser(
        {
          id: selectedUser.id,
          name: selectedUser.name,
          email: selectedUser.email,
          role: selectedUser.role,
          status: selectedUser.status,
          avatarColor: selectedUser.avatarColor,
          photoUrl: selectedUser.photoUrl,
          permissions: draftPerms,
          notes: selectedUser.notes,
          isPrimaryOwner: selectedUser.isPrimaryOwner,
        },
        selectedUser,
        'actualizó sus permisos',
      );
      toast.success(`Permisos actualizados para ${selectedUser.name}.`);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudieron guardar los permisos.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!selectedUser) return;
    setSaving(true);
    try {
      const res = await resetPassword(selectedUser.email);
      if (!res.ok) {
        toast.error(res.error || 'No se pudo enviar el correo de recuperación.');
        return;
      }
      await logUserActivity({
        actorName: selectedUser.name,
        actionLabel: 'solicitó cambio de contraseña',
        kind: 'security',
        targetUserId: selectedUser.id,
      });
      toast.success(`Enlace de cambio de contraseña enviado a ${selectedUser.email}.`);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo procesar la solicitud.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateMemberStatus = async (member: TeamUserRecord, nextStatus: TeamUserStatus) => {
    if (member.status === nextStatus) return;
    if (member.isPrimaryOwner && nextStatus !== 'Activo') {
      toast.error('No se puede desactivar al administrador principal de la cuenta.');
      return;
    }
    setSaving(true);
    try {
      await saveTeamUser(
        {
          id: member.id,
          name: member.name,
          email: member.email,
          role: member.role,
          status: nextStatus,
          avatarColor: member.avatarColor,
          photoUrl: member.photoUrl,
          permissions: member.permissions,
          notes: member.notes,
          isPrimaryOwner: member.isPrimaryOwner,
        },
        member,
        `cambió su estado a ${nextStatus}`,
      );
      toast.success(`${member.name} ahora está ${nextStatus.toLowerCase()}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar el estado.');
    } finally {
      setSaving(false);
    }
  };

  const filteredActivities = useMemo(
    () =>
      historyFilter === 'ALL'
        ? userActivities
        : userActivities.filter((a) => a.kind === historyFilter),
    [historyFilter, userActivities],
  );

  const headerMeta =
    mode === 'permissions'
      ? {
          icon: Settings,
          title: 'Gestionar Permisos',
          subtitle: 'Configura qué módulos y acciones puede ejecutar cada usuario.',
        }
      : mode === 'password'
        ? {
            icon: KeyRound,
            title: 'Cambiar Contraseña',
            subtitle: 'Envía un enlace seguro de restablecimiento al correo del usuario.',
          }
        : mode === 'status'
          ? {
              icon: ShieldCheck,
              title: 'Activar / Desactivar Usuarios',
              subtitle: 'Controla el acceso inmediato de cada miembro de la cuenta.',
            }
          : {
              icon: History,
              title: 'Historial de Actividad',
              subtitle: 'Auditoría cronológica de inicios de sesión, cambios y accesos.',
            };

  const HeaderIcon = headerMeta.icon;

  return (
    <Dialog open={Boolean(mode)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl overflow-hidden border-slate-200/90 p-0 dark:border-slate-700 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
        <div className="bg-gradient-to-r from-[#0A2558] via-[#1346A8] to-[#1D63DC] px-6 py-5 text-white">
          <div className="flex items-center gap-3.5 pr-8">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
              <HeaderIcon className="h-5 w-5 text-white" />
            </div>
            <div>
              <DialogTitle className="text-lg font-extrabold tracking-tight text-white">
                {headerMeta.title}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs text-blue-100/90">
                {headerMeta.subtitle}
              </DialogDescription>
            </div>
          </div>
        </div>

        <div className="max-h-[76vh] space-y-4 overflow-y-auto px-6 py-5">
          {mode === 'permissions' && (
            <>
              <div>
                <label
                  htmlFor="perm-user-select"
                  className="mb-1.5 block text-xs font-bold text-[#0F2749] dark:text-slate-200"
                >
                  Seleccionar usuario
                </label>
                <select
                  id="perm-user-select"
                  value={selectedUserId}
                  onChange={(e) => handleSelectUser(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0B2247] focus:border-[#1D63DC] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {teamUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} · {u.role} ({u.email})
                    </option>
                  ))}
                </select>
              </div>

              {selectedUser && draftPerms && (
                <div className="space-y-2">
                  {PERMISSION_DEFINITIONS.map((perm) => {
                    const checked = draftPerms[perm.key];
                    const locked = Boolean(
                      selectedUser.isPrimaryOwner && perm.key === 'canManageUsers',
                    );
                    return (
                      <label
                        key={perm.key}
                        className={`flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/60 ${
                          locked ? 'opacity-75' : 'cursor-pointer hover:bg-blue-50/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0B2247] dark:text-white">
                            {perm.label}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {perm.description}
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          disabled={locked}
                          checked={checked}
                          onChange={() =>
                            setDraftPerms((prev) =>
                              prev ? { ...prev, [perm.key]: !prev[perm.key] } : prev,
                            )
                          }
                          className="h-4 w-4 shrink-0 rounded border-slate-300 text-[#1D63DC]"
                        />
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={saving || !selectedUser}
                  onClick={() => void handleSavePermissions()}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#1D6FF2] to-[#0E5CE0] px-5 text-xs font-bold text-white shadow-md shadow-blue-600/25 hover:from-[#1660DC] hover:to-[#0C4CC4] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Guardando...' : 'Guardar Permisos'}
                </button>
              </div>
            </>
          )}

          {mode === 'password' && (
            <>
              <div>
                <label
                  htmlFor="pwd-user-select"
                  className="mb-1.5 block text-xs font-bold text-[#0F2749] dark:text-slate-200"
                >
                  Usuario destinatario
                </label>
                <select
                  id="pwd-user-select"
                  value={selectedUserId}
                  onChange={(e) => handleSelectUser(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0B2247] focus:border-[#1D63DC] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {teamUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.email})
                    </option>
                  ))}
                </select>
              </div>

              {selectedUser && (
                <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 p-4 dark:border-blue-900 dark:bg-blue-950/30">
                  <div className="flex items-start gap-3">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#1D63DC]" />
                    <div className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      Se enviará un enlace oficial de Supabase Auth a{' '}
                      <strong className="text-[#0B2247] dark:text-white">
                        {selectedUser.email}
                      </strong>{' '}
                      para que establezca una nueva contraseña de forma privada.
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={saving || !selectedUser}
                  onClick={() => void handleSendPasswordReset()}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#1D6FF2] to-[#0E5CE0] px-5 text-xs font-bold text-white shadow-md shadow-blue-600/25 hover:from-[#1660DC] hover:to-[#0C4CC4] disabled:opacity-50 cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {saving ? 'Enviando...' : 'Enviar enlace de cambio'}
                </button>
              </div>
            </>
          )}

          {mode === 'status' && (
            <>
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                {teamUsers.map((member) => (
                  <div
                    key={member.id}
                    className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <UserAvatar
                        name={member.name}
                        avatarColor={member.avatarColor}
                        avatarInitials={member.avatarInitials}
                        photoUrl={member.photoUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-[#0B2247] dark:text-white">
                          {member.name}
                          {member.isPrimaryOwner && (
                            <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              Principal
                            </span>
                          )}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {member.email} · {member.role}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {TEAM_USER_STATUSES.map((st) => {
                        const active = member.status === st;
                        const locked = Boolean(member.isPrimaryOwner && st !== 'Activo');
                        return (
                          <button
                            key={st}
                            type="button"
                            disabled={saving || locked}
                            onClick={() => void handleUpdateMemberStatus(member, st)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                              locked ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'
                            } ${
                              active
                                ? st === 'Activo'
                                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : st === 'Pendiente'
                                    ? 'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {st === 'Activo' ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : st === 'Pendiente' ? (
                              <Clock className="h-3 w-3" />
                            ) : (
                              <XCircle className="h-3 w-3" />
                            )}
                            {st}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  Listo
                </button>
              </div>
            </>
          )}

          {mode === 'history' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {filteredActivities.length} registros
                </span>
                <select
                  aria-label="Filtrar historial por tipo"
                  value={historyFilter}
                  onChange={(e) => setHistoryFilter(e.target.value as 'ALL' | UserActivityKind)}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0B2247] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="ALL">Toda la actividad</option>
                  <option value="session">Inicios de sesión</option>
                  <option value="profile">Perfil y registros</option>
                  <option value="permissions">Permisos</option>
                  <option value="security">Seguridad</option>
                  <option value="status">Estados y bajas</option>
                  <option value="expense">Gastos</option>
                </select>
              </div>

              {filteredActivities.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                  No hay eventos registrados para este filtro.
                </div>
              ) : (
                <ul className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
                  {filteredActivities.map((act) => (
                    <li
                      key={act.id}
                      className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <span
                        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                          ACTIVITY_DOT_COLOR[act.kind] || 'bg-blue-600'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-[#0B2247] dark:text-slate-100">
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

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
