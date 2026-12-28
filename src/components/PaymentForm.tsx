import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard as CreditCardIcon,
  Hash,
  Save,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { PAYMENT_METHODS, type CreditCard, type Currency } from '../types/finance';
import { SOURCE_ACCOUNTS, type LedgerStatus } from '../types/transaction';
import type { CreatePaymentInput } from '../services/TransactionService';
import { generateIdempotencyKey, validatePaymentForm } from '../utils/ledger';
import {
  formatConsumoCompactMoney,
  projectCardUtilizationAfterChangeMinor,
} from '../utils/consumosView';
import { fromMinorUnits, parseMoneyInputToMinor, toMinorUnits } from '../utils/calculations';
import { computeBillingPeriod, getTodayIso } from '../utils/finance';
import { InlineCardBrandChip } from './consumos/CategoryVisuals';
import { ReceiptDropzone } from './consumos/ReceiptDropzone';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';

interface PaymentFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cards: CreditCard[];
  cardBalancesMinor: Map<string, number>;
  defaultCardId?: string;
  onSubmitPayment: (input: CreatePaymentInput) => Promise<{ id: string; duplicate: boolean }>;
}

export function PaymentForm({
  open,
  onOpenChange,
  cards,
  cardBalancesMinor,
  defaultCardId,
  onSubmitPayment,
}: PaymentFormProps) {
  const [cardId, setCardId] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [amountRaw, setAmountRaw] = useState('');
  const [method, setMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [sourceAccount, setSourceAccount] = useState<string>(SOURCE_ACCOUNTS[0]);
  const [customSource, setCustomSource] = useState('');
  const [reference, setReference] = useState('');
  const [status, setStatus] = useState<LedgerStatus>('Contabilizado');
  const [notes, setNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const cardMap = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const selectedCard = cardMap.get(cardId);
  const currency: Currency = selectedCard?.currency || 'DOP';
  const currencyPrefix = currency === 'DOP' ? 'RD$' : 'US$';
  const currentBalanceMinor = selectedCard ? cardBalancesMinor.get(selectedCard.id) ?? 0 : 0;

  useEffect(() => {
    if (!open) return;
    const initialCard =
      (defaultCardId && cardMap.get(defaultCardId)) ||
      cards.find((c) => c.status === 'Activa') ||
      cards[0];
    setCardId(initialCard?.id || '');
    setDate(getTodayIso());
    setAmountRaw('');
    setMethod(PAYMENT_METHODS[0]);
    setSourceAccount(
      initialCard?.currency === 'USD' ? 'Cuenta en dólares (USD)' : SOURCE_ACCOUNTS[0],
    );
    setCustomSource('');
    setReference('');
    setStatus('Contabilizado');
    setNotes('');
    setReceiptFile(null);
    setReceiptError(null);
    setIdempotencyKey(generateIdempotencyKey('pay'));
    setErrors({});
    setSaving(false);
  }, [open, defaultCardId, cards, cardMap]);

  const parsedAmountMinor = useMemo(() => parseMoneyInputToMinor(amountRaw), [amountRaw]);

  const liveImpact = useMemo(() => {
    if (!selectedCard) return null;
    const limitMinor =
      typeof selectedCard.creditLimitMinor === 'number'
        ? selectedCard.creditLimitMinor
        : toMinorUnits(selectedCard.creditLimit);
    const delta =
      parsedAmountMinor && parsedAmountMinor > 0 && status === 'Contabilizado'
        ? -parsedAmountMinor
        : 0;
    return projectCardUtilizationAfterChangeMinor({
      limitMinor,
      currentBalanceMinor,
      deltaMinor: delta,
    });
  }, [currentBalanceMinor, parsedAmountMinor, selectedCard, status]);

  const effectiveSourceAccount =
    sourceAccount === 'Otra cuenta bancaria' && customSource.trim()
      ? customSource.trim()
      : sourceAccount;

  const applyQuickRatio = (ratio: number) => {
    if (currentBalanceMinor <= 0) return;
    const targetMinor = Math.round(currentBalanceMinor * ratio);
    setAmountRaw(fromMinorUnits(targetMinor).toFixed(2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validatePaymentForm({
      cardId,
      date,
      amountRaw,
      currency,
      method,
      sourceAccount: effectiveSourceAccount,
      reference,
      status,
      notes,
    });
    setErrors(validation.errors);
    if (Object.keys(validation.errors).length > 0 || !validation.amountMinor) return;
    if (receiptError) return;

    const billingPeriod = selectedCard
      ? computeBillingPeriod(date, selectedCard.cutoffDay)
      : date.slice(0, 7);

    setSaving(true);
    try {
      const res = await onSubmitPayment({
        cardId,
        date,
        billingPeriod,
        amountMinor: validation.amountMinor,
        currency,
        method: method.trim(),
        sourceAccount: effectiveSourceAccount.trim(),
        reference: reference.trim(),
        status,
        idempotencyKey,
        notes: notes.trim(),
        receiptFile: receiptFile ?? undefined,
      });
      if (res.duplicate) {
        toast.info('Este pago ya fue aplicado una vez (idempotencia protegida).');
      } else {
        toast.success(
          status === 'Pendiente'
            ? receiptFile
              ? 'Pago registrado como Pendiente con su comprobante adjunto.'
              : 'Pago registrado como Pendiente. Confírmalo cuando el banco lo liquide.'
            : receiptFile
              ? 'Pago contabilizado con su factura adjunta.'
              : 'Pago contabilizado. La deuda disminuyó sin alterar tus consumos.',
        );
      }
      onOpenChange(false);
    } catch {
      toast.error('No se pudo registrar el pago. Puedes reintentar de forma segura.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] max-w-xl flex-col overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15 [&>button]:hover:text-white">
        {/* Navy-Blue Gradient Header matching cohesive palette */}
        <div className="shrink-0 bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 sm:px-6 sm:py-4 text-white">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <Wallet className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-bold tracking-tight text-white">
                Registrar Pago
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100/90">
                Aplica un pago a tu tarjeta y visualiza al instante cuánto baja tu deuda.
              </DialogDescription>
            </div>
          </div>

          {/* Dynamic Debt Impact Visualizer */}
          {selectedCard && liveImpact && (
            <div className="mt-3.5 rounded-xl bg-white/10 p-3 ring-1 ring-white/15">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <InlineCardBrandChip brand={selectedCard.brand} />
                  <span className="font-semibold text-white">
                    {selectedCard.name} ·••• {selectedCard.lastFour}
                  </span>
                </div>
                <span className="font-mono font-semibold text-blue-100 tabular-nums">
                  Deuda actual: {formatConsumoCompactMoney(currentBalanceMinor, currency)}
                </span>
              </div>

              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-emerald-300 transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(0, liveImpact.projectedUtilizationPercent))}%`,
                  }}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[11px] text-blue-100/95 font-mono tabular-nums">
                <span>
                  Uso: {Math.round(liveImpact.currentUtilizationPercent)}%
                  {parsedAmountMinor && parsedAmountMinor > 0 && status === 'Contabilizado' && (
                    <> → <strong className="text-emerald-200">{Math.round(liveImpact.projectedUtilizationPercent)}%</strong></>
                  )}
                </span>
                <span>
                  Saldo tras pago:{' '}
                  <strong className="text-white">
                    {formatConsumoCompactMoney(liveImpact.projectedBalanceMinor, currency)}
                  </strong>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Form Body + Sticky Footer */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 flex-1 flex-col bg-[#F8FAFC]"
        >
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6 space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:grid-cols-2">
            {/* Tarjeta */}
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="pf-card" className="block text-xs font-semibold text-[#0F2749]">
                Tarjeta a pagar <span className="text-rose-500">*</span>
              </label>
              <div className="relative flex items-center">
                <span className="pointer-events-none absolute left-3 flex items-center">
                  {selectedCard ? (
                    <InlineCardBrandChip brand={selectedCard.brand} />
                  ) : (
                    <CreditCardIcon className="h-4 w-4 text-slate-400" />
                  )}
                </span>
                <select
                  id="pf-card"
                  value={cardId}
                  onChange={(e) => {
                    const next = cardMap.get(e.target.value);
                    setCardId(e.target.value);
                    if (next?.currency === 'USD') {
                      setSourceAccount('Cuenta en dólares (USD)');
                    }
                  }}
                  className="h-11 w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/60 pr-9 pl-14 text-sm font-medium text-[#0F2749] focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                >
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.bank} (•••• {c.lastFour}) · {c.currency}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-3 text-xs text-slate-400">
                  ▾
                </span>
              </div>
              {errors.cardId && <p className="text-xs text-rose-600">{errors.cardId}</p>}
            </div>

            {/* Quick Amount Ratio Chips */}
            {currentBalanceMinor > 0 && (
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/55 px-3 py-2">
                <span className="text-[11px] font-semibold text-[#0F2749]">
                  Atajos de pago:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: '25%', ratio: 0.25 },
                    { label: '50%', ratio: 0.5 },
                    { label: 'Balance total', ratio: 1 },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => applyQuickRatio(chip.ratio)}
                      className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] transition-colors hover:bg-[#1D63DC] hover:text-white cursor-pointer"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Fecha */}
            <div className="space-y-1.5">
              <label htmlFor="pf-date" className="block text-xs font-semibold text-[#0F2749]">
                Fecha del pago <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Calendar className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#0F2749]/65" />
                <input
                  id="pf-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/60 pr-3 pl-9 text-sm text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              {errors.date && <p className="text-xs text-rose-600">{errors.date}</p>}
            </div>

            {/* Importe */}
            <div className="space-y-1.5">
              <label htmlFor="pf-amount" className="block text-xs font-semibold text-[#0F2749]">
                Importe ({currency}) <span className="text-rose-500">*</span>
              </label>
              <div className="flex h-10 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60 focus-within:border-emerald-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-emerald-500/20">
                <span className="flex items-center border-r border-slate-200 bg-slate-100/90 px-3 font-mono text-xs font-bold text-[#0F2749]">
                  {currencyPrefix}
                </span>
                <input
                  id="pf-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amountRaw}
                  onChange={(e) => setAmountRaw(e.target.value)}
                  className="w-full bg-transparent px-3 font-mono text-sm font-semibold text-[#0F2749] tabular-nums placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              {errors.amount && <p className="text-xs text-rose-600">{errors.amount}</p>}
            </div>

            {/* Método */}
            <div className="space-y-1.5">
              <label htmlFor="pf-method" className="block text-xs font-semibold text-[#0F2749]">
                Método de pago <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <select
                  id="pf-method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/60 pr-8 pl-3 text-sm font-medium text-[#0F2749] focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                  ▾
                </span>
              </div>
              {errors.method && <p className="text-xs text-rose-600">{errors.method}</p>}
            </div>

            {/* Cuenta de origen */}
            <div className="space-y-1.5">
              <label htmlFor="pf-source" className="block text-xs font-semibold text-[#0F2749]">
                Cuenta de origen <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#0F2749]/65" />
                <select
                  id="pf-source"
                  value={sourceAccount}
                  onChange={(e) => setSourceAccount(e.target.value)}
                  className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/60 pr-7 pl-8.5 text-[13px] font-medium text-[#0F2749] focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                >
                  {SOURCE_ACCOUNTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                  ▾
                </span>
              </div>
              {errors.sourceAccount && (
                <p className="text-xs text-rose-600">{errors.sourceAccount}</p>
              )}
            </div>

            {sourceAccount === 'Otra cuenta bancaria' && (
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="pf-custom-source"
                  className="block text-xs font-semibold text-[#0F2749]"
                >
                  Nombre de la cuenta de origen
                </label>
                <input
                  id="pf-custom-source"
                  placeholder="Ej. Ahorros Banreservas •••• 3310"
                  value={customSource}
                  onChange={(e) => setCustomSource(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            )}

            {/* Referencia */}
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="pf-ref" className="block text-xs font-semibold text-[#0F2749]">
                Referencia bancaria (opcional)
              </label>
              <div className="relative">
                <Hash className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#0F2749]/60" />
                <input
                  id="pf-ref"
                  placeholder="Ej. TRF-904821"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/60 pr-3 pl-9 font-mono text-sm text-slate-800 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              {errors.reference && <p className="text-xs text-rose-600">{errors.reference}</p>}
            </div>

            {/* Estado Toggle */}
            <div className="space-y-1.5 sm:col-span-2">
              <span className="block text-xs font-semibold text-[#0F2749]">Estado del pago</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStatus('Contabilizado')}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                    status === 'Contabilizado'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Contabilizado (aplica ahora)
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('Pendiente')}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                    status === 'Pendiente'
                      ? 'border-amber-300 bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  Pendiente (en tránsito)
                </button>
              </div>
            </div>

            {/* Observaciones */}
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="pf-notes" className="block text-xs font-semibold text-[#0F2749]">
                Observaciones (opcional)
              </label>
              <textarea
                id="pf-notes"
                rows={2}
                placeholder="Ej. Pago total del último corte"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              {errors.notes && <p className="text-xs text-rose-600">{errors.notes}</p>}
            </div>

            {/* Factura / Comprobante de pago */}
            <div className="sm:col-span-2">
              <ReceiptDropzone
                id="pf-receipt"
                disabled={saving}
                file={receiptFile}
                onFileChange={setReceiptFile}
                error={receiptError}
                onErrorChange={setReceiptError}
              />
            </div>
          </div>
          </div>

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
              disabled={saving}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-6 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Aplicando pago...' : 'Confirmar pago'}</span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
