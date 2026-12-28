import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  CreditCard as CreditCardIcon,
  PiggyBank,
  Save,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import type { Currency } from '../types/finance';
import { RESERVE_STATUSES, type ReserveRecord, type ReserveStatus } from '../types/planning';
import { fromMinorUnits, parseMoneyInputToMinor } from '../utils/calculations';
import { formatConsumoCompactMoney } from '../utils/consumosView';
import { formatShortDate, getTodayIso } from '../utils/finance';
import { computeCardLedgerBalanceMinor } from '../utils/ledger';
import { validateReserveForm } from '../utils/planning';
import { InlineCardBrandChip } from './consumos/CategoryVisuals';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';

interface ReserveFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingReserve?: ReserveRecord | null;
  availableByCurrency?: Record<Currency, number>;
  defaultCardId?: string;
}

export function ReserveForm({
  open,
  onOpenChange,
  editingReserve,
  availableByCurrency,
  defaultCardId,
}: ReserveFormProps) {
  const { cards, transactions, ledgerPayments, saveReserve } = useApp();

  const [name, setName] = useState('');
  const [cardId, setCardId] = useState('');
  const [targetAmountRaw, setTargetAmountRaw] = useState('');
  const [targetDate, setTargetDate] = useState(getTodayIso());
  const [status, setStatus] = useState<ReserveStatus>('Activa');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const compatibleCards = editingReserve
    ? cards.filter((c) => c.currency === editingReserve.currency)
    : cards;

  const selectedCard = cards.find((c) => c.id === cardId) ?? compatibleCards[0] ?? null;
  const currency: Currency = editingReserve?.currency ?? selectedCard?.currency ?? 'DOP';
  const currencyPrefix = currency === 'DOP' ? 'RD$' : 'US$';

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editingReserve) {
      setName(editingReserve.name);
      setCardId(editingReserve.cardId);
      setTargetAmountRaw(fromMinorUnits(editingReserve.targetAmountMinor).toFixed(2));
      setTargetDate(editingReserve.targetDate);
      setStatus(editingReserve.status);
      setNotes(editingReserve.notes);
    } else {
      const initialCard =
        (defaultCardId && cards.find((c) => c.id === defaultCardId)) || cards[0] || null;
      setName('');
      setCardId(initialCard?.id ?? '');
      setTargetAmountRaw('');
      setTargetDate(getTodayIso());
      setStatus('Activa');
      setNotes('');
    }
  }, [cards, defaultCardId, editingReserve, open]);

  const liveTargetMinor = useMemo(() => {
    const parsed = parseMoneyInputToMinor(targetAmountRaw);
    return parsed !== null && parsed > 0 ? parsed : 0;
  }, [targetAmountRaw]);

  const selectedCardBalanceMinor = useMemo(() => {
    if (!selectedCard) return 0;
    const summary = computeCardLedgerBalanceMinor(
      selectedCard,
      transactions,
      ledgerPayments,
    );
    return Math.max(0, summary.postedBalanceMinor);
  }, [ledgerPayments, selectedCard, transactions]);

  const availableMinor = availableByCurrency?.[currency] ?? null;
  const hasEnoughAvailable =
    availableMinor !== null && liveTargetMinor > 0 && availableMinor >= liveTargetMinor;

  const applyCardBalance = () => {
    if (selectedCardBalanceMinor <= 0) {
      toast.info('Esta tarjeta no tiene saldo pendiente actualmente.');
      return;
    }
    setTargetAmountRaw(fromMinorUnits(selectedCardBalanceMinor).toFixed(2));
    if (!name.trim() && selectedCard) {
      setName(`Pago ${selectedCard.name}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { errors: validationErrors, targetAmountMinor } = validateReserveForm({
      name,
      cardId,
      targetAmountRaw,
      currency,
      targetDate,
      status,
      notes,
    });

    if (Object.keys(validationErrors).length > 0 || targetAmountMinor === null) {
      setErrors(validationErrors);
      toast.error('Revisa los campos marcados antes de guardar.');
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await saveReserve(
        {
          id: editingReserve?.id,
          name,
          cardId,
          targetAmountMinor,
          currency,
          targetDate,
          status,
          notes,
        },
        Boolean(editingReserve),
      );
      toast.success(
        editingReserve
          ? 'Reserva actualizada correctamente.'
          : 'Reserva creada. Ahora puedes aportarle fondos desde tu disponible interno.',
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar la reserva.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] max-w-xl flex-col overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15 [&>button]:hover:text-white">
        {/* Navy-Blue Gradient Header */}
        <div className="shrink-0 bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 text-white sm:px-6">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <PiggyBank className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-bold tracking-tight text-white">
                {editingReserve ? 'Editar reserva' : 'Nueva Reserva'}
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100/90">
                {editingReserve
                  ? 'Ajusta la meta, fecha objetivo o tarjeta vinculada.'
                  : 'Aparta dinero para cubrir tus pagos a tiempo sin desbalancear tu presupuesto.'}
              </DialogDescription>
            </div>
          </div>

          {/* Dynamic Live Preview Strip */}
          <div className="mt-3.5 rounded-xl bg-white/10 p-3 ring-1 ring-white/15">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {selectedCard && <InlineCardBrandChip brand={selectedCard.brand} />}
                <span className="truncate text-xs font-semibold text-white">
                  {name.trim() ||
                    (selectedCard
                      ? `Reserva para ${selectedCard.name}`
                      : 'Sin tarjeta seleccionada')}
                </span>
              </div>
              {availableMinor !== null && liveTargetMinor > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                    hasEnoughAvailable
                      ? 'bg-emerald-500/25 text-emerald-100 ring-emerald-300/40'
                      : 'bg-amber-500/25 text-amber-100 ring-amber-300/40'
                  }`}
                >
                  {hasEnoughAvailable ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      Cubierto por tu disponible
                    </>
                  ) : (
                    <>
                      <Wallet className="h-3 w-3" />
                      Meta mayor al disponible
                    </>
                  )}
                </span>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[10.5px] font-medium uppercase tracking-wide text-blue-100/80">
                  Meta de reserva
                </p>
                <p className="font-mono text-2xl font-extrabold leading-tight text-white tabular-nums">
                  {formatConsumoCompactMoney(liveTargetMinor, currency)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-blue-100">
                {availableMinor !== null && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 font-mono tabular-nums">
                    Disp: {formatConsumoCompactMoney(availableMinor, currency)}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1">
                  <Calendar className="h-3 w-3" />
                  {targetDate ? formatShortDate(targetDate) : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Body + Sticky Footer */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 flex-1 flex-col bg-[#F8FAFC]"
        >
          <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-4 sm:px-6">
            {/* Section 1: Name & Card */}
            <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="space-y-1">
                <label htmlFor="res-name" className="block text-xs font-semibold text-[#0F2749]">
                  Nombre del fondo <span className="text-rose-500">*</span>
                </label>
                <input
                  id="res-name"
                  type="text"
                  placeholder="Ej. Pago Tarjeta Visa •••• 4521"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-9.5 w-full rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 text-sm font-medium text-[#0F2749] placeholder:font-normal placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                {errors.name && <p className="text-[11px] text-rose-600">{errors.name}</p>}
              </div>

              <div className="space-y-1">
                <label htmlFor="res-card" className="block text-xs font-semibold text-[#0F2749]">
                  Tarjeta asociada <span className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-2.5 flex items-center">
                    {selectedCard ? (
                      <InlineCardBrandChip brand={selectedCard.brand} />
                    ) : (
                      <CreditCardIcon className="h-4 w-4 text-slate-400" />
                    )}
                  </span>
                  <select
                    id="res-card"
                    value={cardId}
                    onChange={(e) => setCardId(e.target.value)}
                    className="h-9.5 w-full appearance-none rounded-xl border border-slate-200/90 bg-slate-50/60 pr-7 pl-13 text-[12.5px] font-medium text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                  >
                    {compatibleCards.length === 0 && (
                      <option value="">Sin tarjetas compatibles</option>
                    )}
                    {compatibleCards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — {c.bank} (•••• {c.lastFour}) · {c.currency}
                      </option>
                    ))}
                  </select>
                  <span className="pointer-events-none absolute right-2.5 text-xs text-slate-400">
                    ▾
                  </span>
                </div>
                {errors.cardId && <p className="text-[11px] text-rose-600">{errors.cardId}</p>}
              </div>
            </div>

            {/* Section 2: Target Amount + Date */}
            <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.35fr_1fr]">
                <div className="space-y-1">
                  <label htmlFor="res-target" className="block text-xs font-semibold text-[#0F2749]">
                    Meta objetivo ({currency}) <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex h-10 overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50/60 focus-within:border-[#1D63DC] focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20">
                    <span className="flex items-center border-r border-slate-200 bg-[#0F2749] px-3 font-mono text-xs font-bold text-white">
                      {currencyPrefix}
                    </span>
                    <input
                      id="res-target"
                      type="text"
                      inputMode="decimal"
                      placeholder="0.00"
                      value={targetAmountRaw}
                      onChange={(e) => setTargetAmountRaw(e.target.value)}
                      className="w-full min-w-0 bg-transparent px-3 font-mono text-base font-extrabold text-[#0F2749] tabular-nums placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                  {selectedCardBalanceMinor > 0 && (
                    <button
                      type="button"
                      onClick={applyCardBalance}
                      className="inline-flex items-center gap-1 pt-0.5 text-[11px] font-bold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      Usar saldo actual ({formatConsumoCompactMoney(selectedCardBalanceMinor, currency)})
                    </button>
                  )}
                  {errors.targetAmount && (
                    <p className="text-[11px] text-rose-600">{errors.targetAmount}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label htmlFor="res-date" className="block text-xs font-semibold text-[#0F2749]">
                    Fecha objetivo <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="res-date"
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 text-sm font-medium text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {errors.targetDate && (
                    <p className="text-[11px] text-rose-600">{errors.targetDate}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#0F2749]">Estado</span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {RESERVE_STATUSES.map((s) => {
                    const active = status === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setStatus(s)}
                        className={`h-9 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? s === 'Completada'
                              ? 'border-emerald-500 bg-[#DCFCE7] text-[#15803D] ring-2 ring-emerald-500/20'
                              : s === 'Activa'
                                ? 'border-[#1D63DC] bg-[#E5F0FF] text-[#1D4ED8] ring-2 ring-blue-500/20'
                                : s === 'Pausada'
                                  ? 'border-amber-500 bg-amber-100 text-amber-800 ring-2 ring-amber-500/20'
                                  : 'border-slate-500 bg-slate-200 text-slate-800'
                            : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-white'
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Section 3: Notes */}
            <div className="space-y-1 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <label htmlFor="res-notes" className="block text-xs font-semibold text-[#0F2749]">
                Notas (opcional)
              </label>
              <textarea
                id="res-notes"
                rows={2}
                placeholder="Propósito, corte asociado o plan de aportaciones..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {errors.notes && <p className="text-[11px] text-rose-600">{errors.notes}</p>}
            </div>
          </div>

          {/* Sticky White Footer */}
          <div className="shrink-0 flex flex-col-reverse gap-2.5 border-t border-slate-200/80 bg-white px-5 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-6">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-[#0F2749] transition-colors hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || compatibleCards.length === 0}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-6 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>
                {saving ? 'Guardando...' : editingReserve ? 'Guardar cambios' : 'Crear reserva'}
              </span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
