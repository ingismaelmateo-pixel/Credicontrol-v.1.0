import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, MailCheck, RefreshCw, Trash2, User } from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { FIELD_LIMITS } from '../../types/finance';
import { resolveAlertPreferences } from '../../utils/alerts';
import { validateAvatarImageFile } from '../../utils/configuracionView';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

interface EditProfileModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  avatarUrl: string | null;
  onAvatarChange: (dataUrl: string | null) => void;
}

export function EditProfileModal({
  open,
  onOpenChange,
  avatarUrl,
  onAvatarChange,
}: EditProfileModalProps) {
  const { user, preferences, savePreferences } = useApp();
  const { resendVerificationEmail, refreshUser } = useAuth();

  const [displayName, setDisplayName] = useState(preferences.displayName || '');
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setDisplayName(preferences.displayName || user?.displayName || '');
    }
  }, [open, preferences.displayName, user?.displayName]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateAvatarImageFile(file);
    if (err) {
      toast.error(err);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onAvatarChange(reader.result);
        toast.success('Foto de perfil actualizada.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = displayName.trim();
    if (!clean) {
      toast.error('Ingresa un nombre visible.');
      return;
    }
    setSaving(true);
    try {
      const resolved = resolveAlertPreferences(preferences);
      await savePreferences({
        ...resolved,
        displayName: clean.slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
        primaryCurrency: preferences.primaryCurrency || 'DOP',
      });
      toast.success('Perfil actualizado correctamente.');
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo actualizar el perfil.');
    } finally {
      setSaving(false);
    }
  };

  const initials =
    (displayName || 'US')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'CF';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
        <div className="bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 text-white sm:px-6">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <User className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-bold tracking-tight text-white">
                Editar Perfil
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100/90">
                Actualiza tu nombre visible y foto de perfil
              </DialogDescription>
            </div>
          </div>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-4 bg-[#F8FAFC] p-5 sm:p-6">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleFileChange}
          />

          <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4">
            <div className="relative h-16 w-16 shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName || 'Avatar'}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 rounded-full object-cover ring-2 ring-blue-100"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#0D3884] to-[#1D63DC] text-lg font-extrabold text-white">
                  {initials}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0F2749] hover:bg-blue-50 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5 text-[#1D63DC]" />
                Cambiar foto
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => onAvatarChange(null)}
                  className="inline-flex h-8.5 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Quitar
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1.5 rounded-2xl border border-slate-200/80 bg-white p-4">
            <label htmlFor="edit-profile-name" className="block text-xs font-bold text-[#0F2749]">
              Nombre visible
            </label>
            <input
              id="edit-profile-name"
              value={displayName}
              maxLength={FIELD_LIMITS.DISPLAY_NAME_MAX}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ej. Nombre y Apellido"
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none"
            />

            <div className="pt-2">
              <p className="text-[11px] font-semibold text-slate-500">Correo de la cuenta</p>
              <p className="mt-0.5 text-xs font-bold text-[#0F2749]">
                {user?.email || 'No disponible'}
              </p>
            </div>

            {user && (
              <div className="pt-2">
                {user.emailVerified ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16A34A]">
                    <CheckCircle2 className="h-4 w-4" />
                    Correo verificado
                  </span>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={verifying}
                      onClick={() => {
                        setVerifying(true);
                        void resendVerificationEmail().finally(() => setVerifying(false));
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                    >
                      <MailCheck className="h-3.5 w-3.5" />
                      Reenviar verificación
                    </button>
                    <button
                      type="button"
                      onClick={() => void refreshUser()}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-[#0F2749] hover:bg-slate-50 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Ya verifiqué
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-9.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-[#0F2749] hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9.5 rounded-xl bg-[#1465F1] px-4 text-xs font-bold text-white shadow-2xs hover:bg-[#0E54D0] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar perfil'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
