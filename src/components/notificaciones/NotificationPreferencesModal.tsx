import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Clock,
  RefreshCw,
  Share,
  SlidersHorizontal,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useApp } from '../../context/AppContext';
import {
  detectPushEnvironment,
  getCurrentLocalDeviceId,
  getDefaultDeviceLabel,
} from '../../services/NotificationService';
import { TIME_HHMM_REGEX } from '../../types/notification';
import { resolveAlertPreferences } from '../../utils/alerts';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

interface NotificationPreferencesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEvaluateAlerts: () => Promise<void>;
  evaluating: boolean;
  initialTab?: PrefModalTab;
}

type PrefModalTab = 'reglas' | 'push';

const RULE_SWITCHES: Array<{
  key:
    | 'notifyDueDate'
    | 'notifyCutoffDate'
    | 'notifyUtilization50'
    | 'notifyUtilization80'
    | 'notifyLowAvailability'
    | 'notifyBudget80'
    | 'notifyBudget100'
    | 'notifyReserveIncomplete'
    | 'notifyPendingPayment';
  label: string;
  desc: string;
}> = [
  { key: 'notifyDueDate', label: 'Vencimiento próximo / hoy', desc: 'Avisa antes y el día límite de pago.' },
  { key: 'notifyCutoffDate', label: 'Fecha de corte próxima', desc: 'Anticipa el cierre de ciclo de tu tarjeta.' },
  { key: 'notifyUtilization50', label: 'Utilización superior al 50%', desc: 'Control preventivo del cupo usado.' },
  { key: 'notifyUtilization80', label: 'Utilización crítica (> 80%)', desc: 'Riesgo alto de sobregiro o interés.' },
  { key: 'notifyLowAvailability', label: 'Disponibilidad baja', desc: 'Cuando tu crédito libre baja del umbral.' },
  { key: 'notifyBudget80', label: 'Presupuesto al 80%', desc: 'Advertencia antes de agotar la categoría.' },
  { key: 'notifyBudget100', label: 'Presupuesto al 100%', desc: 'Límite mensual alcanzado o excedido.' },
  { key: 'notifyReserveIncomplete', label: 'Reserva incompleta', desc: 'Reservas por debajo de su meta próxima.' },
  { key: 'notifyPendingPayment', label: 'Pagos por confirmar', desc: 'Pagos registrados en estado pendiente.' },
];

export function NotificationPreferencesModal({
  open,
  onOpenChange,
  onEvaluateAlerts,
  evaluating,
  initialTab = 'reglas',
}: NotificationPreferencesModalProps) {
  const {
    preferences,
    notificationDevices,
    savePreferences,
    registerPushDevice,
    removePushDevice,
  } = useApp();

  const resolved = useMemo(() => resolveAlertPreferences(preferences), [preferences]);
  const [tab, setTab] = useState<PrefModalTab>(initialTab);
  const [draft, setDraft] = useState(resolved);
  const [saving, setSaving] = useState(false);

  const [deviceLabel, setDeviceLabel] = useState(() => getDefaultDeviceLabel());
  const [registering, setRegistering] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const pushEnv = useMemo(() => detectPushEnvironment(), [notificationDevices.length]);
  const localDeviceId = useMemo(() => getCurrentLocalDeviceId(), [notificationDevices.length]);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setDraft(resolveAlertPreferences(preferences));
    }
  }, [initialTab, open, preferences]);

  const handleSaveRules = async () => {
    if (!TIME_HHMM_REGEX.test(draft.allowedHoursStart) || !TIME_HHMM_REGEX.test(draft.allowedHoursEnd)) {
      toast.error('Ingresa un horario válido en formato HH:MM.');
      return;
    }
    setSaving(true);
    try {
      await savePreferences({
        displayName: preferences.displayName || 'Usuario',
        primaryCurrency: preferences.primaryCurrency || 'DOP',
        ...draft,
      });
      toast.success('Preferencias de notificaciones actualizadas.');
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudieron guardar las preferencias.');
    } finally {
      setSaving(false);
    }
  };

  const handleRegisterDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegistering(true);
    try {
      const res = await registerPushDevice(deviceLabel);
      if (res.ok) {
        toast.success('Dispositivo vinculado con Supabase Realtime.');
      } else {
        toast.error(res.error || 'No se pudo activar push en este dispositivo.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al vincular dispositivo.');
    } finally {
      setRegistering(false);
    }
  };

  const handleRemoveDevice = async (id: string) => {
    setRemovingId(id);
    try {
      await removePushDevice(id);
      toast.success('Dispositivo desvinculado.');
    } catch {
      toast.error('No se pudo desvincular el dispositivo.');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] max-w-2xl flex-col overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
        {/* Navy-Blue Header */}
        <div className="shrink-0 bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 text-white sm:px-6">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <SlidersHorizontal className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-bold tracking-tight text-white">
                Preferencias y Dispositivos Push
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100/90">
                Configura umbrales, horario permitido y dispositivos vinculados
              </DialogDescription>
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-white/10 p-1 ring-1 ring-white/15">
              <button
                type="button"
                onClick={() => setTab('reglas')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  tab === 'reglas' ? 'bg-white text-[#0F2749]' : 'text-blue-100 hover:text-white'
                }`}
              >
                Reglas y Horario
              </button>
              <button
                type="button"
                onClick={() => setTab('push')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  tab === 'push' ? 'bg-white text-[#0F2749]' : 'text-blue-100 hover:text-white'
                }`}
              >
                Dispositivos Push ({notificationDevices.length})
              </button>
            </div>

            <button
              type="button"
              disabled={evaluating}
              onClick={() => void onEvaluateAlerts()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/15 px-3 text-xs font-semibold text-white ring-1 ring-white/20 hover:bg-white/25 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${evaluating ? 'animate-spin' : ''}`} />
              {evaluating ? 'Evaluando...' : 'Evaluar alertas'}
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#F8FAFC] p-5 sm:p-6">
          {tab === 'reglas' ? (
            <>
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 sm:grid-cols-3">
                <div className="space-y-1">
                  <label htmlFor="pref-days-due" className="block text-[11px] font-bold text-[#0F2749]">
                    Días antes del vencimiento
                  </label>
                  <input
                    id="pref-days-due"
                    type="number"
                    min={1}
                    max={30}
                    value={draft.alertDaysBeforeDue}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, alertDaysBeforeDue: Number(e.target.value) || 1 }))
                    }
                    className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-[#0F2749] tabular-nums"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="pref-days-cut" className="block text-[11px] font-bold text-[#0F2749]">
                    Días antes del corte
                  </label>
                  <input
                    id="pref-days-cut"
                    type="number"
                    min={1}
                    max={20}
                    value={draft.alertDaysBeforeCutoff}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        alertDaysBeforeCutoff: Number(e.target.value) || 1,
                      }))
                    }
                    className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-[#0F2749] tabular-nums"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="pref-low-avail" className="block text-[11px] font-bold text-[#0F2749]">
                    Umbral disponibilidad (%)
                  </label>
                  <input
                    id="pref-low-avail"
                    type="number"
                    min={5}
                    max={80}
                    value={draft.lowAvailabilityThreshold}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        lowAvailabilityThreshold: Number(e.target.value) || 25,
                      }))
                    }
                    className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-[#0F2749] tabular-nums"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <div className="mb-2.5 flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#1D63DC]" />
                  <h3 className="text-xs font-bold text-[#0F2749]">
                    Horario permitido (America/Santo_Domingo)
                  </h3>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="pref-hr-start" className="block text-[11px] font-semibold text-slate-600">
                      Desde
                    </label>
                    <input
                      id="pref-hr-start"
                      type="time"
                      value={draft.allowedHoursStart}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, allowedHoursStart: e.target.value }))
                      }
                      className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-[#0F2749] tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="pref-hr-end" className="block text-[11px] font-semibold text-slate-600">
                      Hasta
                    </label>
                    <input
                      id="pref-hr-end"
                      type="time"
                      value={draft.allowedHoursEnd}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, allowedHoursEnd: e.target.value }))
                      }
                      className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-[#0F2749] tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white px-4">
                {RULE_SWITCHES.map((rule) => {
                  const checked = Boolean(draft[rule.key]);
                  return (
                    <div key={rule.key} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#0F2749]">{rule.label}</p>
                        <p className="text-[11px] text-slate-500">{rule.desc}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        aria-label={rule.label}
                        onClick={() =>
                          setDraft((d) => ({ ...d, [rule.key]: !checked }))
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                          checked ? 'bg-[#0D63F3]' : 'bg-slate-200'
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
            </>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EBF2FE] text-[#1D63DC]">
                    <Smartphone className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#0F2749]">
                      Estado de notificaciones (Supabase Realtime)
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">{pushEnv.statusMessage}</p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-50 px-3 py-2">
                    <p className="text-[10px] font-semibold text-slate-500">Permiso</p>
                    <p className="text-xs font-bold text-[#0F2749]">
                      {pushEnv.permission === 'granted'
                        ? 'Concedido'
                        : pushEnv.permission === 'denied'
                          ? 'Bloqueado'
                          : pushEnv.permission === 'default'
                            ? 'Pendiente'
                            : 'No soportado'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2">
                    <p className="text-[10px] font-semibold text-slate-500">Web Push externo</p>
                    <p className="text-xs font-bold text-[#0F2749]">
                      {pushEnv.hasVapidKey ? 'Configurado' : 'Opcional'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2">
                    <p className="text-[10px] font-semibold text-slate-500">Modo</p>
                    <p className="text-xs font-bold text-[#0F2749]">
                      {pushEnv.isStandalonePwa ? 'PWA instalada' : 'Navegador'}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => void handleRegisterDevice(e)}
                  className="mt-4 flex flex-col gap-2.5 border-t border-slate-100 pt-3.5 sm:flex-row sm:items-end"
                >
                  <div className="flex-1 space-y-1">
                    <label htmlFor="modal-device-label" className="block text-[11px] font-bold text-[#0F2749]">
                      Nombre del dispositivo
                    </label>
                    <input
                      id="modal-device-label"
                      value={deviceLabel}
                      onChange={(e) => setDeviceLabel(e.target.value)}
                      maxLength={80}
                      className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-[#0F2749]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={registering || !pushEnv.canRequestPush}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#1465F1] px-4 text-xs font-bold text-white shadow-2xs hover:bg-[#0E54D0] disabled:opacity-45 cursor-pointer"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    {registering ? 'Vinculando...' : 'Activar push aquí'}
                  </button>
                </form>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <div className="flex items-start gap-2.5">
                  <Share className="mt-0.5 h-4 w-4 shrink-0 text-[#1D63DC]" />
                  <p className="text-xs text-slate-600">
                    <strong className="text-[#0F2749]">iPhone / iPad (iOS 16.4+):</strong> abre CrediControl en Safari, pulsa <strong>Compartir</strong> → <strong>Añadir a pantalla de inicio</strong> y activa push desde el ícono instalado.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <h3 className="text-xs font-bold text-[#0F2749]">
                  Dispositivos vinculados ({notificationDevices.length})
                </h3>
                {notificationDevices.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    Aún no tienes dispositivos registrados para notificaciones push.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-slate-100">
                    {notificationDevices.map((dev) => (
                      <li key={dev.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#0F2749]">
                            {dev.deviceLabel}{' '}
                            {localDeviceId === dev.id && (
                              <span className="ml-1 text-[11px] font-semibold text-[#1D63DC]">
                                · Este dispositivo
                              </span>
                            )}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {dev.platform.toUpperCase()} · •••• {dev.token.slice(-6)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={removingId === dev.id}
                          onClick={() => void handleRemoveDevice(dev.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Quitar
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>

        {tab === 'reglas' && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3 sm:px-6">
            <Link
              to="/configuracion"
              onClick={() => onOpenChange(false)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63DC] hover:underline"
            >
              Ir a Configuración completa
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-[#0F2749] hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveRules()}
                className="h-9 rounded-xl bg-[#1465F1] px-4 text-xs font-bold text-white shadow-2xs hover:bg-[#0E54D0] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Guardando...' : 'Guardar preferencias'}
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
