import { useMemo, useState } from 'react';
import { AlertCircle, Bell, CalendarDays, Check } from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import type { NotificationRecord } from '../types/notification';
import { resolveAlertPreferences } from '../utils/alerts';
import {
  computeNotificationsSummary,
  filterAndSortNotifications,
  type NotificationsFilterOption,
} from '../utils/notificacionesView';
import {
  NotificationConfigCard,
  type QuickToggleKey,
} from '../components/notificaciones/NotificationConfigCard';
import { NotificationPreferencesModal } from '../components/notificaciones/NotificationPreferencesModal';
import { NotificationsListCard } from '../components/notificaciones/NotificationsListCard';
import { QuickActionsCard } from '../components/notificaciones/QuickActionsCard';

export function NotificationsPage() {
  const {
    preferences,
    notifications,
    unreadNotificationsCount,
    evaluateAndSyncAlerts,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    savePreferences,
  } = useApp();

  const [filter, setFilter] = useState<NotificationsFilterOption>('all');
  const [evaluating, setEvaluating] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [savingToggleKey, setSavingToggleKey] = useState<QuickToggleKey | null>(null);
  const [preferencesModalOpen, setPreferencesModalOpen] = useState(false);

  const resolvedPrefs = useMemo(() => resolveAlertPreferences(preferences), [preferences]);

  const summary = useMemo(
    () => computeNotificationsSummary(notifications),
    [notifications],
  );

  const visibleNotifications = useMemo(
    () => filterAndSortNotifications(notifications, filter),
    [filter, notifications],
  );

  const handleMarkAllRead = async () => {
    if (unreadNotificationsCount === 0) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      toast.success('Todas las notificaciones fueron marcadas como leídas.');
    } catch {
      toast.error('No se pudieron actualizar las notificaciones.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleEvaluateAlerts = async () => {
    setEvaluating(true);
    try {
      const result = await evaluateAndSyncAlerts();
      if (result.created > 0) {
        toast.success(`Se detectaron ${result.created} nueva(s) alerta(s).`);
      } else {
        toast.info(
          result.total > 0
            ? `Evaluación al día: ${result.total} alertas activas revisadas.`
            : 'Evaluación completada: no hay alertas nuevas pendientes.',
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudieron evaluar las alertas.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleToggleRead = async (item: NotificationRecord) => {
    try {
      await markNotificationRead(item.id, !item.read);
      toast.success(
        item.read ? 'Notificación marcada como pendiente.' : 'Notificación marcada como leída.',
      );
    } catch {
      toast.error('No se pudo actualizar el estado de la notificación.');
    }
  };

  const handleDelete = async (item: NotificationRecord) => {
    try {
      await deleteNotification(item.id);
      toast.success('Notificación eliminada.');
    } catch {
      toast.error('No se pudo eliminar la notificación.');
    }
  };

  const handleToggleSetting = async (key: QuickToggleKey, nextVal: boolean) => {
    setSavingToggleKey(key);
    try {
      await savePreferences({
        displayName: preferences.displayName || 'Usuario',
        primaryCurrency: preferences.primaryCurrency || 'DOP',
        ...resolvedPrefs,
        [key]: nextVal,
      });
      toast.success('Preferencia guardada.');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'No se pudo guardar la configuración.',
      );
    } finally {
      setSavingToggleKey(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header matching visual reference */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2B7BF6] to-[#1150C4] text-white shadow-md shadow-blue-600/20">
            <Bell className="h-6 w-6 fill-white text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F2749] sm:text-[26px]">
              Notificaciones
            </h1>
            <p className="text-xs font-medium text-[#475569] sm:text-sm">
              Mantente informado sobre tus finanzas
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={markingAll || unreadNotificationsCount === 0}
          onClick={() => void handleMarkAllRead()}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-4 text-xs font-bold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 hover:bg-[#EBF2FE] disabled:opacity-50 cursor-pointer sm:text-sm"
        >
          <Check className="h-4 w-4 stroke-[2.5] text-[#1D63DC]" />
          Marcar todas como leídas
        </button>
      </div>

      {/* Row 1: 4 Gradient KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {/* Total Notificaciones */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0A2C6E] via-[#13449A] to-[#1A58BC] px-4 py-4 text-white shadow-md shadow-blue-950/15">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
            <Bell className="h-5 w-5 fill-white text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-100/90">Total Notificaciones</p>
            <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {summary.totalCount}
            </p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-emerald-300">
              {summary.criticalUnreadCount > 0
                ? `${summary.criticalUnreadCount} críticas pendientes`
                : 'Sin alertas críticas'}
            </p>
          </div>
        </div>

        {/* Leídas */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0B773C] via-[#13964E] to-[#1CB65F] px-4 py-4 text-white shadow-md shadow-emerald-950/15">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#128946] shadow-2xs">
            <Check className="h-6 w-6 stroke-[2.75]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-emerald-50/90">Leídas</p>
            <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {summary.readCount}
            </p>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full bg-white transition-all"
                  style={{ width: `${summary.readPercent}%` }}
                />
              </div>
              <span className="truncate text-[11px] font-medium text-emerald-50/90 tabular-nums">
                {summary.readPercent}% del total
              </span>
            </div>
          </div>
        </div>

        {/* Pendientes */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#5629BD] via-[#6D37D8] to-[#8743EE] px-4 py-4 text-white shadow-md shadow-purple-950/15">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#6D37D8] shadow-2xs">
            <AlertCircle className="h-6 w-6 stroke-[2.5]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-purple-100/90">Pendientes</p>
            <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {summary.unreadCount}
            </p>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full bg-white transition-all"
                  style={{ width: `${summary.unreadPercent}%` }}
                />
              </div>
              <span className="truncate text-[11px] font-medium text-purple-100/90 tabular-nums">
                {summary.unreadPercent}% del total
              </span>
            </div>
          </div>
        </div>

        {/* Última Notificación */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0A7B96] via-[#1096B2] to-[#17B3C8] px-4 py-4 text-white shadow-md shadow-cyan-950/15">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
            <CalendarDays className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-cyan-50/90">Última Notificación</p>
            <p className="mt-0.5 truncate font-mono text-lg font-extrabold tracking-tight tabular-nums sm:text-xl">
              {summary.latestLabel}
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: Notifications List (Left) + Config & Quick Actions (Right) */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.55fr_1fr]">
        <NotificationsListCard
          items={visibleNotifications}
          filter={filter}
          onFilterChange={setFilter}
          evaluating={evaluating}
          onEvaluateAlerts={() => void handleEvaluateAlerts()}
          onToggleRead={(item) => void handleToggleRead(item)}
          onDelete={(item) => void handleDelete(item)}
        />

        <div className="space-y-4">
          <NotificationConfigCard
            prefs={resolvedPrefs}
            savingKey={savingToggleKey}
            onToggleSetting={(key, val) => void handleToggleSetting(key, val)}
          />

          <QuickActionsCard onOpenPreferences={() => setPreferencesModalOpen(true)} />
        </div>
      </div>

      {/* Preferences & Push Devices Modal */}
      <NotificationPreferencesModal
        open={preferencesModalOpen}
        onOpenChange={setPreferencesModalOpen}
        onEvaluateAlerts={handleEvaluateAlerts}
        evaluating={evaluating}
      />
    </div>
  );
}
