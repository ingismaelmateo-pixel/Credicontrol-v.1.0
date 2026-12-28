import { useState } from 'react';
import { KeyRound, LogOut, Mail, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

interface SecurityPasswordModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SecurityPasswordModal({ open, onOpenChange }: SecurityPasswordModalProps) {
  const { user, resetPassword, logout } = useAuth();
  const [sending, setSending] = useState(false);

  const isPasswordAccount = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password'),
  );

  const handleSendReset = async () => {
    if (!user?.email) return;
    setSending(true);
    try {
      const res = await resetPassword(user.email);
      if (res.ok) {
        toast.success(`Enviamos un enlace para restablecer tu contraseña a ${user.email}.`);
        onOpenChange(false);
      } else {
        toast.error(res.error || 'No se pudo enviar el enlace de restablecimiento.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
        <div className="bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 text-white sm:px-6">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-bold tracking-tight text-white">
                Seguridad de la Cuenta
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100/90">
                Contraseña, protección de datos y sesión activa
              </DialogDescription>
            </div>
          </div>
        </div>

        <div className="space-y-4 bg-[#F8FAFC] p-5 sm:p-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3">
            {isPasswordAccount ? (
              <>
                <div className="flex items-start gap-2.5">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#1D63DC]" />
                  <p className="text-xs leading-relaxed text-slate-600">
                    Enviaremos un enlace seguro de Supabase Auth a{' '}
                    <strong className="text-[#0F2749]">{user?.email}</strong> para actualizar tu contraseña sin exponer credenciales.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSendReset()}
                  className="inline-flex h-9.5 w-full items-center justify-center gap-2 rounded-xl bg-[#1465F1] px-4 text-xs font-bold text-white shadow-2xs hover:bg-[#0E54D0] disabled:opacity-50 cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {sending ? 'Enviando enlace...' : 'Enviar enlace de cambio de contraseña'}
                </button>
              </>
            ) : (
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                <p className="text-xs leading-relaxed text-slate-600">
                  Tu cuenta está vinculada mediante <strong>Google</strong> ({user?.email}). Tu contraseña y verificación en 2 pasos se administran directamente desde la seguridad de tu cuenta de Google.
                </p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-emerald-200/80 bg-[#E6F9ED] p-3.5 text-xs leading-relaxed text-[#14532D]">
            <strong>Privacidad financiera:</strong> CrediControl solo almacena los últimos 4 dígitos de tus tarjetas y bloquea números completos, CVV o PIN en cualquier formulario.
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                void logout();
              }}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Cerrar sesión
            </button>

            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-9.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-[#0F2749] hover:bg-slate-50 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
