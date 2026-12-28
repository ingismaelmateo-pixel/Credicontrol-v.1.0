"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runAlertEvaluationNow = exports.evaluateScheduledAlerts = void 0;
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const messaging_1 = require("firebase-admin/messaging");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
(0, app_1.initializeApp)();
const ALERT_TIMEZONE = 'America/Santo_Domingo';
const DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || 'ai-studio-78462b1e-7fd7-47c6-9b34-654d715eb697';
const db = (0, firestore_1.getFirestore)(DATABASE_ID);
const messaging = (0, messaging_1.getMessaging)();
const INVALID_TOKEN_CODES = new Set([
    'messaging/registration-token-not-registered',
    'messaging/invalid-registration-token',
]);
function getSantoDomingoNow(reference = new Date()) {
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: ALERT_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });
    const parts = formatter.formatToParts(reference);
    const pick = (type) => parts.find((p) => p.type === type)?.value ?? '00';
    let hour = Number(pick('hour'));
    if (hour === 24)
        hour = 0;
    const year = pick('year');
    const month = pick('month');
    const day = pick('day');
    return {
        isoDate: `${year}-${month}-${day}`,
        period: `${year}-${month}`,
        hour,
        minute: Number(pick('minute')),
    };
}
function isWithinAllowedHours(hour, minute, startHHMM, endHHMM) {
    const re = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!re.test(startHHMM) || !re.test(endHHMM))
        return true;
    const [sh, sm] = startHHMM.split(':').map(Number);
    const [eh, em] = endHHMM.split(':').map(Number);
    const nowMin = hour * 60 + minute;
    const startMin = sh * 60 + sm;
    const endMin = eh * 60 + em;
    if (startMin === endMin)
        return true;
    return startMin < endMin
        ? nowMin >= startMin && nowMin < endMin
        : nowMin >= startMin || nowMin < endMin;
}
function daysBetweenIso(baseIso, targetIso) {
    const [by, bm, bd] = baseIso.split('-').map(Number);
    const [ty, tm, td] = targetIso.split('-').map(Number);
    return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(by, bm - 1, bd)) / 86_400_000);
}
function clampDay(year, monthIndex, day) {
    const maxDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    return Math.min(Math.max(1, day), maxDay);
}
function dateForPeriodDay(period, day) {
    const [y, m] = period.split('-').map(Number);
    const safeDay = clampDay(y, m - 1, day);
    return `${y}-${String(m).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}
function shiftPeriod(period, deltaMonths) {
    const [y, m] = period.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}
function dueDateForPeriod(period, cutoffDay, dueDay) {
    const target = dueDay <= cutoffDay ? shiftPeriod(period, 1) : period;
    return dateForPeriodDay(target, dueDay);
}
function buildDedupeKey(userId, eventType, entityId, cycleKey) {
    const s = (v) => v.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
    return `al_${eventType}_${s(entityId)}_${s(cycleKey)}_${s(userId).slice(0, 12)}`.slice(0, 120);
}
function toMinor(value, amountUnit) {
    const n = Number(value ?? 0);
    if (!Number.isFinite(n))
        return 0;
    return amountUnit === 'minor' ? Math.round(n) : Math.round((n + Number.EPSILON) * 100);
}
function fmtMoney(minor, currency) {
    const prefix = currency === 'USD' ? 'US$' : 'RD$';
    return `${prefix} ${(minor / 100).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}
async function evaluateAndNotifyUser(userId, reference = new Date()) {
    const now = getSantoDomingoNow(reference);
    const userRef = db.collection('users').doc(userId);
    const [prefsSnap, cardsSnap, txSnap, expSnap, paySnap, stmtSnap, budSnap, resSnap, devSnap] = await Promise.all([
        userRef.collection('settings').doc('preferences').get(),
        userRef.collection('cards').where('ownerId', '==', userId).get(),
        userRef.collection('transactions').where('ownerId', '==', userId).get(),
        userRef.collection('expenses').where('ownerId', '==', userId).get(),
        userRef.collection('payments').where('ownerId', '==', userId).get(),
        userRef.collection('statements').where('ownerId', '==', userId).get(),
        userRef.collection('budgets').where('ownerId', '==', userId).get(),
        userRef.collection('reserves').where('ownerId', '==', userId).get(),
        userRef.collection('notificationDevices').where('ownerId', '==', userId).where('active', '==', true).get(),
    ]);
    const rawPrefs = prefsSnap.exists ? prefsSnap.data() : {};
    const alertDaysBeforeDue = Math.min(30, Math.max(1, Number(rawPrefs.alertDaysBeforeDue ?? 7)));
    const alertDaysBeforeCutoff = Math.min(20, Math.max(1, Number(rawPrefs.alertDaysBeforeCutoff ?? 5)));
    const lowAvailThreshold = Math.min(80, Math.max(5, Number(rawPrefs.lowAvailabilityThreshold ?? 25)));
    const inAppEnabled = rawPrefs.inAppNotificationsEnabled !== false;
    const pushEnabled = rawPrefs.pushNotificationsEnabled === true;
    const startHours = String(rawPrefs.allowedHoursStart ?? '08:00');
    const endHours = String(rawPrefs.allowedHoursEnd ?? '21:00');
    const withinHours = isWithinAllowedHours(now.hour, now.minute, startHours, endHours);
    const notifyDue = rawPrefs.notifyDueDate !== false;
    const notifyCutoff = rawPrefs.notifyCutoffDate !== false;
    const notifyUtil50 = rawPrefs.notifyUtilization50 !== false;
    const notifyUtil80 = rawPrefs.notifyUtilization80 !== false;
    const notifyLowAvail = rawPrefs.notifyLowAvailability !== false;
    const notifyBud80 = rawPrefs.notifyBudget80 !== false;
    const notifyBud100 = rawPrefs.notifyBudget100 !== false;
    const notifyResInc = rawPrefs.notifyReserveIncomplete !== false;
    const notifyPendingPay = rawPrefs.notifyPendingPayment !== false;
    if (!inAppEnabled && !pushEnabled) {
        return { createdCount: 0, pushSentCount: 0, invalidTokensRemoved: 0 };
    }
    // Merge posted canonical transactions + legacy expenses
    const txKeys = new Set();
    const postedChargesByCard = new Map();
    const spentByBudgetKey = new Map();
    for (const doc of txSnap.docs) {
        const d = doc.data();
        const key = String(d.idempotencyKey ?? doc.id);
        if (txKeys.has(key))
            continue;
        txKeys.add(key);
        if (d.status !== 'Contabilizado')
            continue;
        const cardId = String(d.cardId ?? '');
        const amt = toMinor(d.amount, d.amountUnit);
        const isCredit = d.direction === 'credit';
        postedChargesByCard.set(cardId, (postedChargesByCard.get(cardId) ?? 0) + (isCredit ? -amt : amt));
        const bKey = `${String(d.billingPeriod ?? '')}|${String(d.category ?? '')}|${String(d.currency ?? '')}`;
        spentByBudgetKey.set(bKey, (spentByBudgetKey.get(bKey) ?? 0) + (isCredit ? -amt : amt));
    }
    for (const doc of expSnap.docs) {
        if (txKeys.has(doc.id))
            continue;
        txKeys.add(doc.id);
        const d = doc.data();
        const cardId = String(d.cardId ?? '');
        const amt = toMinor(d.amount, 'major');
        const isCredit = d.type === 'Crédito/Devolución';
        postedChargesByCard.set(cardId, (postedChargesByCard.get(cardId) ?? 0) + (isCredit ? -amt : amt));
        const bKey = `${String(d.billingPeriod ?? '')}|${String(d.category ?? '')}|${String(d.currency ?? '')}`;
        spentByBudgetKey.set(bKey, (spentByBudgetKey.get(bKey) ?? 0) + (isCredit ? -amt : amt));
    }
    const paidByCard = new Map();
    const pendingPayments = [];
    for (const doc of paySnap.docs) {
        const d = doc.data();
        const amt = toMinor(d.amount, d.amountUnit);
        const status = String(d.status ?? 'Contabilizado');
        const cardId = String(d.cardId ?? '');
        const currency = d.currency === 'USD' ? 'USD' : 'DOP';
        if (status === 'Contabilizado') {
            paidByCard.set(cardId, (paidByCard.get(cardId) ?? 0) + amt);
        }
        else if (status === 'Pendiente') {
            pendingPayments.push({
                id: doc.id,
                cardId,
                amountMinor: amt,
                currency,
                date: String(d.date ?? now.isoDate),
                period: String(d.billingPeriod ?? now.period),
            });
        }
    }
    const statements = stmtSnap.docs.map((doc) => doc.data());
    const cardNames = new Map();
    const candidates = [];
    for (const doc of cardsSnap.docs) {
        const c = doc.data();
        if (c.status === 'Cancelada')
            continue;
        const cardName = String(c.name ?? 'Tarjeta');
        cardNames.set(doc.id, cardName);
        const currency = c.currency === 'USD' ? 'USD' : 'DOP';
        const limitMinor = toMinor(c.creditLimit, c.amountUnit);
        const openingMinor = toMinor(c.openingBalance, c.amountUnit);
        if (limitMinor <= 0)
            continue;
        const balanceMinor = Math.max(0, openingMinor + (postedChargesByCard.get(doc.id) ?? 0) - (paidByCard.get(doc.id) ?? 0));
        const utilPct = (balanceMinor / limitMinor) * 100;
        const availMinor = limitMinor - balanceMinor;
        const availPct = (availMinor / limitMinor) * 100;
        const cutoffDay = Number(c.cutoffDay ?? 15);
        const dueDay = Number(c.paymentDueDay ?? c.dueDay ?? 5);
        const periods = [shiftPeriod(now.period, -1), now.period, shiftPeriod(now.period, 1), shiftPeriod(now.period, 2)];
        let bestDue = dueDateForPeriod(now.period, cutoffDay, dueDay);
        let bestDueDiff = daysBetweenIso(now.isoDate, bestDue);
        let bestCutoff = dateForPeriodDay(now.period, cutoffDay);
        let bestCutoffDiff = daysBetweenIso(now.isoDate, bestCutoff);
        for (const p of periods) {
            const stmt = statements.find((s) => s.cardId === doc.id && s.period === p);
            const dd = typeof stmt?.dueDate === 'string' ? stmt.dueDate : dueDateForPeriod(p, cutoffDay, dueDay);
            const dDiff = daysBetweenIso(now.isoDate, dd);
            if (dDiff >= 0 && (bestDueDiff < 0 || dDiff < bestDueDiff)) {
                bestDue = dd;
                bestDueDiff = dDiff;
            }
            const cd = typeof stmt?.cutoffDate === 'string' ? stmt.cutoffDate : dateForPeriodDay(p, cutoffDay);
            const cDiff = daysBetweenIso(now.isoDate, cd);
            if (cDiff >= 0 && (bestCutoffDiff < 0 || cDiff < bestCutoffDiff)) {
                bestCutoff = cd;
                bestCutoffDiff = cDiff;
            }
        }
        if (notifyDue && balanceMinor > 0) {
            if (bestDueDiff === 0) {
                candidates.push({
                    id: buildDedupeKey(userId, 'due_today', doc.id, bestDue),
                    type: 'due_today',
                    severity: 'critical',
                    title: `Vencimiento hoy — ${cardName}`,
                    message: `Hoy vence el pago de ${cardName}. Balance: ${fmtMoney(balanceMinor, currency)}.`,
                    entityType: 'card',
                    entityId: doc.id,
                    period: now.period,
                    referenceDate: bestDue,
                    currency,
                    actionRoute: '/calendario',
                });
            }
            else if (bestDueDiff > 0 && bestDueDiff <= alertDaysBeforeDue) {
                candidates.push({
                    id: buildDedupeKey(userId, 'due_soon', doc.id, bestDue),
                    type: 'due_soon',
                    severity: bestDueDiff <= 2 ? 'critical' : 'warning',
                    title: `Pago próximo — ${cardName}`,
                    message: `${cardName} vence en ${bestDueDiff} día(s) (${bestDue}). Balance: ${fmtMoney(balanceMinor, currency)}.`,
                    entityType: 'card',
                    entityId: doc.id,
                    period: now.period,
                    referenceDate: bestDue,
                    currency,
                    actionRoute: '/calendario',
                });
            }
        }
        if (notifyCutoff && bestCutoffDiff >= 0 && bestCutoffDiff <= alertDaysBeforeCutoff) {
            candidates.push({
                id: buildDedupeKey(userId, 'cutoff_soon', doc.id, bestCutoff),
                type: 'cutoff_soon',
                severity: 'info',
                title: bestCutoffDiff === 0 ? `Corte hoy — ${cardName}` : `Corte próximo — ${cardName}`,
                message: `${cardName} corta el ${bestCutoff}.`,
                entityType: 'card',
                entityId: doc.id,
                period: now.period,
                referenceDate: bestCutoff,
                currency,
                actionRoute: '/estados-de-cuenta',
            });
        }
        if (notifyUtil80 && utilPct > 80) {
            candidates.push({
                id: buildDedupeKey(userId, 'utilization_80', doc.id, now.period),
                type: 'utilization_80',
                severity: 'critical',
                title: `Utilización crítica (${utilPct.toFixed(1)}%) — ${cardName}`,
                message: `Superaste el 80% de tu límite en ${cardName}.`,
                entityType: 'card',
                entityId: doc.id,
                period: now.period,
                referenceDate: now.isoDate,
                currency,
                actionRoute: '/tarjetas',
            });
        }
        else if (notifyUtil50 && utilPct > 50) {
            candidates.push({
                id: buildDedupeKey(userId, 'utilization_50', doc.id, now.period),
                type: 'utilization_50',
                severity: 'warning',
                title: `Utilización elevada (${utilPct.toFixed(1)}%) — ${cardName}`,
                message: `Superaste el 50% de tu límite en ${cardName}.`,
                entityType: 'card',
                entityId: doc.id,
                period: now.period,
                referenceDate: now.isoDate,
                currency,
                actionRoute: '/tarjetas',
            });
        }
        if (notifyLowAvail && availPct <= lowAvailThreshold) {
            candidates.push({
                id: buildDedupeKey(userId, 'low_availability', doc.id, now.period),
                type: 'low_availability',
                severity: availPct <= 10 ? 'critical' : 'warning',
                title: `Crédito disponible bajo — ${cardName}`,
                message: `Solo queda ${availPct.toFixed(1)}% disponible (${fmtMoney(availMinor, currency)}) en ${cardName}.`,
                entityType: 'card',
                entityId: doc.id,
                period: now.period,
                referenceDate: now.isoDate,
                currency,
                actionRoute: '/tarjetas',
            });
        }
    }
    for (const doc of budSnap.docs) {
        const b = doc.data();
        if (String(b.month ?? '') !== now.period)
            continue;
        const currency = b.currency === 'USD' ? 'USD' : 'DOP';
        const limitMinor = toMinor(b.limitAmount, 'major');
        if (limitMinor <= 0)
            continue;
        const category = String(b.category ?? '');
        const spentMinor = spentByBudgetKey.get(`${now.period}|${category}|${currency}`) ?? 0;
        const pct = (spentMinor / limitMinor) * 100;
        if (notifyBud100 && pct >= 100) {
            candidates.push({
                id: buildDedupeKey(userId, 'budget_100', doc.id, now.period),
                type: 'budget_100',
                severity: 'critical',
                title: `Presupuesto al ${Math.round(pct)}% — ${category} (${currency})`,
                message: `Excediste o alcanzaste el presupuesto de ${fmtMoney(limitMinor, currency)}.`,
                entityType: 'budget',
                entityId: doc.id,
                period: now.period,
                referenceDate: now.isoDate,
                currency,
                actionRoute: '/presupuestos',
            });
        }
        else if (notifyBud80 && pct >= 80 && pct < 100) {
            candidates.push({
                id: buildDedupeKey(userId, 'budget_80', doc.id, now.period),
                type: 'budget_80',
                severity: 'warning',
                title: `Presupuesto al ${Math.round(pct)}% — ${category} (${currency})`,
                message: `Te acercas al límite mensual en ${category}.`,
                entityType: 'budget',
                entityId: doc.id,
                period: now.period,
                referenceDate: now.isoDate,
                currency,
                actionRoute: '/presupuestos',
            });
        }
    }
    if (notifyResInc) {
        for (const doc of resSnap.docs) {
            const r = doc.data();
            if (r.status !== 'Activa')
                continue;
            const targetMinor = toMinor(r.targetAmount, r.amountUnit);
            const accMinor = toMinor(r.accumulatedAmount, r.amountUnit);
            if (accMinor >= targetMinor)
                continue;
            const targetDate = String(r.targetDate ?? now.isoDate);
            const daysLeft = daysBetweenIso(now.isoDate, targetDate);
            if (daysLeft <= Math.max(alertDaysBeforeDue, 10)) {
                const currency = r.currency === 'USD' ? 'USD' : 'DOP';
                candidates.push({
                    id: buildDedupeKey(userId, 'reserve_incomplete', doc.id, targetDate),
                    type: 'reserve_incomplete',
                    severity: daysLeft <= 3 ? 'critical' : 'warning',
                    title: `Reserva incompleta — ${String(r.name ?? 'Reserva')}`,
                    message: `Faltan ${fmtMoney(targetMinor - accMinor, currency)} para la meta del ${targetDate}.`,
                    entityType: 'reserve',
                    entityId: doc.id,
                    period: now.period,
                    referenceDate: targetDate,
                    currency,
                    actionRoute: '/reservas',
                });
            }
        }
    }
    if (notifyPendingPay) {
        for (const p of pendingPayments) {
            candidates.push({
                id: buildDedupeKey(userId, 'pending_payment', p.id, p.date),
                type: 'pending_payment',
                severity: 'warning',
                title: `Pago pendiente — ${cardNames.get(p.cardId) ?? 'Tarjeta'}`,
                message: `Pago de ${fmtMoney(p.amountMinor, p.currency)} (${p.date}) esperando confirmación.`,
                entityType: 'payment',
                entityId: p.id,
                period: p.period,
                referenceDate: p.date,
                currency: p.currency,
                actionRoute: '/pagos',
            });
        }
    }
    const deviceDocs = devSnap.docs
        .map((d) => ({ ref: d.ref, token: String(d.data().token ?? '') }))
        .filter((d) => d.token.length > 0);
    let createdCount = 0;
    let pushSentCount = 0;
    let invalidTokensRemoved = 0;
    for (const alert of candidates) {
        const alertRef = userRef.collection('notifications').doc(alert.id);
        const existing = await alertRef.get();
        if (existing.exists)
            continue; // Strict idempotency!
        let pushStatus = 'not_requested';
        let pushDetail = '';
        if (pushEnabled) {
            if (!withinHours) {
                pushStatus = 'skipped_quiet_hours';
                pushDetail = `Fuera del horario permitido (${startHours}–${endHours} AST).`;
            }
            else if (deviceDocs.length === 0) {
                pushStatus = 'skipped_no_tokens';
                pushDetail = 'No hay dispositivos registrados para push.';
            }
            else {
                try {
                    const batchTokens = deviceDocs.slice(0, 500);
                    const response = await messaging.sendEachForMulticast({
                        tokens: batchTokens.map((d) => d.token),
                        notification: { title: alert.title, body: alert.message },
                        data: {
                            dedupeKey: alert.id,
                            actionRoute: alert.actionRoute,
                            type: alert.type,
                        },
                        webpush: {
                            fcmOptions: { link: alert.actionRoute },
                        },
                    });
                    pushSentCount += response.successCount;
                    pushStatus = response.successCount > 0 ? 'sent' : 'failed';
                    pushDetail = `${response.successCount} enviado(s), ${response.failureCount} fallido(s).`;
                    // Remove invalid/unregistered tokens automatically
                    for (let i = 0; i < response.responses.length; i++) {
                        const res = response.responses[i];
                        if (!res.success && res.error?.code && INVALID_TOKEN_CODES.has(res.error.code)) {
                            await batchTokens[i].ref.delete();
                            invalidTokensRemoved += 1;
                        }
                    }
                }
                catch (err) {
                    pushStatus = 'failed';
                    pushDetail = err instanceof Error ? err.message.slice(0, 180) : 'Error FCM desconocido.';
                }
            }
        }
        await alertRef.set({
            ownerId: userId,
            dedupeKey: alert.id,
            type: alert.type,
            severity: alert.severity,
            title: alert.title,
            message: alert.message,
            entityType: alert.entityType,
            entityId: alert.entityId,
            period: alert.period,
            referenceDate: alert.referenceDate,
            currency: alert.currency,
            actionRoute: alert.actionRoute,
            read: false,
            readAt: null,
            source: 'cloud_function',
            pushStatus,
            pushDetail,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        createdCount += 1;
    }
    return { createdCount, pushSentCount, invalidTokensRemoved };
}
/**
 * Hourly scheduled job in America/Santo_Domingo checking due dates, cutoffs,
 * utilization thresholds, budgets, reserves, and pending payments.
 */
exports.evaluateScheduledAlerts = (0, scheduler_1.onSchedule)({
    schedule: '0 * * * *',
    timeZone: ALERT_TIMEZONE,
    region: 'us-east1',
    memory: '256MiB',
}, async () => {
    const usersSnap = await db.collection('users').listDocuments();
    for (const userDocRef of usersSnap) {
        try {
            await evaluateAndNotifyUser(userDocRef.id);
        }
        catch (err) {
            const message = err instanceof Error ? err.message : 'Error inesperado';
            console.error(`Error evaluando alertas para ${userDocRef.id}: ${message}`);
        }
    }
});
/**
 * Authenticated callable endpoint so the user can manually trigger a verified
 * server-side evaluation and push dispatch for their own account only.
 */
exports.runAlertEvaluationNow = (0, https_1.onCall)({ region: 'us-east1' }, async (request) => {
    if (!request.auth?.uid) {
        throw new https_1.HttpsError('unauthenticated', 'Debes iniciar sesión para evaluar tus alertas.');
    }
    if (request.auth.token?.email_verified !== true) {
        throw new https_1.HttpsError('failed-precondition', 'Verifica tu correo electrónico antes de ejecutar alertas en la nube.');
    }
    return evaluateAndNotifyUser(request.auth.uid);
});
//# sourceMappingURL=index.js.map