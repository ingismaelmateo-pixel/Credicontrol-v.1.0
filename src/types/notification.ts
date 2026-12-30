import type { Currency } from './card';

export type AlertType =
  | 'due_soon'
  | 'due_today'
  | 'cutoff_soon'
  | 'utilization_50'
  | 'utilization_80'
  | 'low_availability'
  | 'budget_80'
  | 'budget_100'
  | 'reserve_incomplete'
  | 'pending_payment'
  | 'loan_due_soon'
  | 'loan_due_today'
  | 'loan_overdue';

export type AlertSeverity = 'info' | 'warning' | 'critical';

export type AlertSource = 'cloud_function' | 'client_preview';

export type PushDeliveryStatus =
  | 'not_requested'
  | 'skipped_disabled'
  | 'skipped_quiet_hours'
  | 'skipped_no_tokens'
  | 'skipped_no_permission'
  | 'sent'
  | 'failed';

export type DevicePlatform = 'web' | 'android' | 'ios';

export interface NotificationRecord {
  id: string; // Deterministic dedupe key per user + entity + event + period/date
  ownerId: string;
  dedupeKey: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  entityType: 'card' | 'budget' | 'reserve' | 'payment' | 'loan';
  entityId: string;
  period: string; // YYYY-MM
  referenceDate: string; // YYYY-MM-DD (America/Santo_Domingo)
  currency?: Currency;
  actionRoute: string;
  read: boolean;
  readAt?: string | null;
  source: AlertSource;
  pushStatus: PushDeliveryStatus;
  pushDetail?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationDeviceRecord {
  id: string;
  ownerId: string;
  token: string;
  platform: DevicePlatform;
  deviceLabel: string;
  userAgent: string;
  isStandalonePwa: boolean;
  active: boolean;
  lastSeenAt: string; // ISO
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResolvedAlertPreferences {
  alertDaysBeforeDue: number;
  alertDaysBeforeCutoff: number;
  lowAvailabilityThreshold: number;
  inAppNotificationsEnabled: boolean;
  pushNotificationsEnabled: boolean;
  allowedHoursStart: string;
  allowedHoursEnd: string;
  notifyDueDate: boolean;
  notifyCutoffDate: boolean;
  notifyUtilization50: boolean;
  notifyUtilization80: boolean;
  notifyLowAvailability: boolean;
  notifyBudget80: boolean;
  notifyBudget100: boolean;
  notifyReserveIncomplete: boolean;
  notifyPendingPayment: boolean;
}

export interface PushEnvironmentInfo {
  notificationApiAvailable: boolean;
  serviceWorkerSupported: boolean;
  pushManagerSupported: boolean;
  permission: NotificationPermission | 'unsupported';
  isIOS: boolean;
  isAndroid: boolean;
  isStandalonePwa: boolean;
  hasVapidKey: boolean;
  iosRequiresInstall: boolean;
  canRequestPush: boolean;
  statusMessage: string;
}

export const ALERT_TIMEZONE = 'America/Santo_Domingo';

export const ALERT_TYPE_LABELS: Record<AlertType, string> = {
  due_soon: 'Vencimiento próximo',
  due_today: 'Vencimiento hoy',
  cutoff_soon: 'Corte próximo',
  utilization_50: 'Utilización > 50%',
  utilization_80: 'Utilización > 80%',
  low_availability: 'Disponibilidad baja',
  budget_80: 'Presupuesto al 80%',
  budget_100: 'Presupuesto al 100%',
  reserve_incomplete: 'Reserva incompleta',
  pending_payment: 'Pago pendiente',
  loan_due_soon: 'Cuota de préstamo próxima',
  loan_due_today: 'Cuota de préstamo hoy',
  loan_overdue: 'Préstamo vencido',
};

export const ALERT_SEVERITY_LABELS: Record<AlertSeverity, string> = {
  info: 'Informativa',
  warning: 'Atención',
  critical: 'Crítica',
};

export const PUSH_STATUS_LABELS: Record<PushDeliveryStatus, string> = {
  not_requested: 'Solo interna',
  skipped_disabled: 'Push desactivado',
  skipped_quiet_hours: 'En pausa (horario)',
  skipped_no_tokens: 'Sin dispositivos',
  skipped_no_permission: 'Sin permiso push',
  sent: 'Push confirmado',
  failed: 'Error en envío push',
};

export const DEFAULT_ALERT_PREFERENCES: ResolvedAlertPreferences = {
  alertDaysBeforeDue: 7,
  alertDaysBeforeCutoff: 5,
  lowAvailabilityThreshold: 25,
  inAppNotificationsEnabled: true,
  pushNotificationsEnabled: false,
  allowedHoursStart: '08:00',
  allowedHoursEnd: '21:00',
  notifyDueDate: true,
  notifyCutoffDate: true,
  notifyUtilization50: true,
  notifyUtilization80: true,
  notifyLowAvailability: true,
  notifyBudget80: true,
  notifyBudget100: true,
  notifyReserveIncomplete: true,
  notifyPendingPayment: true,
};

export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
