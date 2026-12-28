import {
  assertSupabaseConfigured,
  handleSupabaseError,
  isSupabaseConfigured,
  OperationType,
  supabase,
  type Unsubscribe,
} from '../lib/supabase';
import type {
  DevicePlatform,
  NotificationDeviceRecord,
  NotificationRecord,
  PushDeliveryStatus,
  PushEnvironmentInfo,
} from '../types/notification';

const DEVICE_STORAGE_KEY = 'credicontrol_push_device_id';

export function getVapidKey(): string {
  const key = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY;
  return typeof key === 'string' ? key.trim() : '';
}

function getNavigatorInfo(): {
  isIOS: boolean;
  isAndroid: boolean;
  isStandalonePwa: boolean;
  userAgent: string;
} {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { isIOS: false, isAndroid: false, isStandalonePwa: false, userAgent: '' };
  }
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const navWithStandalone = navigator as Navigator & { standalone?: boolean };
  const isStandalonePwa =
    Boolean(navWithStandalone.standalone) ||
    window.matchMedia?.('(display-mode: standalone)').matches === true;

  return { isIOS, isAndroid, isStandalonePwa, userAgent: ua.slice(0, 290) };
}

export function detectDevicePlatform(): DevicePlatform {
  const { isIOS, isAndroid } = getNavigatorInfo();
  if (isIOS) return 'ios';
  if (isAndroid) return 'android';
  return 'web';
}

export function getDefaultDeviceLabel(): string {
  const { isIOS, isAndroid, isStandalonePwa, userAgent } = getNavigatorInfo();
  if (isIOS) return isStandalonePwa ? 'iPhone / iPad (PWA)' : 'iPhone / iPad (Safari)';
  if (isAndroid) return isStandalonePwa ? 'Android (App instalada)' : 'Android (Navegador)';
  if (/Edg\//i.test(userAgent)) return 'Computadora (Edge)';
  if (/Chrome\//i.test(userAgent)) return 'Computadora (Chrome)';
  if (/Firefox\//i.test(userAgent)) return 'Computadora (Firefox)';
  if (/Safari\//i.test(userAgent)) return 'Computadora (Safari)';
  return 'Navegador web';
}

function getOrCreateLocalDeviceId(): string {
  if (typeof window === 'undefined') return 'dev_web_server';
  try {
    const existing = window.localStorage.getItem(DEVICE_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) return existing;
    const rand = Math.random().toString(36).slice(2, 10);
    const created = `dev_${detectDevicePlatform()}_${Date.now().toString(36)}_${rand}`;
    window.localStorage.setItem(DEVICE_STORAGE_KEY, created);
    return created;
  } catch {
    return `dev_${detectDevicePlatform()}_${Date.now().toString(36)}`;
  }
}

export function getCurrentLocalDeviceId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(DEVICE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function detectPushEnvironment(): PushEnvironmentInfo {
  const notificationApiAvailable = typeof window !== 'undefined' && 'Notification' in window;
  const serviceWorkerSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const pushManagerSupported = typeof window !== 'undefined' && 'PushManager' in window;
  const permission: NotificationPermission | 'unsupported' = notificationApiAvailable
    ? Notification.permission
    : 'unsupported';
  const { isIOS, isAndroid, isStandalonePwa } = getNavigatorInfo();
  const hasVapidKey = getVapidKey().length >= 20;
  const iosRequiresInstall = isIOS && !isStandalonePwa;

  let statusMessage = '';
  let canRequestPush = false;

  if (iosRequiresInstall) {
    statusMessage =
      'En iPhone/iPad (iOS 16.4+), instala Mi Control Financiero desde Compartir → Añadir a pantalla de inicio para recibir avisos del navegador.';
  } else if (!notificationApiAvailable || !serviceWorkerSupported || !pushManagerSupported) {
    statusMessage =
      'Las alertas en tiempo real se sincronizan desde Supabase en este centro de notificaciones.';
  } else if (permission === 'denied') {
    statusMessage =
      'El permiso de notificaciones está bloqueado en este navegador. Habilítalo desde la configuración del sitio para registrar este dispositivo.';
  } else {
    canRequestPush = isSupabaseConfigured;
    statusMessage = hasVapidKey
      ? 'Este navegador soporta avisos locales y las alertas se sincronizan en vivo mediante Supabase Realtime.'
      : 'Alertas en tiempo real activas mediante Supabase Realtime. Para envíos push externos con la app cerrada, vincula un proveedor Web Push desde una Supabase Edge Function.';
  }

  return {
    notificationApiAvailable,
    serviceWorkerSupported,
    pushManagerSupported,
    permission,
    isIOS,
    isAndroid,
    isStandalonePwa,
    hasVapidKey,
    iosRequiresInstall,
    canRequestPush,
    statusMessage,
  };
}

export interface RegisterPushResult {
  ok: boolean;
  device?: NotificationDeviceRecord;
  error?: string;
}

/**
 * Registers the current device in Supabase `notification_devices` for live session tracking
 * and browser notification permission state without depending on Firebase Cloud Messaging.
 */
export async function registerCurrentDeviceForPush(
  userId: string,
  customLabel?: string,
): Promise<RegisterPushResult> {
  if (!isSupabaseConfigured) {
    return {
      ok: false,
      error: 'Configura Supabase antes de vincular este dispositivo.',
    };
  }
  const env = detectPushEnvironment();
  if (env.iosRequiresInstall) {
    return { ok: false, error: env.statusMessage };
  }
  if (!env.notificationApiAvailable) {
    return { ok: false, error: env.statusMessage };
  }

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();

  if (permission !== 'granted') {
    return {
      ok: false,
      error:
        permission === 'denied'
          ? 'Permiso de notificaciones denegado por el usuario.'
          : 'No se concedió permiso para recibir notificaciones.',
    };
  }

  const deviceId = getOrCreateLocalDeviceId();
  const { userAgent, isStandalonePwa } = getNavigatorInfo();
  const platform = detectDevicePlatform();
  const deviceLabel = (customLabel?.trim() || getDefaultDeviceLabel()).slice(0, 80);
  const lastSeenAt = new Date().toISOString();
  const token = `supabase_rt_${deviceId}`;

  try {
    const { error } = await supabase.from('notification_devices').upsert(
      {
        id: deviceId,
        owner_id: userId,
        token,
        platform,
        device_label: deviceLabel,
        user_agent: userAgent,
        is_standalone_pwa: isStandalonePwa,
        active: true,
        last_seen_at: lastSeenAt,
      },
      { onConflict: 'id' },
    );
    if (error) throw error;

    return {
      ok: true,
      device: {
        id: deviceId,
        ownerId: userId,
        token,
        platform,
        deviceLabel,
        userAgent,
        isStandalonePwa,
        active: true,
        lastSeenAt,
      },
    };
  } catch (err) {
    handleSupabaseError(err, OperationType.WRITE, `notification_devices/${deviceId}`);
  }
}

export async function removeNotificationDevice(userId: string, deviceId: string): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('notification_devices')
    .delete()
    .eq('id', deviceId)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.DELETE, `notification_devices/${deviceId}`);
}

export interface ForegroundPushPayload {
  title: string;
  body: string;
  actionRoute?: string;
}

export function subscribeToForegroundPushMessages(
  _onPayload: (payload: ForegroundPushPayload) => void,
): Unsubscribe {
  // Foreground alerts arrive directly through Supabase Realtime on `notifications`.
  return () => {};
}

export function mapNotificationRowToModel(
  id: string,
  raw: Record<string, unknown>,
): NotificationRecord {
  const toIsoOrUndefined = (v: unknown): string | undefined => {
    if (!v) return undefined;
    if (typeof v === 'string') return v;
    return undefined;
  };

  return {
    id,
    ownerId: String(raw.owner_id ?? raw.ownerId ?? ''),
    dedupeKey: String(raw.dedupe_key ?? raw.dedupeKey ?? id),
    type: raw.type as NotificationRecord['type'],
    severity: raw.severity as NotificationRecord['severity'],
    title: String(raw.title ?? ''),
    message: String(raw.message ?? ''),
    entityType: (raw.entity_type ?? raw.entityType) as NotificationRecord['entityType'],
    entityId: String(raw.entity_id ?? raw.entityId ?? ''),
    period: String(raw.period ?? ''),
    referenceDate: String(raw.reference_date ?? raw.referenceDate ?? ''),
    currency: raw.currency === 'USD' || raw.currency === 'DOP' ? raw.currency : undefined,
    actionRoute: String(raw.action_route ?? raw.actionRoute ?? '/notificaciones'),
    read: Boolean(raw.read),
    readAt:
      typeof raw.read_at === 'string'
        ? raw.read_at
        : typeof raw.readAt === 'string'
          ? raw.readAt
          : null,
    source: raw.source === 'cloud_function' ? 'cloud_function' : 'client_preview',
    pushStatus: ((raw.push_status ?? raw.pushStatus) as PushDeliveryStatus) || 'not_requested',
    pushDetail:
      typeof raw.push_detail === 'string'
        ? raw.push_detail
        : typeof raw.pushDetail === 'string'
          ? raw.pushDetail
          : undefined,
    createdAt: toIsoOrUndefined(raw.created_at ?? raw.createdAt),
    updatedAt: toIsoOrUndefined(raw.updated_at ?? raw.updatedAt),
  };
}

export const mapFirestoreNotificationToModel = mapNotificationRowToModel;

export function mapDeviceRowToModel(
  id: string,
  raw: Record<string, unknown>,
): NotificationDeviceRecord {
  return {
    id,
    ownerId: String(raw.owner_id ?? raw.ownerId ?? ''),
    token: String(raw.token ?? ''),
    platform:
      raw.platform === 'ios' || raw.platform === 'android' ? raw.platform : 'web',
    deviceLabel: String(raw.device_label ?? raw.deviceLabel ?? 'Dispositivo'),
    userAgent: String(raw.user_agent ?? raw.userAgent ?? ''),
    isStandalonePwa: Boolean(raw.is_standalone_pwa ?? raw.isStandalonePwa),
    active: raw.active !== false,
    lastSeenAt: String(raw.last_seen_at ?? raw.lastSeenAt ?? ''),
    createdAt: raw.created_at ?? raw.createdAt,
    updatedAt: raw.updated_at ?? raw.updatedAt,
  };
}

export const mapFirestoreDeviceToModel = mapDeviceRowToModel;

export function subscribeToNotifications(
  userId: string,
  onData: (items: NotificationRecord[]) => void,
): Unsubscribe {
  if (!isSupabaseConfigured) {
    onData([]);
    return () => {};
  }

  let active = true;
  const fetchAll = async () => {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (!active) return;
    if (error) {
      handleSupabaseError(error, OperationType.LIST, 'notifications');
    }
    const mapped = (data ?? []).map((r) =>
      mapNotificationRowToModel(String(r.id), r as Record<string, unknown>),
    );
    mapped.sort((a, b) => {
      const ta = typeof a.createdAt === 'string' ? a.createdAt : a.referenceDate;
      const tb = typeof b.createdAt === 'string' ? b.createdAt : b.referenceDate;
      return tb.localeCompare(ta);
    });
    onData(mapped);
  };

  void fetchAll().catch((err) => console.warn('Error cargando notificaciones:', err));

  const channel = supabase
    .channel(`notifications:${userId}:${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'notifications', filter: `owner_id=eq.${userId}` },
      () => {
        void fetchAll().catch(() => {});
      },
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export function subscribeToNotificationDevices(
  userId: string,
  onData: (items: NotificationDeviceRecord[]) => void,
): Unsubscribe {
  if (!isSupabaseConfigured) {
    onData([]);
    return () => {};
  }

  let active = true;
  const fetchAll = async () => {
    const { data, error } = await supabase
      .from('notification_devices')
      .select('*')
      .eq('owner_id', userId)
      .order('last_seen_at', { ascending: false })
      .limit(25);
    if (!active) return;
    if (error) {
      handleSupabaseError(error, OperationType.LIST, 'notification_devices');
    }
    onData(
      (data ?? []).map((r) => mapDeviceRowToModel(String(r.id), r as Record<string, unknown>)),
    );
  };

  void fetchAll().catch(() => onData([]));

  const channel = supabase
    .channel(`notification_devices:${userId}:${Date.now()}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'notification_devices',
        filter: `owner_id=eq.${userId}`,
      },
      () => {
        void fetchAll().catch(() => {});
      },
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export async function syncClientPreviewAlerts(
  userId: string,
  candidates: NotificationRecord[],
  existingIds: Set<string>,
  pushStatus: Exclude<PushDeliveryStatus, 'sent' | 'failed'>,
  pushDetail?: string,
): Promise<number> {
  if (!isSupabaseConfigured) return 0;
  const toCreate = candidates.filter((a) => !existingIds.has(a.id)).slice(0, 50);
  if (toCreate.length === 0) return 0;

  try {
    const rows = toCreate.map((alert) => ({
      id: alert.id,
      owner_id: userId,
      dedupe_key: alert.dedupeKey,
      type: alert.type,
      severity: alert.severity,
      title: alert.title.slice(0, 140),
      message: alert.message.slice(0, 500),
      entity_type: alert.entityType,
      entity_id: alert.entityId,
      period: alert.period,
      reference_date: alert.referenceDate,
      currency: alert.currency ?? null,
      action_route: alert.actionRoute,
      read: false,
      read_at: null,
      source: 'client_preview',
      push_status: pushStatus,
      push_detail: pushDetail ? pushDetail.slice(0, 240) : null,
    }));

    const { error } = await supabase
      .from('notifications')
      .upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
    if (error) throw error;
    return rows.length;
  } catch (err) {
    handleSupabaseError(err, OperationType.WRITE, 'notifications');
  }
}

export async function markNotificationReadDoc(
  userId: string,
  notificationId: string,
  read: boolean,
): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('notifications')
    .update({
      read,
      read_at: read ? new Date().toISOString() : null,
    })
    .eq('id', notificationId)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.UPDATE, `notifications/${notificationId}`);
}

export async function markAllNotificationsReadDocs(
  userId: string,
  notificationIds: string[],
): Promise<void> {
  if (notificationIds.length === 0) return;
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('notifications')
    .update({
      read: true,
      read_at: new Date().toISOString(),
    })
    .eq('owner_id', userId)
    .in('id', notificationIds.slice(0, 200));
  if (error) handleSupabaseError(error, OperationType.UPDATE, 'notifications');
}

export async function deleteNotificationDoc(
  userId: string,
  notificationId: string,
): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('id', notificationId)
    .eq('owner_id', userId);
  if (error) handleSupabaseError(error, OperationType.DELETE, `notifications/${notificationId}`);
}
