import { Bell, CalendarDays, PieChart, Settings, Smartphone } from 'lucide-react';
import type { ResolvedAlertPreferences } from '../../types/notification';

export type QuickToggleKey =
  | 'inAppNotificationsEnabled'
  | 'pushNotificationsEnabled'
  | 'notifyDueDate'
  | 'notifyBudget100';

interface NotificationConfigCardProps {
  prefs: ResolvedAlertPreferences;
  savingKey: QuickToggleKey | null;
  onToggleSetting: (key: QuickToggleKey, nextVal: boolean) => void;
}

const TOGGLE_ITEMS: Array<{
  key: QuickToggleKey;
  label: string;
  Icon: typeof Bell;
}> = [
  {
    key: 'inAppNotificationsEnabled',
    label: 'Notificaciones en la App',
    Icon: Bell,
  },
  {
    key: 'pushNotificationsEnabled',
    label: 'Notificaciones Push',
    Icon: Smartphone,
  },
  {
    key: 'notifyDueDate',
    label: 'Alertas de Vencimiento',
    Icon: CalendarDays,
  },
  {
    key: 'notifyBudget100',
    label: 'Alertas de Presupuesto',
    Icon: PieChart,
  },
];

export function NotificationConfigCard({
  prefs,
  savingKey,
  onToggleSetting,
}: NotificationConfigCardProps) {
  return (
    <section
      aria-label="Configuración de Notificaciones"
      className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-3.5 flex items-center gap-2">
        <Settings className="h-5 w-5 text-[#1D63DC]" />
        <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
          Configuración de Notificaciones
        </h2>
      </div>

      <div className="space-y-3">
        {TOGGLE_ITEMS.map(({ key, label, Icon }) => {
          const checked = Boolean(prefs[key]);
          const isSaving = savingKey === key;

          return (
            <div
              key={key}
              className="flex min-h-[42px] items-center justify-between gap-3 rounded-xl px-1 py-0.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EBF2FE] text-[#1D63DC]">
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="truncate text-[13.5px] font-semibold text-[#0F2749]">
                  {label}
                </span>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={label}
                disabled={isSaving}
                onClick={() => onToggleSetting(key, !checked)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 disabled:opacity-60 cursor-pointer ${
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
    </section>
  );
}
