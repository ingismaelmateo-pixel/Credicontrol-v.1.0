import React, { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  evaluatePasswordStrength,
  sanitizePostLoginRedirect,
  validateRegisterForm,
  type AuthFieldErrors,
} from '../utils/authValidation';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';

function GoogleBrandIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function RegisterPage() {
  const { registerWithEmail, signInWithGoogle, isSupabaseConfigured } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = sanitizePostLoginRedirect(
    (location.state as { from?: string } | null)?.from,
  );

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [formError, setFormError] = useState('');
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const isBusy = submitting || googleSubmitting || !isSupabaseConfigured;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const fieldErrors = validateRegisterForm(displayName, email, password, confirmPassword);
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;

    setSubmitting(true);
    try {
      const res = await registerWithEmail(displayName, email, password);
      if (res.ok) {
        if (res.requiresEmailConfirmation) {
          setConfirmationSent(true);
        } else {
          navigate(redirectTo, { replace: true });
        }
      } else if (res.error) {
        setFormError(res.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setFormError('');
    setGoogleSubmitting(true);
    try {
      const ok = await signInWithGoogle();
      if (ok) navigate(redirectTo, { replace: true });
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const barColors = [
    'bg-slate-200 dark:bg-slate-800',
    'bg-rose-500',
    'bg-amber-500',
    'bg-blue-500',
    'bg-emerald-500',
  ];

  return (
    <AuthShell
      title="Crear cuenta"
      subtitle="Configura tu perfil privado para administrar tarjetas, consumos y metas financieras."
      activeMode="register"
    >
      {confirmationSent ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Confirma tu correo electrónico</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200">
              Hemos enviado un enlace de verificación a <strong>{email.trim()}</strong>. Ábrelo para
              activar tu cuenta e iniciar sesión.
            </p>
          </div>
          <Button
            asChild
            variant="primary"
            size="lg"
            className="h-11 w-full bg-gradient-to-r from-[#1D63ED] to-[#2563EB] font-semibold text-white"
          >
            <Link to="/login" state={location.state}>
              Ir a iniciar sesión
            </Link>
          </Button>
        </div>
      ) : (
      <div className="space-y-5">
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={isBusy}
          className="h-11 w-full border-slate-200 bg-white font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100 dark:hover:bg-slate-800"
          onClick={() => void handleGoogle()}
        >
          {googleSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          ) : (
            <GoogleBrandIcon />
          )}
          <span>{googleSubmitting ? 'Conectando con Google...' : 'Registrarme con Google'}</span>
        </Button>

        <div className="flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
          <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          <span>o crea tu usuario con correo</span>
          <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-3.5">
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
            <Label htmlFor="reg-name" className="text-slate-700 dark:text-slate-200">
              Nombre completo
            </Label>
            <div className="relative">
              <User
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <Input
                id="reg-name"
                type="text"
                autoComplete="name"
                placeholder="Ej. Nombre y Apellido"
                disabled={isBusy}
                aria-invalid={Boolean(errors.displayName)}
                className="h-11 pl-9.5 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white dark:placeholder:text-slate-500"
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  if (errors.displayName) setErrors((prev) => ({ ...prev, displayName: '' }));
                }}
              />
            </div>
            {errors.displayName && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {errors.displayName}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-email" className="text-slate-700 dark:text-slate-200">
              Correo electrónico
            </Label>
            <div className="relative">
              <Mail
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <Input
                id="reg-email"
                type="email"
                autoComplete="email"
                placeholder="nombre@correo.com"
                disabled={isBusy}
                aria-invalid={Boolean(errors.email)}
                className="h-11 pl-9.5 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white dark:placeholder:text-slate-500"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                }}
              />
            </div>
            {errors.email && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errors.email}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-password" className="text-slate-700 dark:text-slate-200">
              Contraseña
            </Label>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <Input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Mínimo 8 caracteres (letras y números)"
                disabled={isBusy}
                aria-invalid={Boolean(errors.password)}
                className="h-11 pr-11 pl-9.5 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white dark:placeholder:text-slate-500"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {password.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400">Seguridad de la clave</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {strength.label}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((step) => (
                    <span
                      key={step}
                      className={`h-1.5 rounded-full transition-colors ${
                        strength.score >= step
                          ? barColors[strength.score]
                          : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span
                    className={`inline-flex items-center gap-1 ${
                      strength.checks.minLength ? 'text-emerald-600 dark:text-emerald-400' : ''
                    }`}
                  >
                    <Check className="h-3 w-3" /> 8+ caracteres
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 ${
                      strength.checks.hasLetter ? 'text-emerald-600 dark:text-emerald-400' : ''
                    }`}
                  >
                    <Check className="h-3 w-3" /> Una letra
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 ${
                      strength.checks.hasNumber ? 'text-emerald-600 dark:text-emerald-400' : ''
                    }`}
                  >
                    <Check className="h-3 w-3" /> Un número
                  </span>
                </div>
              </div>
            )}
            {errors.password && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {errors.password}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-confirm" className="text-slate-700 dark:text-slate-200">
              Confirmar contraseña
            </Label>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <Input
                id="reg-confirm"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Repite tu contraseña"
                disabled={isBusy}
                aria-invalid={Boolean(errors.confirmPassword)}
                className="h-11 pr-11 pl-9.5 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white dark:placeholder:text-slate-500"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errors.confirmPassword) {
                    setErrors((prev) => ({ ...prev, confirmPassword: '' }));
                  }
                }}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={showConfirm ? 'Ocultar confirmación' : 'Mostrar confirmación'}
                className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {errors.confirmPassword}
              </p>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={isBusy}
            className="mt-1 h-11 w-full bg-gradient-to-r from-[#1D63ED] to-[#2563EB] font-semibold text-white shadow-sm hover:from-[#1A56D4] hover:to-[#1D4ED8]"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Creando cuenta...</span>
              </>
            ) : (
              <>
                <span>Crear cuenta</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </form>

        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          ¿Ya tienes acceso?{' '}
          <Link
            to="/login"
            state={location.state}
            className="font-semibold text-[#1D63ED] hover:underline dark:text-sky-400"
          >
            Inicia sesión aquí
          </Link>
        </p>
      </div>
      )}
    </AuthShell>
  );
}
