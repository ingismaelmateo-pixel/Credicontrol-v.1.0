import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  CloudUpload,
  CreditCard,
  Crown,
  Fingerprint,
  Globe,
  Headphones,
  KeyRound,
  Lock,
  Mail,
  Moon,
  Palette,
  Pencil,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Upload,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { CURRENCIES, type Currency } from '../types/finance';
import { resolveAlertPreferences } from '../utils/alerts';
import {
  BACKUP_MAX_FILE_BYTES,
  buildUserBackupPayload,
  parseAndValidateBackupJson,
  type BackupSummary,
  type CrediControlBackupPayloadV2,
} from '../utils/backup';
import {
  applyDocumentTheme,
  formatBackupDateTime,
  formatMemberSinceLabel,
  loadLocalUiSettings,
  saveLocalUiSettings,
  validateAvatarImageFile,
  type AppDateFormat,
  type AppLanguageCode,
  type AppThemeMode,
  type LocalUiSettings,
} from '../utils/configuracionView';
import { exportBackupJson } from '../utils/exportReports';
import { EditProfileModal } from '../components/configuracion/EditProfileModal';
import { SecurityPasswordModal } from '../components/configuracion/SecurityPasswordModal';
import {
  SupportCenterModal,
  type SupportModalMode,
} from '../components/configuracion/SupportCenterModal';
import { NotificationPreferencesModal } from '../components/notificaciones/NotificationPreferencesModal';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';

export function SettingsPage() {
  const {
    user,
    preferences,
    cards,
    transactions,
    ledgerPayments,
    statementRecords,
    budgets,
    incomes,
    reserves,
    notificationDevices,
    savePreferences,
    evaluateAndSyncAlerts,
    restoreBackup,
  } = useApp();

  const uiStorageUserKey = user?.uid || 'anon';
  const [uiSettings, setUiSettings] = useState<LocalUiSettings>(() =>
    loadLocalUiSettings(uiStorageUserKey),
  );

  useEffect(() => {
    const loaded = loadLocalUiSettings(uiStorageUserKey);
    setUiSettings(loaded);
    applyDocumentTheme(loaded.theme);
  }, [uiStorageUserKey]);

  const updateUiSettings = (patch: Partial<LocalUiSettings>) => {
    setUiSettings((prev) => {
      const next = { ...prev, ...patch };
      saveLocalUiSettings(uiStorageUserKey, next);
      if (patch.theme) {
        applyDocumentTheme(patch.theme);
      }
      return next;
    });
  };

  const resolvedPrefs = useMemo(() => resolveAlertPreferences(preferences), [preferences]);

  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [alertsModalOpen, setAlertsModalOpen] = useState(false);
  const [alertsInitialTab, setAlertsInitialTab] = useState<'reglas' | 'push'>('reglas');
  const [evaluatingAlerts, setEvaluatingAlerts] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [supportMode, setSupportMode] = useState<SupportModalMode>(null);

  const [restoring, setRestoring] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{
    data: CrediControlBackupPayloadV2;
    summary: BackupSummary;
    warnings: string[];
    fileName: string;
  } | null>(null);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const displayName = preferences.displayName || user?.displayName || 'Usuario';
  const displayEmail = user?.email || 'Correo no disponible';
  const avatarSrc = uiSettings.avatarDataUrl || user?.photoURL || null;
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'CF';

  const memberSince = formatMemberSinceLabel(user?.metadata?.creationTime);
  const activeDevicesCount = notificationDevices.filter((d) => d.active).length;

  const persistPrefPatch = async (
    keyLabel: string,
    patch: Partial<{
      primaryCurrency: Currency;
      inAppNotificationsEnabled: boolean;
      pushNotificationsEnabled: boolean;
      notifyDueDate: boolean;
    }>,
  ) => {
    setSavingKey(keyLabel);
    try {
      await savePreferences({
        displayName,
        primaryCurrency: patch.primaryCurrency ?? (preferences.primaryCurrency || 'DOP'),
        ...resolvedPrefs,
        ...patch,
      });
      toast.success('Preferencia guardada.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar la configuración.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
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
        updateUiSettings({ avatarDataUrl: reader.result });
        toast.success('Foto de perfil actualizada.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateBackup = () => {
    const payload = buildUserBackupPayload({
      preferences,
      cards,
      transactions,
      payments: ledgerPayments,
      statementRecords,
      budgets,
      incomes,
      reserves,
    });
    const nowIso = new Date().toISOString();
    exportBackupJson(payload, `credicontrol_respaldo_${nowIso.slice(0, 10)}.json`);
    updateUiSettings({ lastBackupIso: nowIso });
    toast.success('Respaldo completo descargado en formato JSON.');
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > BACKUP_MAX_FILE_BYTES) {
      toast.error('El archivo supera el tamaño máximo permitido de 5 MB.');
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseAndValidateBackupJson(text);
      if (!parsed.ok) {
        toast.error(parsed.error);
        return;
      }
      setPendingRestore({
        data: parsed.data,
        summary: parsed.summary,
        warnings: parsed.warnings,
        fileName: file.name,
      });
    } catch {
      toast.error('No se pudo leer el archivo JSON seleccionado.');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setRestoring(true);
    try {
      const result = await restoreBackup(pendingRestore.data);
      toast.success(
        `Restauración completada: ${result.imported} registros importados, ${result.skipped} omitidos.`,
      );
      setPendingRestore(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'No se pudo completar la restauración.',
      );
    } finally {
      setRestoring(false);
    }
  };

  const handleEvaluateAlerts = async () => {
    setEvaluatingAlerts(true);
    try {
      const res = await evaluateAndSyncAlerts();
      toast.success(
        res.created > 0
          ? `Se generaron ${res.created} nuevas alertas.`
          : `Alertas al día (${res.total} evaluadas).`,
      );
    } catch {
      toast.error('No se pudieron evaluar las alertas.');
    } finally {
      setEvaluatingAlerts(false);
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-label="Seleccionar foto de perfil"
        onChange={handleAvatarFile}
      />
      <input
        ref={restoreInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Seleccionar archivo de respaldo JSON"
        onChange={(e) => void handleSelectRestoreFile(e)}
      />

      {/* Top Header matching visual reference */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2B7BF6] to-[#1150C4] text-white shadow-md shadow-blue-600/20">
            <Settings className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F2749] dark:text-white sm:text-[26px]">
              Configuración
            </h1>
            <p className="text-xs font-medium text-[#475569] dark:text-slate-400 sm:text-sm">
              Personaliza tu experiencia en Mi Control Financiero
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setAlertsInitialTab('reglas');
            setAlertsModalOpen(true);
          }}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-4 text-xs font-bold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 hover:bg-[#EBF2FE] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 cursor-pointer sm:text-sm"
        >
          <Pencil className="h-4 w-4 text-[#1D63DC]" />
          Reglas y Alertas
        </button>
      </div>

      {/* 2-Column Bento Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.06fr_0.94fr]">
        {/* Card 1: Perfil de Usuario */}
        <section
          aria-label="Perfil de Usuario"
          className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <User className="h-5 w-5 text-[#1D63DC]" />
              <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749] dark:text-white">
                Perfil de Usuario
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setEditProfileOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3.5 text-xs font-bold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 hover:bg-[#EBF2FE] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5 text-[#1D63DC]" />
              Editar Perfil
            </button>
          </div>

          <div className="my-auto flex flex-col items-center gap-5 py-2 sm:flex-row sm:items-center">
            {/* Avatar + Camera Trigger */}
            <div className="relative h-28 w-28 shrink-0">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="h-28 w-28 rounded-full border-4 border-slate-100 object-cover shadow-sm dark:border-slate-800"
                />
              ) : (
                <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-slate-100 bg-gradient-to-br from-[#0D3884] to-[#1D63DC] text-2xl font-extrabold text-white shadow-sm dark:border-slate-800">
                  {initials}
                </div>
              )}

              <button
                type="button"
                aria-label="Cambiar foto de perfil"
                onClick={() => avatarInputRef.current?.click()}
                className="absolute right-0 bottom-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#1465F1] text-white shadow-md transition-transform hover:scale-105 dark:border-slate-900 cursor-pointer"
              >
                <Camera className="h-4 w-4" />
              </button>
            </div>

            {/* Profile Metadata */}
            <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
              <p className="truncate text-xl font-extrabold tracking-tight text-[#0F2749] dark:text-white">
                {displayName}
              </p>

              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F2749] dark:text-slate-200">
                <Crown className="h-4 w-4 fill-amber-400 text-amber-500" />
                {user?.emailVerified ? 'Cuenta Verificada' : 'Verificación Pendiente'}
              </p>

              <div className="space-y-1.5 pt-0.5 text-xs font-medium text-[#334155] dark:text-slate-300">
                <p className="flex items-center justify-center gap-2 sm:justify-start">
                  <Mail className="h-4 w-4 shrink-0 text-[#1D63DC]" />
                  <span className="truncate">{displayEmail}</span>
                </p>
                <p className="flex items-center justify-center gap-2 sm:justify-start">
                  <CreditCard className="h-4 w-4 shrink-0 text-[#1D63DC]" />
                  <span>
                    {cards.length} {cards.length === 1 ? 'tarjeta registrada' : 'tarjetas registradas'} ·{' '}
                    {preferences.primaryCurrency || 'DOP'}
                  </span>
                </p>
                <p className="flex items-center justify-center gap-2 sm:justify-start">
                  <Calendar className="h-4 w-4 shrink-0 text-[#1D63DC]" />
                  <span>Miembro desde: {memberSince}</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Card 2: Preferencias Generales */}
        <section
          aria-label="Preferencias Generales"
          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mb-3.5 flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-[#1D63DC]" />
            <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749] dark:text-white">
              Preferencias Generales
            </h2>
          </div>

          <div className="space-y-2.5">
            {/* Idioma */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EBF2FE] text-[#1D63DC] dark:bg-blue-950/60">
                  <Globe className="h-4.5 w-4.5" />
                </span>
                <label htmlFor="cfg-lang" className="text-[13.5px] font-semibold text-[#0F2749] dark:text-slate-100">
                  Idioma
                </label>
              </div>
              <div className="relative w-44 sm:w-48">
                <select
                  id="cfg-lang"
                  value={uiSettings.language}
                  onChange={(e) => {
                    const lang = e.target.value as AppLanguageCode;
                    updateUiSettings({ language: lang });
                    toast.success('Idioma regional actualizado.');
                  }}
                  className="h-9 w-full appearance-none rounded-xl border border-slate-200 bg-white pr-8 pl-3 text-xs font-semibold text-[#0F2749] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <option value="es-DO">🇩🇴 Español (RD)</option>
                  <option value="es-419">🌎 Español (LatAm)</option>
                  <option value="en-US">🇺🇸 English (US)</option>
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              </div>
            </div>

            {/* Tema */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EBF2FE] text-[#1D63DC] dark:bg-blue-950/60">
                  <Palette className="h-4.5 w-4.5" />
                </span>
                <label htmlFor="cfg-theme" className="text-[13.5px] font-semibold text-[#0F2749] dark:text-slate-100">
                  Tema
                </label>
              </div>
              <div className="relative w-44 sm:w-48">
                <select
                  id="cfg-theme"
                  value={uiSettings.theme}
                  onChange={(e) => {
                    const mode = e.target.value as AppThemeMode;
                    updateUiSettings({ theme: mode });
                    toast.success(mode === 'dark' ? 'Modo oscuro activado.' : 'Modo claro activado.');
                  }}
                  className="h-9 w-full appearance-none rounded-xl border border-slate-200 bg-white pr-8 pl-3 text-xs font-semibold text-[#0F2749] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <option value="light">Modo Claro</option>
                  <option value="dark">Modo Oscuro</option>
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              </div>
            </div>

            {/* Modo Oscuro Switch */}
            <div className="flex min-h-[38px] items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EBF2FE] text-[#1D63DC] dark:bg-blue-950/60">
                  <Moon className="h-4.5 w-4.5" />
                </span>
                <span className="text-[13.5px] font-semibold text-[#0F2749] dark:text-slate-100">
                  Modo Oscuro
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={uiSettings.theme === 'dark'}
                aria-label="Modo Oscuro"
                onClick={() => {
                  const nextTheme: AppThemeMode = uiSettings.theme === 'dark' ? 'light' : 'dark';
                  updateUiSettings({ theme: nextTheme });
                  toast.success(
                    nextTheme === 'dark' ? 'Modo oscuro activado.' : 'Modo claro activado.',
                  );
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                  uiSettings.theme === 'dark' ? 'bg-[#0D63F3]' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    uiSettings.theme === 'dark' ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Moneda Principal */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EBF2FE] text-[#1D63DC] dark:bg-blue-950/60">
                  <CircleDollarSign className="h-4.5 w-4.5" />
                </span>
                <label htmlFor="cfg-currency" className="text-[13.5px] font-semibold text-[#0F2749] dark:text-slate-100">
                  Moneda Principal
                </label>
              </div>
              <div className="relative w-44 sm:w-48">
                <select
                  id="cfg-currency"
                  disabled={savingKey === 'primaryCurrency'}
                  value={preferences.primaryCurrency || 'DOP'}
                  onChange={(e) =>
                    void persistPrefPatch('primaryCurrency', {
                      primaryCurrency: e.target.value as Currency,
                    })
                  }
                  className="h-9 w-full appearance-none rounded-xl border border-slate-200 bg-white pr-8 pl-3 text-xs font-semibold text-[#0F2749] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c === 'DOP' ? 'DOP (RD$)' : 'USD (US$)'}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              </div>
            </div>

            {/* Formato de Fecha */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EBF2FE] text-[#1D63DC] dark:bg-blue-950/60">
                  <CalendarDays className="h-4.5 w-4.5" />
                </span>
                <label htmlFor="cfg-datefmt" className="text-[13.5px] font-semibold text-[#0F2749] dark:text-slate-100">
                  Formato de Fecha
                </label>
              </div>
              <div className="relative w-44 sm:w-48">
                <select
                  id="cfg-datefmt"
                  value={uiSettings.dateFormat}
                  onChange={(e) => {
                    updateUiSettings({ dateFormat: e.target.value as AppDateFormat });
                    toast.success('Formato de fecha actualizado.');
                  }}
                  className="h-9 w-full appearance-none rounded-xl border border-slate-200 bg-white pr-8 pl-3 text-xs font-semibold text-[#0F2749] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <option value="DD/MM/YYYY">DD/MM/AAAA</option>
                  <option value="MM/DD/YYYY">MM/DD/AAAA</option>
                  <option value="YYYY-MM-DD">AAAA-MM-DD</option>
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              </div>
            </div>
          </div>
        </section>

        {/* Card 3: Notificaciones */}
        <section
          aria-label="Notificaciones"
          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mb-3.5">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 fill-[#1D63DC] text-[#1D63DC]" />
              <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749] dark:text-white">
                Notificaciones
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Recibe alertas sobre tus movimientos y vencimientos
            </p>
          </div>

          <div className="space-y-3">
            {[
              {
                key: 'inAppNotificationsEnabled' as const,
                label: 'Notificaciones en la App',
                Icon: Bell,
              },
              {
                key: 'pushNotificationsEnabled' as const,
                label: 'Notificaciones Push',
                Icon: Smartphone,
              },
              {
                key: 'notifyDueDate' as const,
                label: 'Alertas de Vencimiento',
                Icon: CalendarDays,
              },
            ].map(({ key, label, Icon }) => {
              const checked = Boolean(resolvedPrefs[key]);
              return (
                <div key={key} className="flex min-h-[38px] items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EBF2FE] text-[#1D63DC] dark:bg-blue-950/60">
                      <Icon className="h-4.5 w-4.5" />
                    </span>
                    <span className="text-[13.5px] font-semibold text-[#0F2749] dark:text-slate-100">
                      {label}
                    </span>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={label}
                    disabled={savingKey === key}
                    onClick={() => void persistPrefPatch(key, { [key]: !checked })}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                      checked ? 'bg-[#0D63F3]' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                        checked ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Card 4: Seguridad */}
        <section
          aria-label="Seguridad"
          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mb-3.5 flex items-center gap-2">
            <Shield className="h-5 w-5 fill-[#1D63DC] text-[#1D63DC]" />
            <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749] dark:text-white">
              Seguridad
            </h2>
          </div>

          <div className="space-y-3">
            {/* Cambiar Contraseña */}
            <div className="flex min-h-[38px] items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EBF2FE] text-[#1D63DC] dark:bg-blue-950/60">
                  <Lock className="h-4.5 w-4.5" />
                </span>
                <span className="text-[13.5px] font-semibold text-[#0F2749] dark:text-slate-100">
                  Cambiar Contraseña
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSecurityModalOpen(true)}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3.5 text-xs font-bold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 hover:bg-[#EBF2FE] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#1D63DC]" />
                Cambiar
              </button>
            </div>

            {/* Verificación / Sesión */}
            <div className="flex min-h-[38px] items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E6F9ED] text-[#16A34A] dark:bg-emerald-950/60">
                  <ShieldCheck className="h-4.5 w-4.5" />
                </span>
                <span className="text-[13.5px] font-semibold text-[#0F2749] dark:text-slate-100">
                  Protección de Cuenta
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(user?.emailVerified)}
                aria-label="Protección de Cuenta"
                onClick={() => setSecurityModalOpen(true)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                  user?.emailVerified ? 'bg-[#0D63F3]' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    user?.emailVerified ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Gestionar Dispositivos */}
            <div className="flex min-h-[38px] items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EBF2FE] text-[#1D63DC] dark:bg-blue-950/60">
                  <Fingerprint className="h-4.5 w-4.5" />
                </span>
                <span className="text-[13.5px] font-semibold text-[#0F2749] dark:text-slate-100">
                  Gestionar Dispositivos
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAlertsInitialTab('push');
                  setAlertsModalOpen(true);
                }}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-bold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 hover:bg-[#EBF2FE] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <Smartphone className="h-3.5 w-3.5 text-[#1D63DC]" />
                Ver Dispositivos{activeDevicesCount > 0 ? ` (${activeDevicesCount})` : ''}
              </button>
            </div>
          </div>
        </section>

        {/* Card 5: Respaldo y Datos */}
        <section
          aria-label="Respaldo y Datos"
          className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <CloudUpload className="h-5 w-5 text-[#1D63DC]" />
                <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749] dark:text-white">
                  Respaldo y Datos
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Realiza una copia de seguridad de tus datos
              </p>
            </div>

            <button
              type="button"
              onClick={handleCreateBackup}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#1A73F8] to-[#0E56D8] px-4 text-xs font-bold text-white shadow-md shadow-blue-600/20 transition-all hover:brightness-105 cursor-pointer sm:text-sm"
            >
              <CloudUpload className="h-4 w-4" />
              Crear Respaldo
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <p className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 fill-[#16A34A] text-white" />
              <span>
                Último respaldo:{' '}
                <strong className="font-semibold text-[#0F2749] tabular-nums dark:text-white">
                  {formatBackupDateTime(uiSettings.lastBackupIso, uiSettings.dateFormat)}
                </strong>
              </span>
            </p>

            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63DC] hover:underline cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              Restaurar JSON
            </button>
          </div>
        </section>

        {/* Card 6: Soporte */}
        <section
          aria-label="Soporte"
          className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <div className="flex items-center gap-2">
              <Headphones className="h-5 w-5 text-[#1D63DC]" />
              <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749] dark:text-white">
                Soporte
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              ¿Necesitas ayuda? Estamos para asistirte
            </p>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setSupportMode('help')}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200/90 bg-white px-4 text-xs font-bold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 hover:bg-[#EBF2FE] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <BookOpen className="h-4 w-4 text-[#1D63DC]" />
              Centro de Ayuda
            </button>

            <button
              type="button"
              onClick={() => setSupportMode('contact')}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200/90 bg-white px-4 text-xs font-bold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 hover:bg-[#EBF2FE] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <Send className="h-4 w-4 text-[#1D63DC]" />
              Contactar Soporte
            </button>
          </div>
        </section>
      </div>

      {/* Modals */}
      <EditProfileModal
        open={editProfileOpen}
        onOpenChange={setEditProfileOpen}
        avatarUrl={avatarSrc}
        onAvatarChange={(dataUrl) => updateUiSettings({ avatarDataUrl: dataUrl })}
      />

      <NotificationPreferencesModal
        open={alertsModalOpen}
        onOpenChange={setAlertsModalOpen}
        onEvaluateAlerts={handleEvaluateAlerts}
        evaluating={evaluatingAlerts}
        initialTab={alertsInitialTab}
      />

      <SecurityPasswordModal
        open={securityModalOpen}
        onOpenChange={setSecurityModalOpen}
      />

      <SupportCenterModal
        mode={supportMode}
        onModeChange={setSupportMode}
        onOpenRestorePicker={() => restoreInputRef.current?.click()}
      />

      {/* Validated Backup Restore Preview Modal */}
      <Dialog
        open={Boolean(pendingRestore)}
        onOpenChange={(open) => {
          if (!open && !restoring) setPendingRestore(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] max-w-md overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
          <div className="bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 text-white sm:px-6">
            <DialogTitle className="text-lg font-bold tracking-tight text-white">
              Confirmar restauración de respaldo
            </DialogTitle>
            <DialogDescription className="text-xs text-blue-100/90">
              Revisa el resumen validado antes de importar registros
            </DialogDescription>
          </div>

          {pendingRestore && (
            <div className="space-y-4 bg-[#F8FAFC] p-5 sm:p-6">
              <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
                <p className="font-bold text-[#0F2749]">{pendingRestore.fileName}</p>
                <p className="mt-0.5 text-slate-500">
                  Versión v{pendingRestore.summary.version}
                  {pendingRestore.summary.exportedAt
                    ? ` · Exportado ${pendingRestore.summary.exportedAt.slice(0, 10)}`
                    : ''}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  ['Tarjetas', pendingRestore.summary.cards],
                  ['Movimientos', pendingRestore.summary.transactions],
                  ['Pagos', pendingRestore.summary.payments],
                  ['Estados de cuenta', pendingRestore.summary.statements],
                  ['Presupuestos', pendingRestore.summary.budgets],
                  ['Ingresos', pendingRestore.summary.incomes],
                  ['Reservas', pendingRestore.summary.reserves],
                ].map(([label, count]) => (
                  <div
                    key={String(label)}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2"
                  >
                    <span className="text-slate-600">{label}</span>
                    <span className="font-mono font-bold text-[#0F2749] tabular-nums">{count}</span>
                  </div>
                ))}
              </div>

              {pendingRestore.warnings.length > 0 && (
                <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>Notas de importación</span>
                  </div>
                  {pendingRestore.warnings.map((w, idx) => (
                    <p key={idx}>{w}</p>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => setPendingRestore(null)}
                  className="h-9.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-[#0F2749] hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => void handleConfirmRestore()}
                  className="h-9.5 rounded-xl bg-[#1465F1] px-4 text-xs font-bold text-white shadow-2xs hover:bg-[#0E54D0] disabled:opacity-50 cursor-pointer"
                >
                  {restoring ? 'Restaurando...' : 'Importar respaldo'}
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
