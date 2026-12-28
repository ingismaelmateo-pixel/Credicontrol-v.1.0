import assert from 'node:assert/strict';
import test from 'node:test';
import type { NotificationRecord } from '../types/notification';
import {
  computeNotificationsSummary,
  filterAndSortNotifications,
  formatNotificationTimestamp,
  getNotificationBadgeMeta,
} from './notificacionesView';

const SAMPLE_NOTIFICATIONS: NotificationRecord[] = [
  {
    id: 'n1',
    ownerId: 'u1',
    dedupeKey: 'n1',
    type: 'due_today',
    severity: 'critical',
    title: 'Pago Vencido',
    message: 'Tu tarjeta Visa ****4521 vence hoy.',
    entityType: 'card',
    entityId: 'c1',
    period: '2026-12',
    referenceDate: '2026-12-27',
    actionRoute: '/pagos',
    read: false,
    source: 'client_preview',
    pushStatus: 'not_requested',
    createdAt: '2026-12-27T14:24:00Z', // 10:24 AM AST
  },
  {
    id: 'n2',
    ownerId: 'u1',
    dedupeKey: 'n2',
    type: 'pending_payment',
    severity: 'warning',
    title: 'Pago Confirmado',
    message: 'Pago pendiente por confirmar.',
    entityType: 'payment',
    entityId: 'p1',
    period: '2026-12',
    referenceDate: '2026-12-26',
    actionRoute: '/pagos',
    read: true,
    readAt: '2026-12-26T20:15:00Z',
    source: 'client_preview',
    pushStatus: 'not_requested',
    createdAt: '2026-12-26T20:15:00Z', // Ayer 4:15 PM AST
  },
  {
    id: 'n3',
    ownerId: 'u1',
    dedupeKey: 'n3',
    type: 'due_soon',
    severity: 'warning',
    title: 'Próximo Vencimiento',
    message: 'Tu tarjeta Mastercard ****7832 vence pronto.',
    entityType: 'card',
    entityId: 'c2',
    period: '2026-12',
    referenceDate: '2026-12-24',
    actionRoute: '/calendario',
    read: false,
    source: 'client_preview',
    pushStatus: 'not_requested',
    createdAt: '2026-12-24T13:30:00Z',
  },
  {
    id: 'n4',
    ownerId: 'u1',
    dedupeKey: 'n4',
    type: 'utilization_50',
    severity: 'info',
    title: 'Utilización > 50%',
    message: 'Uso moderado de tu línea de crédito.',
    entityType: 'card',
    entityId: 'c1',
    period: '2026-12',
    referenceDate: '2026-12-22',
    actionRoute: '/tarjetas',
    read: false,
    source: 'client_preview',
    pushStatus: 'not_requested',
    createdAt: '2026-12-22T12:00:00Z',
  },
];

test('computeNotificationsSummary calculates totals, read/unread percentages, and latest timestamp accurately', () => {
  const summary = computeNotificationsSummary(SAMPLE_NOTIFICATIONS, '2026-12-27');
  assert.equal(summary.totalCount, 4);
  assert.equal(summary.readCount, 1);
  assert.equal(summary.unreadCount, 3);
  assert.equal(summary.readPercent, 25);
  assert.equal(summary.unreadPercent, 75);
  assert.equal(summary.criticalUnreadCount, 1);
  assert.equal(summary.latestLabel, 'Hoy, 10:24 AM');

  const empty = computeNotificationsSummary([], '2026-12-27');
  assert.equal(empty.totalCount, 0);
  assert.equal(empty.latestLabel, 'Sin alertas');
});

test('filterAndSortNotifications filters by status/severity/search and orders unread newest first', () => {
  const all = filterAndSortNotifications(SAMPLE_NOTIFICATIONS, 'all');
  assert.equal(all.length, 4);
  assert.equal(all[0].id, 'n1');
  assert.equal(all[3].id, 'n2'); // read item goes after unread items

  const pending = filterAndSortNotifications(SAMPLE_NOTIFICATIONS, 'unread');
  assert.equal(pending.length, 3);

  const critical = filterAndSortNotifications(SAMPLE_NOTIFICATIONS, 'critical');
  assert.deepEqual(
    critical.map((c) => c.id),
    ['n1'],
  );

  const searched = filterAndSortNotifications(SAMPLE_NOTIFICATIONS, 'all', 'mastercard');
  assert.deepEqual(
    searched.map((c) => c.id),
    ['n3'],
  );
});

test('formatNotificationTimestamp and getNotificationBadgeMeta format dates and badges cleanly', () => {
  assert.equal(formatNotificationTimestamp(SAMPLE_NOTIFICATIONS[0], '2026-12-27'), 'Hoy, 10:24 AM');
  assert.equal(formatNotificationTimestamp(SAMPLE_NOTIFICATIONS[1], '2026-12-27'), 'Ayer, 4:15 PM');
  assert.equal(formatNotificationTimestamp(SAMPLE_NOTIFICATIONS[2], '2026-12-27'), '24/12/2026');

  assert.equal(getNotificationBadgeMeta(SAMPLE_NOTIFICATIONS[0]).label, 'Crítica');
  assert.equal(getNotificationBadgeMeta(SAMPLE_NOTIFICATIONS[1]).label, 'Leída');
  assert.equal(getNotificationBadgeMeta(SAMPLE_NOTIFICATIONS[2]).label, 'Recordatorio');
  assert.equal(getNotificationBadgeMeta(SAMPLE_NOTIFICATIONS[3]).label, 'Info');
});
