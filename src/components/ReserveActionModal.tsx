import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, CreditCard, History } from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { subscribeToReserveMovements } from '../services/PlanningService';
import type { ReserveMovementRecord, ReserveRecord } from '../types/planning';
import { fromMinorUnits } from '../utils/calculations';
import { formatCurrency, formatShortDate, generateSafeId, getTodayIso } from '../utils/finance';
import { computeCardLedgerBalanceMinor } from '../utils/ledger';
import { validateReserveMovementAmount } from '../utils/planning';
import { Button } from './ui/button';
import { Input, Textarea } from './ui/input';
import { Label, Select } from './ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

export type ReserveModalTab = 'contribution' | 'withdrawal' | 'utilization' | 'history';

interface ReserveActionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reserve: ReserveRecord | null;
  initialTab: ReserveModalTab;
  availableFundsMinor: number;
}

const MOVEMENT_LABELS: Record<ReserveMovementRecord['type'], string> = {
  contribution: 'Aportación',
  withdrawal: 'Retiro',
  utilization: 'Pago a tarjeta',
};

export function ReserveActionModal({
  open,
  onOpenChange,
  reserve,
  initialTab,
  availableFundsMinor,
}: ReserveActionModalProps) {
  const {
    user,
    isDemoMode,
    cards,
    transactions,
    ledgerPayments,
    localReserveMovements,
    recordReserveMovement,
    payCardFromReserve,
  } = useApp();

  const [tab, setTab] = useState<ReserveModalTab>(initialTab);
  const [amountRaw, setAmountRaw] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [targetCardId, setTargetCardId] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateSafeId('rmov'));
  const [remoteMovements, setRemoteMovements] = useState<ReserveMovementRecord[]>([]);

  const matchingCards = useMemo(
    () => (reserve ? cards.filter((c) => c.currency === reserve.currency) : []),
    [cards, reserve],
  );

  useEffect(() => {
    if (!open || !reserve) return;
    setTab(initialTab);
    setAmountRaw('');
    setDate(getTodayIso());
    setTargetCardId(reserve.cardId);
    setReference('');
    setNotes('');
    setError(null);
    setIdempotencyKey(generateSafeId('rmov'));
  }, [initialTab, open, reserve]);

  useEffect(() => {
    if (!open || !reserve || isDemoMode || !user?.uid) {
      setRemoteMovements([]);
      return;
    }
    const unsub = subscribeToReserveMovements(user.uid, reserve.id, setRemoteMovements);
    return unsub;
  }, [isDemoMode, open, reserve, user?.uid]);

  if (!reserve) return null;

  const movements = isDemoMode ? localReserveMovements[reserve.id] || [] : remoteMovements;
  const targetCard = matchingCards.find((c) => c.id === targetCardId) ?? matchingCards[0] ?? null;
  const targetCardBalanceMinor = targetCard
    ? computeCardLedgerBalanceMinor(targetCard, transactions, ledgerPayments).postedBalanceMinor
    : 0;

  const handleTabSwitch = (next: ReserveModalTab) => {
    setTab(next);
    setError(null);
    setIdempotencyKey(generateSafeId('rmov'));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'history') return;

    const validation = validateReserveMovementAmount({
      type: tab,
      amountRaw,
      availableFundsMinor,
      reserveAccumulatedMinor: reserve.accumulatedAmountMinor,
      enforceInternalFundsLimit: true,
    });
    if (validation.error || validation.amountMinor === null) {
      setError(validation.error || 'Importe inválido.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      if (tab === 'utilization') {
        if (!targetCard) {
          setError('Selecciona una tarjeta válida en la misma moneda.');
          return;
        }
        const res = await payCardFromReserve({
          reserve,
          cardId: targetCard.id,
          cardCutoffDay: targetCard.cutoffDay,
          amountMinor: validation.amountMinor,
          date,
          reference,
          notes,
          idempotencyKey,
        });
        if (res.duplicate) {
          toast.info('Este pago desde reserva ya había sido aplicado.');
        } else {
          toast.success(
            `Pago de ${formatCurrency(fromMinorUnits(validation.amountMinor), reserve.currency)} aplicado a ${targetCard.name} desde la reserva.`,
          );
        }
        onOpenChange(false);
      } else {
        const res = await recordReserveMovement(
          reserve,
          tab,
          validation.amountMinor,
          date,
          notes,
          idempotencyKey,
        );
        if (res.duplicate) {
          toast.info('Este movimiento ya fue registrado.');
        } else {
          toast.success(
            tab === 'contribution'
              ? `Aportación registrada en "${reserve.name}".`
              : `Retiro devuelto al dinero disponible desde "${reserve.name}".`,
          );
        }
        onOpenChange(false);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo procesar la operación.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{reserve.name}</DialogTitle>
          <DialogDescription>
            Acumulado:{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatCurrency(fromMinorUnits(reserve.accumulatedAmountMinor), reserve.currency)}
            </span>{' '}
            · Disponible interno sin asignar:{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatCurrency(fromMinorUnits(availableFundsMinor), reserve.currency)}
            </span>
          </DialogDescription>
        </DialogHeader>

        {/* Action tabs */}
        <div
          role="tablist"
          aria-label="Acciones sobre la reserva"
          className="grid grid-cols-4 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-medium"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'contribution'}
            onClick={() => handleTabSwitch('contribution')}
            className={`rounded-md px-2 py-1.5 transition-colors cursor-pointer ${
              tab === 'contribution'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Aportar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'withdrawal'}
            onClick={() => handleTabSwitch('withdrawal')}
            className={`rounded-md px-2 py-1.5 transition-colors cursor-pointer ${
              tab === 'withdrawal'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Retirar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'utilization'}
            onClick={() => handleTabSwitch('utilization')}
            className={`rounded-md px-2 py-1.5 transition-colors cursor-pointer ${
              tab === 'utilization'
                ? 'bg-emerald-700 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pagar tarjeta
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            onClick={() => handleTabSwitch('history')}
            className={`rounded-md px-2 py-1.5 transition-colors cursor-pointer ${
              tab === 'history'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Historial
          </button>
        </div>

        {tab === 'history' ? (
          <div className="space-y-3 pt-1">
            {movements.length === 0 ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                Aún no hay aportaciones, retiros ni pagos registrados en esta reserva.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {movements.map((m) => (
                  <li key={m.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs">
                    <div className="flex min-w-0 items-start gap-2.5">
                      {m.type === 'contribution' ? (
                        <ArrowUpCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : m.type === 'withdrawal' ? (
                        <ArrowDownCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      ) : (
                        <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          {MOVEMENT_LABELS[m.type]}
                        </p>
                        <p className="text-slate-500">{formatShortDate(m.date)}</p>
                        {m.notes && <p className="mt-0.5 text-slate-600">{m.notes}</p>}
                        {m.paymentId && (
                          <p className="mt-0.5 font-mono text-[11px] text-blue-700">
                            Pago vinculado: {m.paymentId}
                          </p>
                        )}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 font-mono font-semibold tabular-nums ${
                        m.type === 'contribution' ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {m.type === 'contribution' ? '+' : '-'}
                      {formatCurrency(fromMinorUnits(m.amountMinor), m.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cerrar
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {tab === 'utilization' && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                Esta operación descuenta la reserva y crea automáticamente un pago contabilizado en
                la tarjeta seleccionada, sin volver a descontar tu dinero disponible interno.
              </div>
            )}

            {tab === 'utilization' && (
              <div className="space-y-1.5">
                <Label htmlFor="rmov-card">Tarjeta a pagar ({reserve.currency})</Label>
                <Select
                  id="rmov-card"
                  value={targetCard?.id ?? ''}
                  onChange={(e) => setTargetCardId(e.target.value)}
                >
                  {matchingCards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · •••• {c.lastFour}
                    </option>
                  ))}
                </Select>
                {targetCard && (
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Balance actual contabilizado:{' '}
                    {formatCurrency(fromMinorUnits(targetCardBalanceMinor), targetCard.currency)}
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rmov-amount">Importe ({reserve.currency})</Label>
                <Input
                  id="rmov-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  className="font-mono tabular-nums"
                  value={amountRaw}
                  onChange={(e) => setAmountRaw(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rmov-date">Fecha</Label>
                <Input
                  id="rmov-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
            </div>

            {tab === 'utilization' && (
              <div className="space-y-1.5">
                <Label htmlFor="rmov-ref">Referencia bancaria (opcional)</Label>
                <Input
                  id="rmov-ref"
                  placeholder="Ej. RES-PAGO-001"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="rmov-notes">Notas / Concepto</Label>
              <Textarea
                id="rmov-notes"
                placeholder={
                  tab === 'contribution'
                    ? 'Ej. Apartado de nómina quincenal'
                    : tab === 'withdrawal'
                      ? 'Ej. Reasignación al fondo disponible'
                      : 'Ej. Pago parcial del corte actual desde reserva'
                }
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleTabSwitch('history')}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <History className="h-3.5 w-3.5" />
                Ver historial ({movements.length})
              </button>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" disabled={submitting}>
                  {submitting
                    ? 'Procesando...'
                    : tab === 'contribution'
                      ? 'Aportar fondos'
                      : tab === 'withdrawal'
                        ? 'Retirar fondos'
                        : 'Aplicar pago a tarjeta'}
                </Button>
              </div>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
