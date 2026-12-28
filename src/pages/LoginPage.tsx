import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  readRememberedEmail,
  sanitizePostLoginRedirect,
  validateLoginForm,
  writeRememberedEmail,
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

export function LoginPage() {
  const { signInWithEmail, signInWithGoogle, isSupabaseConfigured } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = sanitizePostLoginRedirect(
    (location.state as { from?: string } | null)?.from,
  );

  const initialEmail = readRememberedEmail();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(Boolean(initialEmail));
  const [rememberSession, setRememberSession] = useState(true);
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [formError, setFormError] = useState('');
  const [formErrorCode, setFormErrorCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const isBusy = submitting || googleSubmitting || !isSupabaseConfigured;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormErrorCode('');
    const fieldErrors = validateLoginForm(email, password);
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;

    writeRememberedEmail(email, rememberEmail);
    setSubmitting(true);
    try {
      const res = await signInWithEmail(email, password, { rememberSession });
      if (res.ok) {
        navigate(redirectTo, { replace: true });
      } else if (res.error) {
        setFormError(res.error);
        setFormErrorCode(res.code || '');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setFormError('');
    setFormErrorCode('');
    setGoogleSubmitting(true);
    try {
      const ok = await signInWithGoogle({ rememberSession });
      if (ok) navigate(redirectTo, { replace: true });
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const checkCapsLock = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  return (
    <AuthShell
      title="Bienvenido de nuevo"
      subtitle="Ingresa a tu espacio financiero para consultar tarjetas, consumos y conciliaciones."
      activeMode="login"
    >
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
          <span>{googleSubmitting ? 'Conectando con Google...' : 'Continuar con Google'}</span>
        </Button>

        <div className="flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
          <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          <span>o ingresa con tu correo</span>
          <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <div className="space-y-1.5">
                  <p>{formError}</p>
                  {(formErrorCode === 'provider_disabled' ||
                    formErrorCode === 'email_provider_disabled') && (
                    <button
                      type="button"
                      onClick={() => void handleGoogle()}
                      className="font-semibold text-blue-700 underline hover:text-blue-800 dark:text-sky-300 cursor-pointer"
                    >
                      Ingresar con Google ahora
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="login-email" className="text-slate-700 dark:text-slate-200">
              Correo electrónico
            </Label>
            <div className="relative">
              <Mail
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="nombre@correo.com"
                disabled={isBusy}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'login-email-error' : undefined}
                className="h-11 pl-9.5 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white dark:placeholder:text-slate-500"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                }}
              />
            </div>
            {errors.email && (
              <p id="login-email-error" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {errors.email}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="login-password" className="text-slate-700 dark:text-slate-200">
                Contraseña
              </Label>
              <Link
                to="/recuperar-contrasena"
                state={{ email: email.trim(), from: redirectTo }}
                className="text-xs font-semibold text-[#1D63ED] hover:underline dark:text-sky-400"
              >
                ¿Olvidaste tu contraseña?
              </Link>
            </div>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Ingresa tu contraseña"
                disabled={isBusy}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'login-password-error' : undefined}
                className="h-11 pr-11 pl-9.5 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white dark:placeholder:text-slate-500"
                value={password}
                onKeyDown={checkCapsLock}
                onKeyUp={checkCapsLock}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={showPassword}
                className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {capsLockOn && (
              <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                Bloq Mayús activado
              </p>
            )}
            {errors.password && (
              <p
                id="login-password-error"
                className="text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {errors.password}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5 text-xs text-slate-600 dark:text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberEmail}
                onChange={(e) => setRememberEmail(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#1D63ED] focus:ring-blue-600 dark:border-slate-600 dark:bg-slate-900"
              />
              <span>Recordar correo</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberSession}
                onChange={(e) => setRememberSession(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#1D63ED] focus:ring-blue-600 dark:border-slate-600 dark:bg-slate-900"
              />
              <span>Mantener sesión</span>
            </label>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={isBusy}
            className="h-11 w-full bg-gradient-to-r from-[#1D63ED] to-[#2563EB] font-semibold text-white shadow-sm hover:from-[#1A56D4] hover:to-[#1D4ED8]"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Ingresando...</span>
              </>
            ) : (
              <>
                <span>Iniciar sesión</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </form>

      </div>
    </AuthShell>
  );
}
