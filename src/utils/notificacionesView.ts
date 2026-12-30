import {
  ALERT_TIMEZONE,
  ALERT_TYPE_LABELS,
  type NotificationRecord,
} from '../types/notification';
import { daysBetweenIso, getSantoDomingoNow } from './alerts';

export type NotificationsFilterOption =
  | 'all'
  | 'unread'
  | 'read'
  | 'critical'
  | 'warning'
  | 'info';

export interface NotificationsDashboardSummary {
  totalCount: number;
  readCount: number;
  unreadCount: number;
  readPercent: number;
  unreadPercent: number;
  criticalUnreadCount: number;
  latestLabel: string;
}

export interface NotificationBadgeMeta {
  label: string;
  variant: 'critical' | 'reminder' | 'warning' | 'info' | 'read';
  iconKind: 'alert' | 'check' | 'calendar' | 'info' | 'chart';
}

function resolveNotificationDateMs(item: NotificationRecord): number {
  if (typeof item.createdAt === 'string' && item.createdAt) {
    const ms = Date.parse(item.createdAt);
    if (Number.isFinite(ms)) return ms;
  }
  if (
    item.createdAt &&
    typeof item.createdAt === 'object' &&
    'toMillis' in item.createdAt &&
    typeof (item.createdAt as { toMillis: () => number }).toMillis === 'function'
  ) {
    const ms = (item.createdAt as { toMillis: () => number }).toMillis();
    if (Number.isFinite(ms)) return ms;
  }
  if (item.referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(item.referenceDate)) {
    const ms = Date.parse(`${item.referenceDate}T12:00:00Z`);
    if (Number.isFinite(ms)) return ms;
  }
  return 0;
}

function extractIsoDateInSantoDomingo(ms: number): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: ALERT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date(ms));
}

function formatTime12h(ms: number): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: ALERT_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(ms));
}

function formatDmyFromIso(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function formatNotificationTimestamp(
  item: NotificationRecord,
  todayIso?: string,
): string {
  const refToday = todayIso || getSantoDomingoNow().isoDate;
  const createdStr = typeof item.createdAt === 'string' ? item.createdAt : '';
  const createdMs = resolveNotificationDateMs(item);

  if (createdStr && createdMs > 0) {
    const itemIso = extractIsoDateInSantoDomingo(createdMs);
    const diff = daysBetweenIso(itemIso, refToday);
    if (diff === 0) return `Hoy, ${formatTime12h(createdMs)}`;
    if (diff === 1) return `Ayer, ${formatTime12h(createdMs)}`;
    return formatDmyFromIso(itemIso);
  }

  if (item.referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(item.referenceDate)) {
    const diff = daysBetweenIso(item.referenceDate, refToday);
    if (diff === 0) return 'Hoy';
    if (diff === 1) return 'Ayer';
    return formatDmyFromIso(item.referenceDate);
  }

  return 'Reciente';
}

export function computeNotificationsSummary(
  notifications: NotificationRecord[],
  todayIso?: string,
): NotificationsDashboardSummary {
  const totalCount = notifications.length;
  const readCount = notifications.filter((n) => n.read).length;
  const unreadCount = totalCount - readCount;
  const readPercent = totalCount > 0 ? Math.round((readCount / totalCount) * 100) : 0;
  const unreadPercent = totalCount > 0 ? Math.max(0, 100 - readPercent) : 0;
  const criticalUnreadCount = notifications.filter(
    (n) => !n.read && n.severity === 'critical',
  ).length;

  let latestLabel = 'Sin alertas';
  if (notifications.length > 0) {
    const sorted = [...notifications].sort(
      (a, b) => resolveNotificationDateMs(b) - resolveNotificationDateMs(a),
    );
    latestLabel = formatNotificationTimestamp(sorted[0], todayIso);
  }

  return {
    totalCount,
    readCount,
    unreadCount,
    readPercent,
    unreadPercent,
    criticalUnreadCount,
    latestLabel,
  };
}

export function filterAndSortNotifications(
  notifications: NotificationRecord[],
  filter: NotificationsFilterOption,
  searchQuery = '',
): NotificationRecord[] {
  const q = searchQuery.trim().toLowerCase();
  const severityRank: Record<NotificationRecord['severity'], number> = {
    critical: 3,
    warning: 2,
    info: 1,
  };

  return notifications
    .filter((item) => {
      if (filter === 'unread' && item.read) return false;
      if (filter === 'read' && !item.read) return false;
      if (filter === 'critical' && item.severity !== 'critical') return false;
      if (filter === 'warning' && item.severity !== 'warning') return false;
      if (filter === 'info' && item.severity !== 'info') return false;
      if (q) {
        const hay = `${item.title} ${item.message} ${ALERT_TYPE_LABELS[item.type]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.read !== b.read) return a.read ? 1 : -1;
      const msDiff = resolveNotificationDateMs(b) - resolveNotificationDateMs(a);
      if (msDiff !== 0) return msDiff;
      return severityRank[b.severity] - severityRank[a.severity];
    });
}

export function getNotificationBadgeMeta(item: NotificationRecord): NotificationBadgeMeta {
  if (item.read) {
    return { label: 'Leída', variant: 'read', iconKind: 'check' };
  }
  if (item.severity === 'critical') {
    return { label: 'Crítica', variant: 'critical', iconKind: 'alert' };
  }
  if (item.type === 'due_soon' || item.type === 'cutoff_soon' || item.type === 'loan_due_soon') {
    return { label: 'Recordatorio', variant: 'reminder', iconKind: 'calendar' };
  }
  if (item.severity === 'warning') {
    return { label: 'Atención', variant: 'warning', iconKind: 'info' };
  }
  return { label: 'Info', variant: 'info', iconKind: 'chart' };
}
