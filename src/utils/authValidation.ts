export type AuthFieldErrors = Record<string, string>;

export const REMEMBERED_EMAIL_STORAGE_KEY = 'credicontrol_remembered_email_v1';
export const LOGIN_PREFERENCES_STORAGE_KEY = 'credicontrol_login_prefs_v1';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BLOCKED_REDIRECT_PREFIXES = ['/login', '/registro', '/recuperar-contrasena'];

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function validateLoginForm(email: string, password: string): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  if (!isValidEmail(email)) {
    errors.email = 'Ingresa un correo electrónico válido.';
  }
  if (!password || password.length < 6) {
    errors.password = 'La contraseña debe tener al menos 6 caracteres.';
  }
  return errors;
}

export function validateRegisterForm(
  displayName: string,
  email: string,
  password: string,
  confirmPassword: string,
): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  const name = displayName.trim();
  if (name.length < 2 || name.length > 80) {
    errors.displayName = 'Ingresa tu nombre completo (2 a 80 caracteres).';
  }
  if (!isValidEmail(email)) {
    errors.email = 'Ingresa un correo electrónico válido.';
  }
  if (password.length < 8) {
    errors.password = 'La contraseña debe tener al menos 8 caracteres.';
  } else if (!/[A-ZÁÉÍÓÚÑa-záéíóúñ]/.test(password) || !/[0-9]/.test(password)) {
    errors.password = 'Incluye al menos una letra y un número en tu contraseña.';
  }
  if (confirmPassword !== password) {
    errors.confirmPassword = 'Las contraseñas no coinciden.';
  }
  return errors;
}

export function validateResetEmailForm(email: string): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  if (!isValidEmail(email)) {
    errors.email = 'Ingresa un correo electrónico válido para enviarte el enlace.';
  }
  return errors;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  checks: {
    minLength: boolean;
    hasLetter: boolean;
    hasNumber: boolean;
    hasUpperOrSymbol: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const value = password || '';
  const checks = {
    minLength: value.length >= 8,
    hasLetter: /[A-ZÁÉÍÓÚÑa-záéíóúñ]/.test(value),
    hasNumber: /[0-9]/.test(value),
    hasUpperOrSymbol: /[A-ZÁÉÍÓÚÑ]/.test(value) || /[^A-Za-z0-9\s]/.test(value),
  };

  if (!value) {
    return { score: 0, label: 'Sin definir', checks };
  }

  let points = 0;
  if (checks.minLength) points += 1;
  if (checks.hasLetter) points += 1;
  if (checks.hasNumber) points += 1;
  if (checks.hasUpperOrSymbol && value.length >= 10) points += 1;

  const score = Math.min(4, Math.max(1, points)) as 1 | 2 | 3 | 4;
  const label =
    score === 1
      ? 'Débil'
      : score === 2
        ? 'Mejorable'
        : score === 3
          ? 'Buena'
          : 'Muy segura';

  return { score, label, checks };
}

export function sanitizePostLoginRedirect(rawPath: unknown): string {
  if (typeof rawPath !== 'string') return '/';
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  if (BLOCKED_REDIRECT_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
    return '/';
  }
  return trimmed;
}

export function readRememberedEmail(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(REMEMBERED_EMAIL_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function writeRememberedEmail(email: string, remember: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = email.trim();
    if (remember && clean) {
      window.localStorage.setItem(REMEMBERED_EMAIL_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(REMEMBERED_EMAIL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors gracefully
  }
}

export function mapSupabaseAuthError(errorOrCode: unknown): string {
  if (!errorOrCode) return '';
  const raw =
    typeof errorOrCode === 'string'
      ? errorOrCode
      : typeof errorOrCode === 'object' && 'message' in errorOrCode
        ? String((errorOrCode as { message?: unknown }).message ?? '')
        : '';
  const code =
    typeof errorOrCode === 'object' && errorOrCode !== null && 'code' in errorOrCode
      ? String((errorOrCode as { code?: unknown }).code ?? '')
      : '';
  const text = `${code} ${raw}`.toLowerCase();

  if (text.includes('invalid login credentials') || text.includes('invalid_credentials')) {
    return 'Correo electrónico o contraseña incorrectos.';
  }
  if (text.includes('email not confirmed') || text.includes('email_not_confirmed')) {
    return 'Debes confirmar tu correo electrónico antes de iniciar sesión. Revisa tu bandeja de entrada o spam.';
  }
  if (
    text.includes('user already registered') ||
    text.includes('already been registered') ||
    text.includes('email_exists') ||
    text.includes('user_already_exists')
  ) {
    return 'Ya existe una cuenta registrada con este correo electrónico.';
  }
  if (text.includes('password should be at least') || text.includes('weak_password')) {
    return 'La contraseña es demasiado débil. Usa al menos 8 caracteres con letras y números.';
  }
  if (text.includes('invalid email') || text.includes('unable to validate email')) {
    return 'El formato del correo electrónico no es válido.';
  }
  if (text.includes('rate limit') || text.includes('too many requests') || text.includes('over_request_rate_limit')) {
    return 'Demasiados intentos seguidos. Espera unos minutos e intenta nuevamente.';
  }
  if (text.includes('provider is not enabled') || text.includes('unsupported provider')) {
    return 'Este método de acceso aún no está habilitado en tu proyecto de Supabase Auth.';
  }
  if (text.includes('failed to fetch') || text.includes('network')) {
    return 'Error de red. Verifica tu conexión a internet y la URL de Supabase.';
  }
  if (text.includes('vite_supabase_url') || text.includes('faltan configurar') || text.includes('falta configurar')) {
    return 'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en el entorno.';
  }
  return 'No se pudo completar la operación de autenticación. Intenta nuevamente.';
}
