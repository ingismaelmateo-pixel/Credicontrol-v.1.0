import { ALERT_TIMEZONE } from '../types/notification';

export type AppLanguageCode = 'es-DO' | 'es-419' | 'en-US';
export type AppThemeMode = 'light' | 'dark';
export type AppDateFormat = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';

export interface LocalUiSettings {
  language: AppLanguageCode;
  theme: AppThemeMode;
  dateFormat: AppDateFormat;
  lastBackupIso: string | null;
  avatarDataUrl: string | null;
}

const STORAGE_KEY_PREFIX = 'credicontrol_ui_settings_v1';

export const DEFAULT_LOCAL_UI_SETTINGS: LocalUiSettings = {
  language: 'es-DO',
  theme: 'light',
  dateFormat: 'DD/MM/YYYY',
  lastBackupIso: null,
  avatarDataUrl: null,
};

export function getUiSettingsStorageKey(userId: string): string {
  return `${STORAGE_KEY_PREFIX}_${userId || 'anon'}`;
}

export function loadLocalUiSettings(userId: string): LocalUiSettings {
  if (typeof window === 'undefined') return DEFAULT_LOCAL_UI_SETTINGS;
  try {
    const raw = window.localStorage.getItem(getUiSettingsStorageKey(userId));
    if (!raw) return DEFAULT_LOCAL_UI_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<LocalUiSettings>;
    return {
      language:
        parsed.language === 'es-419' || parsed.language === 'en-US'
          ? parsed.language
          : 'es-DO',
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      dateFormat:
        parsed.dateFormat === 'MM/DD/YYYY' || parsed.dateFormat === 'YYYY-MM-DD'
          ? parsed.dateFormat
          : 'DD/MM/YYYY',
      lastBackupIso: typeof parsed.lastBackupIso === 'string' ? parsed.lastBackupIso : null,
      avatarDataUrl:
        typeof parsed.avatarDataUrl === 'string' && parsed.avatarDataUrl.startsWith('data:image/')
          ? parsed.avatarDataUrl
          : null,
    };
  } catch {
    return DEFAULT_LOCAL_UI_SETTINGS;
  }
}

export function saveLocalUiSettings(userId: string, next: LocalUiSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getUiSettingsStorageKey(userId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function applyDocumentTheme(theme: AppThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export function formatBackupDateTime(
  isoString: string | null,
  dateFormat: AppDateFormat,
): string {
  if (!isoString) return 'Aún no se ha creado respaldo';
  const ms = Date.parse(isoString);
  if (!Number.isFinite(ms)) return 'Aún no se ha creado respaldo';

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ALERT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms));

  const pick = (t: string) => parts.find((p) => p.type === t)?.value ?? '01';
  const yyyy = pick('year');
  const mm = pick('month');
  const dd = pick('day');

  const datePart =
    dateFormat === 'YYYY-MM-DD'
      ? `${yyyy}-${mm}-${dd}`
      : dateFormat === 'MM/DD/YYYY'
        ? `${mm}/${dd}/${yyyy}`
        : `${dd}/${mm}/${yyyy}`;

  const timePart = new Intl.DateTimeFormat('en-US', {
    timeZone: ALERT_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(ms));

  return `${datePart} - ${timePart}`;
}

export function formatMemberSinceLabel(creationTime?: string | null): string {
  const MONTHS_ES = [
    'Ene',
    'Feb',
    'Mar',
    'Abr',
    'May',
    'Jun',
    'Jul',
    'Ago',
    'Sep',
    'Oct',
    'Nov',
    'Dic',
  ];
  if (!creationTime) return 'Dic. 2026';
  const dt = new Date(creationTime);
  if (Number.isNaN(dt.getTime())) return 'Dic. 2026';
  const m = MONTHS_ES[dt.getUTCMonth()] ?? 'Dic';
  const y = dt.getUTCFullYear();
  return `${m}. ${y}`;
}

export function validateAvatarImageFile(file: File): string | null {
  const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
  if (!allowed.has(file.type)) {
    return 'Formato no compatible. Usa JPG, PNG o WebP.';
  }
  if (file.size <= 0) {
    return 'El archivo de imagen está vacío.';
  }
  if (file.size > 400 * 1024) {
    return 'La foto de perfil debe pesar máximo 400 KB.';
  }
  return null;
}
