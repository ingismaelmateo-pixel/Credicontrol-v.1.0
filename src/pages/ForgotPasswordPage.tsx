import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  readRememberedEmail,
  validateResetEmailForm,
} from '../utils/authValidation';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';

export function ForgotPasswordPage() {
  const { resetPassword, updatePassword, isPasswordRecovery, isSupabaseConfigured } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const routeState = (location.state as { email?: string; from?: string } | null) || null;
  const [email, setEmail] = useState(routeState?.email || readRememberedEmail() || '');
  const [emailError, setEmailError] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [sent, setSent] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const errs = validateResetEmailForm(email);
    setEmailError(errs.email || '');
    if (errs.email) return;

    setSubmitting(true);
    try {
      const res = await resetPassword(email);
      if (res.ok) {
        setSent(true);
      } else if (res.error) {
        setFormError(res.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setFormError('La nueva contraseña debe tener al menos 8 caracteres, una letra y un número.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await updatePassword(newPassword);
      if (res.ok) {
        setUpdated(true);
        window.setTimeout(() => navigate('/', { replace: true }), 1200);
      } else if (res.error) {
        setFormError(res.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={isPasswordRecovery ? 'Definir nueva contraseña' : 'Recuperar contraseña'}
      subtitle={
        isPasswordRecovery
          ? 'Ingresa una nueva clave segura para restablecer el acceso a tu cuenta en Supabase.'
          : 'Te enviaremos un enlace seguro para restablecer el acceso a tu cuenta.'
      }
      activeMode="reset"
    >
      {updated ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Contraseña actualizada</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200">
              Tu acceso ha sido actualizado correctamente. Te redirigimos a tu panel.
            </p>
          </div>
          <Button
            asChild
            variant="primary"
            size="lg"
            className="h-11 w-full bg-gradient-to-r from-[#1D63ED] to-[#2563EB] font-semibold text-white"
          >
            <Link to="/">Ir al Dashboard</Link>
          </Button>
        </div>
      ) : isPasswordRecovery ? (
        <form onSubmit={(e) => void handleUpdatePassword(e)} noValidate className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{formError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="recovery-password" className="text-slate-700 dark:text-slate-200">
              Nueva contraseña
            </Label>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <Input
                id="recovery-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Mínimo 8 caracteres (letras y números)"
                disabled={submitting}
                className="h-11 pr-11 pl-9.5 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="recovery-confirm" className="text-slate-700 dark:text-slate-200">
              Confirmar nueva contraseña
            </Label>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <Input
                id="recovery-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Repite la nueva contraseña"
                disabled={submitting}
                className="h-11 pl-9.5 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={submitting}
            className="h-11 w-full bg-gradient-to-r from-[#1D63ED] to-[#2563EB] font-semibold text-white"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Guardando...</span>
              </>
            ) : (
              'Guardar nueva contraseña'
            )}
          </Button>
        </form>
      ) : sent ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Correo enviado</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200">
              Si existe una cuenta asociada a <strong>{email.trim()}</strong>, recibirás
              instrucciones para restablecer tu contraseña. Revisa también tu carpeta de correo no
              deseado.
            </p>
          </div>
          <Button
            asChild
            variant="primary"
            size="lg"
            className="h-11 w-full bg-gradient-to-r from-[#1D63ED] to-[#2563EB] font-semibold text-white"
          >
            <Link to="/login" state={{ from: routeState?.from }}>
              Volver a iniciar sesión
            </Link>
          </Button>
          <button
            type="button"
            onClick={() => setSent(false)}
            className="w-full text-center text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
          >
            Intentar con otro correo
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleRequestReset(e)} noValidate className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{formError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="reset-email" className="text-slate-700 dark:text-slate-200">
              Correo electrónico registrado
            </Label>
            <div className="relative">
              <Mail
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <Input
                id="reset-email"
                type="email"
                autoComplete="email"
                placeholder="nombre@correo.com"
                disabled={submitting || !isSupabaseConfigured}
                aria-invalid={Boolean(emailError)}
                className="h-11 pl-9.5 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white dark:placeholder:text-slate-500"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError('');
                }}
              />
            </div>
            {emailError && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{emailError}</p>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={submitting || !isSupabaseConfigured}
            className="h-11 w-full bg-gradient-to-r from-[#1D63ED] to-[#2563EB] font-semibold text-white hover:from-[#1A56D4] hover:to-[#1D4ED8]"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Enviando enlace...</span>
              </>
            ) : (
              'Enviar enlace de recuperación'
            )}
          </Button>

          <div className="pt-2 text-center">
            <Link
              to="/login"
              state={{ from: routeState?.from }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D63ED] hover:underline dark:text-sky-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Volver a iniciar sesión</span>
            </Link>
          </div>
        </form>
      )}
    </AuthShell>
  );
}
