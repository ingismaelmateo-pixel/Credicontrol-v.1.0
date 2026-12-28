import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Eye,
  FileText,
  Image as ImageIcon,
  Mail,
  Save,
  ShieldCheck,
  User as UserIcon,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../../context/AppContext';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_DEFINITIONS,
  SYSTEM_USER_ROLES,
  TEAM_USER_STATUSES,
  type SystemUserRole,
  type TeamUserRecord,
  type TeamUserStatus,
  type UserPermissionSet,
} from '../../types/workspace';
import {
  buildUserInitials,
  USER_AVATAR_PALETTE,
  validateTeamUserForm,
} from '../../utils/usuariosView';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { UserAvatar } from './UserAvatar';

interface UserFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingUser: TeamUserRecord | null;
  defaultRole?: SystemUserRole;
}

const ROLE_META: Record<
  SystemUserRole,
  { subtitle: string; icon: typeof Crown; accentClass: string }
> = {
  Administrador: {
    subtitle: 'Acceso total al sistema',
    icon: Crown,
    accentClass: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50 dark:text-amber-400',
  },
  Usuario: {
    subtitle: 'Gastos, reportes y funciones básicas',
    icon: UserIcon,
    accentClass: 'text-[#1D63DC] bg-blue-50 dark:bg-blue-950/50 dark:text-blue-300',
  },
  Invitado: {
    subtitle: 'Solo lectura de información',
    icon: Eye,
    accentClass: 'text-cyan-600 bg-cyan-50 dark:bg-cyan-950/50 dark:text-cyan-300',
  },
};

export function UserFormModal({
  open,
  onOpenChange,
  editingUser,
  defaultRole = 'Usuario',
}: UserFormModalProps) {
  const { teamUsers, saveTeamUser } = useApp();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<SystemUserRole>(defaultRole);
  const [status, setStatus] = useState<TeamUserStatus>('Activo');
  const [avatarColor, setAvatarColor] = useState<string>(USER_AVATAR_PALETTE[0]);
  const [photoUrl, setPhotoUrl] = useState('');
  const [permissions, setPermissions] = useState<UserPermissionSet>({
    ...DEFAULT_ROLE_PERMISSIONS[defaultRole],
  });
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editingUser) {
      setName(editingUser.name);
      setEmail(editingUser.email);
      setRole(editingUser.role);
      setStatus(editingUser.status);
      setAvatarColor(editingUser.avatarColor || USER_AVATAR_PALETTE[0]);
      setPhotoUrl(editingUser.photoUrl || '');
      setPermissions({ ...editingUser.permissions });
      setNotes(editingUser.notes || '');
    } else {
      setName('');
      setEmail('');
      setRole(defaultRole);
      setStatus(defaultRole === 'Invitado' ? 'Pendiente' : 'Activo');
      setAvatarColor(USER_AVATAR_PALETTE[teamUsers.length % USER_AVATAR_PALETTE.length]);
      setPhotoUrl('');
      setPermissions({ ...DEFAULT_ROLE_PERMISSIONS[defaultRole] });
      setNotes('');
    }
  }, [defaultRole, editingUser, open, teamUsers.length]);

  const handleRoleChange = (nextRole: SystemUserRole) => {
    if (editingUser?.isPrimaryOwner && nextRole !== 'Administrador') {
      toast.info('El propietario principal siempre mantiene rol Administrador.');
      return;
    }
    setRole(nextRole);
    setPermissions({ ...DEFAULT_ROLE_PERMISSIONS[nextRole] });
  };

  const handlePermissionToggle = (key: keyof UserPermissionSet) => {
    if (editingUser?.isPrimaryOwner && key === 'canManageUsers') {
      toast.info('El propietario principal no puede perder permisos de administración.');
      return;
    }
    setPermissions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const valErrors = validateTeamUserForm({
      name,
      email,
      role,
      status,
      existingUsers: teamUsers,
      editingUserId: editingUser?.id ?? null,
    });

    const trimmedPhoto = photoUrl.trim();
    if (trimmedPhoto && !/^https:\/\/.+/i.test(trimmedPhoto)) {
      valErrors.photoUrl = 'La URL de foto debe iniciar con https://';
    }

    if (Object.keys(valErrors).length > 0) {
      setErrors(valErrors);
      toast.error('Revisa los campos marcados antes de guardar.');
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await saveTeamUser(
        {
          id: editingUser?.id,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          role,
          status: editingUser?.isPrimaryOwner ? 'Activo' : status,
          avatarColor,
          photoUrl: trimmedPhoto || undefined,
          permissions,
          notes: notes.trim(),
          isPrimaryOwner: Boolean(editingUser?.isPrimaryOwner),
        },
        editingUser,
        editingUser ? 'actualizó su perfil y accesos' : `fue agregado como ${role}`,
      );
      toast.success(
        editingUser ? 'Usuario actualizado correctamente.' : 'Usuario agregado correctamente.',
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el usuario.');
    } finally {
      setSaving(false);
    }
  };

  const previewName = name.trim() || 'Nuevo Usuario';
  const previewInitials = buildUserInitials(previewName);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl overflow-hidden border-slate-200/90 p-0 dark:border-slate-700 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
        {/* Navy-to-Royal-Blue Header */}
        <div className="bg-gradient-to-r from-[#0A2558] via-[#1346A8] to-[#1D63DC] px-6 py-5 text-white">
          <div className="flex items-center gap-3.5 pr-8">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-xs">
              <UserPlus className="h-5 w-5 text-white" />
            </div>
            <div>
              <DialogTitle className="text-lg font-extrabold tracking-tight text-white">
                {editingUser ? 'Editar Usuario' : 'Nuevo Usuario'}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs text-blue-100/90">
                Configura su identidad, rol del sistema, estado de acceso y permisos granulares.
              </DialogDescription>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[78vh] space-y-5 overflow-y-auto px-6 py-5">
          {/* Avatar Preview & Color Picker */}
          <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center gap-3.5">
              <UserAvatar
                name={previewName}
                avatarColor={avatarColor}
                avatarInitials={previewInitials}
                photoUrl={photoUrl}
                size="lg"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-[#0B2247] dark:text-white">
                  {previewName}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {email.trim() || 'correo@ejemplo.com'} · {role}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {USER_AVATAR_PALETTE.map((hex) => {
                const selected = avatarColor === hex;
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Color de avatar ${hex}`}
                    onClick={() => setAvatarColor(hex)}
                    className={`h-7 w-7 rounded-full border-2 transition-transform cursor-pointer ${
                      selected
                        ? 'scale-110 border-[#0B2247] ring-2 ring-blue-400/50 dark:border-white'
                        : 'border-white hover:scale-105 dark:border-slate-800'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
            </div>
          </div>

          {/* Name & Email */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="usr-name"
                className="mb-1.5 block text-xs font-bold text-[#0F2749] dark:text-slate-200"
              >
                Nombre completo *
              </label>
              <input
                id="usr-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Laura Mendoza"
                maxLength={80}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D63DC] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              {errors.name && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.name}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="usr-email"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0F2749] dark:text-slate-200"
              >
                <Mail className="h-3.5 w-3.5 text-slate-400" />
                Correo electrónico *
              </label>
              <input
                id="usr-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="laura.mendoza@ejemplo.com"
                maxLength={120}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D63DC] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              {errors.email && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.email}</p>
              )}
            </div>
          </div>

          {/* Interactive 3-Card Role Selector */}
          <div>
            <label className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#0F2749] dark:text-slate-200">
              <ShieldCheck className="h-3.5 w-3.5 text-[#1D63DC]" />
              Rol del sistema
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {SYSTEM_USER_ROLES.map((r) => {
                const active = role === r;
                const meta = ROLE_META[r];
                const Icon = meta.icon;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRoleChange(r)}
                    className={`flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-[#1D63DC] bg-blue-50/75 ring-2 ring-blue-500/20 dark:border-blue-500 dark:bg-blue-950/50'
                        : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-lg ${meta.accentClass}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      {active && (
                        <span className="h-2.5 w-2.5 rounded-full bg-[#1D63DC]" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-[#0B2247] dark:text-white">{r}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {meta.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Account Status & Optional Photo URL */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                Estado de acceso
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {TEAM_USER_STATUSES.map((st) => {
                  const active = status === st;
                  const disabled = Boolean(editingUser?.isPrimaryOwner && st !== 'Activo');
                  return (
                    <button
                      key={st}
                      type="button"
                      disabled={disabled}
                      onClick={() => setStatus(st)}
                      className={`flex h-10 items-center justify-center gap-1 rounded-xl border text-xs font-bold transition-colors ${
                        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
                      } ${
                        active
                          ? st === 'Activo'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : st === 'Pendiente'
                              ? 'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {st === 'Activo' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : st === 'Pendiente' ? (
                        <Clock className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="usr-photo"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0F2749] dark:text-slate-200"
              >
                <ImageIcon className="h-3.5 w-3.5 text-slate-400" />
                URL de foto (opcional, HTTPS)
              </label>
              <input
                id="usr-photo"
                type="url"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1D63DC] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              {errors.photoUrl && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.photoUrl}</p>
              )}
            </div>
          </div>

          {/* Granular Permissions Toggles */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#0F2749] dark:text-slate-200">
                Permisos específicos del usuario
              </p>
              <span className="text-[11px] font-semibold text-[#1D63DC] dark:text-blue-300">
                {Object.values(permissions).filter(Boolean).length} de {PERMISSION_DEFINITIONS.length} activos
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PERMISSION_DEFINITIONS.map((perm) => {
                const enabled = permissions[perm.key];
                return (
                  <label
                    key={perm.key}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
                  >
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-[#0B2247] dark:text-slate-100">
                        {perm.label}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {perm.description}
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => handlePermissionToggle(perm.key)}
                      className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-[#1D63DC]"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="usr-notes"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0F2749] dark:text-slate-200"
            >
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              Notas internas (opcional)
            </label>
            <input
              id="usr-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Responsabilidades o alcance asignado en la cuenta..."
              maxLength={240}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1D63DC] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#1D6FF2] to-[#0E5CE0] px-5 text-xs font-bold text-white shadow-md shadow-blue-600/25 hover:from-[#1660DC] hover:to-[#0C4CC4] disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving
                ? 'Guardando...'
                : editingUser
                  ? 'Guardar Cambios'
                  : 'Registrar Usuario'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
