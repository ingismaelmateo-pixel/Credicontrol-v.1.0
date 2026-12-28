import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  History,
  Pencil,
  PowerOff,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { EnrichedCardItem } from '../hooks/useCards';
import type { CardBalanceAdjustment, CardStatus } from '../types/finance';
import {
  fromMinorUnits,
  validateAdjustmentReasonAndAmount,
} from '../utils/calculations';
import { formatCurrency, formatShortDate } from '../utils/finance';
import { useAuth } from '../context/AuthContext';
import { subscribeToCardAdjustments } from '../services/CardService';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

interface CardDetailsProps {
  item: EnrichedCardItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultShowAdjust?: boolean;
  localAdjustments: CardBalanceAdjustment[];
  onEdit: (item: EnrichedCardItem) => void;
  onRequestStatusChange: (item: EnrichedCardItem, status: CardStatus) => void;
  onRequestDelete: (item: EnrichedCardItem) => void;
  onAdjustBalance: (
    card: EnrichedCardItem['card'],
    newBalanceMinor: number,
    reason: string,
  ) => Promise<unknown>;
}

export function CardDetails({
  item,
  open,
  onOpenChange,
  defaultShowAdjust = false,
  localAdjustments,
  onEdit,
  onRequestStatusChange,
  onRequestDelete,
  onAdjustBalance,
}: CardDetailsProps) {
  const { user, isDemoMode } = useAuth();
  const [showAdjust, setShowAdjust] = useState(defaultShowAdjust);
  const [targetBalance, setTargetBalance] = useState('');
  const [reason, setReason] = useState('');
  const [adjustErrors, setAdjustErrors] = useState<Record<string, string>>({});
  const [submittingAdjust, setSubmittingAdjust] = useState(false);
  const [remoteAdjustments, setRemoteAdjustments] = useState<CardBalanceAdjustment[]>([]);

  useEffect(() => {
    setShowAdjust(defaultShowAdjust);
    setAdjustErrors({});
    setReason('');
    if (item) {
      const openingMinor =
        typeof item.card.openingBalanceMinor === 'number'
          ? item.card.openingBalanceMinor
          : Math.round(item.card.openingBalance * 100);
      setTargetBalance(fromMinorUnits(openingMinor).toFixed(2));
    }
  }, [defaultShowAdjust, item, open]);

  useEffect(() => {
    if (!open || !item || isDemoMode || !user?.uid) {
      setRemoteAdjustments([]);
      return;
    }
    return subscribeToCardAdjustments(user.uid, item.card.id, setRemoteAdjustments);
  }, [isDemoMode, item, open, user?.uid]);

  if (!item) return null;

  const { card, metrics, warnings, movementCount, limitMinor, usedMinor, availableMinor } = item;
  const adjustments = isDemoMode ? localAdjustments : remoteAdjustments;
  const digits = card.lastFourDigits || card.lastFour;
  const dueDay = card.paymentDueDay ?? card.dueDay;

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateAdjustmentReasonAndAmount(targetBalance, reason, limitMinor);
    setAdjustErrors(res.errors);
    if (Object.keys(res.errors).length > 0 || res.targetBalanceMinor === null) return;

    setSubmittingAdjust(true);
    try {
      await onAdjustBalance(card, res.targetBalanceMinor, reason.trim());
      setReason('');
      setShowAdjust(false);
    } finally {
      setSubmittingAdjust(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {card.name} · •••• {digits}
          </DialogTitle>
          <DialogDescription>
            {card.bank} · {card.brand} · {card.currency} · Estado: <strong>{card.status}</strong>
          </DialogDescription>
        </DialogHeader>

        {/* Visual surface summary */}
        <div
          className="rounded-xl p-5 text-white"
          style={{
            background: `linear-gradient(135deg, ${card.color} 0%, #0F172A 100%)`,
          }}
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs text-white/75">Crédito disponible</p>
              <p className="mt-1 font-mono text-2xl font-semibold tracking-tight tabular-nums">
                {formatCurrency(fromMinorUnits(availableMinor), card.currency)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-white/75">Utilización actual</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
                {item.utilizationPercent.toFixed(1)}%
              </p>
            </div>
          </div>
          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/20">
            <div
              className={`h-full rounded-full ${
                item.availablePercent < 10 || item.utilizationPercent > 80
                  ? 'bg-red-400'
                  : item.utilizationPercent > 50
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, item.utilizationPercent))}%` }}
            />
          </div>
        </div>

        {/* Utilization Warnings */}
        {warnings.length > 0 && (
          <div className="space-y-2">
            {warnings.map((w) => (
              <div
                key={w.level}
                className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${
                  w.isCritical
                    ? 'border-red-200 bg-red-50 text-red-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">{w.label}</p>
                  <p>{w.detail}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Financial Grid */}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <dt className="text-[11px] font-medium text-slate-500">Límite autorizado</dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {formatCurrency(fromMinorUnits(limitMinor), card.currency)}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <dt className="text-[11px] font-medium text-slate-500">Balance utilizado</dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {formatCurrency(fromMinorUnits(usedMinor), card.currency)}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <dt className="text-[11px] font-medium text-slate-500">Balance inicial</dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {formatCurrency(card.openingBalance, card.currency)}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <dt className="text-[11px] font-medium text-slate-500">Día de corte / Próximo</dt>
            <dd className="mt-1 text-xs font-semibold text-slate-900 tabular-nums">
              Día {card.cutoffDay} · {formatShortDate(metrics.nextCutoffDate)}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <dt className="text-[11px] font-medium text-slate-500">Día de pago / Próximo</dt>
            <dd className="mt-1 text-xs font-semibold text-slate-900 tabular-nums">
              Día {dueDay} · {formatShortDate(metrics.nextDueDate)}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <dt className="text-[11px] font-medium text-slate-500">Tasa anual / Movimientos</dt>
            <dd className="mt-1 text-xs font-semibold text-slate-900 tabular-nums">
              {card.annualInterestRate}% · {movementCount} reg.
            </dd>
          </div>
        </dl>

        {/* Audited Balance Adjustment Procedure */}
        <div className="rounded-lg border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <History className="h-4 w-4 text-slate-600" />
              <span>Ajuste auditado de balance inicial</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowAdjust((prev) => !prev)}
            >
              {showAdjust ? 'Cerrar formulario' : 'Registrar ajuste'}
            </Button>
          </div>

          {showAdjust && (
            <form onSubmit={(e) => void handleAdjustSubmit(e)} noValidate className="mt-4 space-y-3 border-t border-slate-100 pt-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="adj-balance">Nuevo balance inicial ({card.currency})</Label>
                  <Input
                    id="adj-balance"
                    type="number"
                    min="0"
                    step="0.01"
                    value={targetBalance}
                    onChange={(e) => setTargetBalance(e.target.value)}
                  />
                  {adjustErrors.targetBalance && (
                    <p className="text-xs text-red-600">{adjustErrors.targetBalance}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="adj-reason">Motivo auditado (obligatorio)</Label>
                  <Input
                    id="adj-reason"
                    placeholder="Ej. Conciliación con estado bancario"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  {adjustErrors.reason && (
                    <p className="text-xs text-red-600">{adjustErrors.reason}</p>
                  )}
                </div>
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="sm" disabled={submittingAdjust}>
                  {submittingAdjust ? 'Aplicando ajuste...' : 'Confirmar ajuste auditado'}
                </Button>
              </div>
            </form>
          )}

          {adjustments.length > 0 && (
            <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100 pt-2 text-xs">
              {adjustments.map((adj) => (
                <li key={adj.id} className="flex items-start justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800">{adj.reason}</p>
                    <p className="text-slate-500 tabular-nums">
                      {formatCurrency(fromMinorUnits(adj.previousBalanceMinor), adj.currency)} →{' '}
                      {formatCurrency(fromMinorUnits(adj.newBalanceMinor), adj.currency)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono font-semibold tabular-nums ${
                      adj.deltaMinor >= 0 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {adj.deltaMinor >= 0 ? '+' : ''}
                    {formatCurrency(fromMinorUnits(adj.deltaMinor), adj.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Lifecycle & Destructive Actions */}
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onEdit(item);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar tarjeta
            </Button>

            {card.status !== 'Activa' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onRequestStatusChange(item, 'Activa')}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Reactivar
              </Button>
            )}
            {card.status !== 'Inactiva' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onRequestStatusChange(item, 'Inactiva')}
              >
                <PowerOff className="h-3.5 w-3.5 text-slate-600" />
                Desactivar
              </Button>
            )}
            {card.status !== 'Bloqueada' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onRequestStatusChange(item, 'Bloqueada')}
              >
                <Ban className="h-3.5 w-3.5 text-amber-600" />
                Bloquear
              </Button>
            )}
            {card.status !== 'Cancelada' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onRequestStatusChange(item, 'Cancelada')}
              >
                <XCircle className="h-3.5 w-3.5 text-red-600" />
                Cancelar
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <span>
              {item.historySummary.totalConnectedRecords > 0
                ? `Tiene ${item.historySummary.totalConnectedRecords} registro(s) conectado(s). Puedes desactivarla o eliminarla junto con su historial.`
                : 'Sin movimientos asociados. Puede eliminarse definitivamente si lo confirmas.'}
            </span>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onRequestDelete(item);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Eliminar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
