import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  ChevronDown,
  CreditCard as CreditCardIcon,
  DollarSign,
  Hash,
  Landmark,
  RotateCcw,
  Save,
} from 'lucide-react';
import { toast } from 'sonner';
import { PAYMENT_METHODS, type CreditCard, type Currency } from '../../types/finance';
import { SOURCE_ACCOUNTS, type LedgerStatus } from '../../types/transaction';
import type { CreatePaymentInput } from '../../services/TransactionService';
import { generateIdempotencyKey, validatePaymentForm } from '../../utils/ledger';
import {
  formatConsumoCompactMoney,
  projectCardUtilizationAfterChangeMinor,
} from '../../utils/consumosView';
import { fromMinorUnits, parseMoneyInputToMinor, toMinorUnits } from '../../utils/calculations';
import { computeBillingPeriod, getTodayIso } from '../../utils/finance';
import { InlineCardBrandChip } from '../consumos/CategoryVisuals';
import { ReceiptDropzone } from '../consumos/ReceiptDropzone';

interface QuickPagoFormProps {
  cards: CreditCard[];
  activeCurrency: Currency;
  cardBalancesMinor: Map<string, number>;
  onSubmitPayment: (input: CreatePaymentInput) => Promise<{ id: string; duplicate: boolean }>;
  onSelectCurrency?: (currency: Currency) => void;
}

export function QuickPagoForm({
  cards,
  activeCurrency,
  cardBalancesMinor,
  onSubmitPayment,
  onSelectCurrency,
}: QuickPagoFormProps) {
  const [cardId, setCardId] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [amountRaw, setAmountRaw] = useState('');
  const [method, setMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [sourceAccount, setSourceAccount] = useState<string>(SOURCE_ACCOUNTS[1]);
  const [customSource, setCustomSource] = useState('');
  const [reference, setReference] = useState('');
  const [status, setStatus] = useState<LedgerStatus>('Contabilizado');
  const [notes, setNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const cardMap = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const selectedCard = cardMap.get(cardId);
  const currency: Currency = selectedCard?.currency || activeCurrency;
  const currencyPrefix = currency === 'DOP' ? 'RD$' : 'US$';
  const currentBalanceMinor = selectedCard ? cardBalancesMinor.get(selectedCard.id) ?? 0 : 0;

  useEffect(() => {
    if (cards.length === 0) {
      setCardId('');
      return;
    }
    const current = cardMap.get(cardId);
    if (current && current.currency === activeCurrency) return;
    const match =
      cards.find((c) => c.currency === activeCurrency && c.status === 'Activa') ||
      cards.find((c) => c.currency === activeCurrency) ||
      cards.find((c) => c.status === 'Activa') ||
      cards[0];
    setCardId(match.id);
    if (match.currency === 'USD') {
      setSourceAccount('Cuenta en dólares (USD)');
    } else if (sourceAccount === 'Cuenta en dólares (USD)') {
      setSourceAccount(SOURCE_ACCOUNTS[1]);
    }
  }, [activeCurrency, cardId, cardMap, cards, sourceAccount]);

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

  const resetForm = () => {
    setDate(getTodayIso());
    setAmountRaw('');
    setMethod(PAYMENT_METHODS[0]);
    setSourceAccount(currency === 'USD' ? 'Cuenta en dólares (USD)' : SOURCE_ACCOUNTS[1]);
    setCustomSource('');
    setReference('');
    setStatus('Contabilizado');
    setNotes('');
    setReceiptFile(null);
    setReceiptError(null);
    setErrors({});
  };

  const handleCardChange = (nextId: string) => {
    setCardId(nextId);
    const nextCard = cardMap.get(nextId);
    if (nextCard) {
      if (nextCard.currency !== activeCurrency) {
        onSelectCurrency?.(nextCard.currency);
      }
      if (nextCard.currency === 'USD') {
        setSourceAccount('Cuenta en dólares (USD)');
      } else if (sourceAccount === 'Cuenta en dólares (USD)') {
        setSourceAccount(SOURCE_ACCOUNTS[1]);
      }
    }
  };

  const handleCurrencyChange = (nextCurrency: Currency) => {
    if (nextCurrency === currency) return;
    const match =
      cards.find((c) => c.currency === nextCurrency && c.status === 'Activa') ||
      cards.find((c) => c.currency === nextCurrency);
    if (match) {
      handleCardChange(match.id);
    } else {
      toast.info(`No tienes tarjetas registradas en ${nextCurrency}.`);
    }
  };

  const applyQuickRatio = (ratio: number) => {
    if (currentBalanceMinor <= 0) return;
    const targetMinor = Math.round(currentBalanceMinor * ratio);
    setAmountRaw(fromMinorUnits(targetMinor).toFixed(2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCard) {
      toast.error('Primero debes registrar al menos una tarjeta.');
      return;
    }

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

    setSaving(true);
    try {
      const billingPeriod = computeBillingPeriod(date, selectedCard.cutoffDay);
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
        idempotencyKey: generateIdempotencyKey('pay'),
        notes: notes.trim(),
        receiptFile: receiptFile ?? undefined,
      });
      if (res.duplicate) {
        toast.info('Este pago ya había sido registrado (operación idempotente).');
      } else {
        toast.success(
          status === 'Pendiente'
            ? receiptFile
              ? 'Pago registrado como Pendiente con su comprobante adjunto.'
              : 'Pago registrado como Pendiente. Confírmalo cuando el banco lo liquide.'
            : receiptFile
              ? 'Pago guardado con su factura adjunta.'
              : 'Pago contabilizado. La deuda disminuyó sin alterar tus consumos.',
        );
      }
      resetForm();
    } catch {
      toast.error('No se pudo guardar el pago. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="Registrar Pago"
      className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
    >
      {/* Header matching mockup */}
      <div className="mb-2.5 flex items-center gap-2.5">
        <span className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-xs">
          <DollarSign className="h-4 w-4 stroke-[2.75]" />
        </span>
        <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">Registrar Pago</h2>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-1 flex-col gap-2">
        {/* Row 1: Tarjeta | Fecha */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1.28fr_0.9fr]">
          <div className="space-y-1">
            <label htmlFor="qp-card" className="block text-xs font-semibold text-[#0F2749]">
              Tarjeta <span className="text-rose-500">*</span>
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
                id="qp-card"
                disabled={cards.length === 0}
                value={cardId}
                onChange={(e) => handleCardChange(e.target.value)}
                className="h-9 w-full appearance-none rounded-xl border border-slate-200/90 bg-white pr-7 pl-13 text-[12.5px] font-medium text-[#0F2749] shadow-2xs transition-colors focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50 cursor-pointer"
              >
                {cards.length === 0 && <option value="">Sin tarjetas</option>}
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (...{c.lastFour})
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-400" />
            </div>
            {errors.cardId && <p className="text-[11px] text-rose-600">{errors.cardId}</p>}
          </div>

          <div className="space-y-1">
            <label htmlFor="qp-date" className="block text-xs font-semibold text-[#0F2749]">
              Fecha <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#0F2749]/70" />
              <input
                id="qp-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-9 w-full rounded-xl border border-slate-200/90 bg-white pr-2 pl-8 text-[12.5px] font-medium text-[#0F2749] shadow-2xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            {errors.date && <p className="text-[11px] text-rose-600">{errors.date}</p>}
          </div>
        </div>

        {/* Dynamic Live Debt Impact + Quick Ratio Chips */}
        {selectedCard && liveImpact && (
          <div className="rounded-xl border border-blue-100 bg-blue-50/55 px-2.5 py-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
              <span className="font-medium text-[#0F2749] tabular-nums">
                Saldo:{' '}
                <strong className="font-mono">
                  {formatConsumoCompactMoney(currentBalanceMinor, currency)}
                </strong>
                {parsedAmountMinor && parsedAmountMinor > 0 && status === 'Contabilizado' && (
                  <>
                    {' '}
                    →{' '}
                    <strong className="font-mono text-[#16A34A]">
                      {formatConsumoCompactMoney(liveImpact.projectedBalanceMinor, currency)}
                    </strong>
                  </>
                )}
              </span>

              {currentBalanceMinor > 0 && (
                <div className="flex items-center gap-1">
                  {[
                    { label: '25%', ratio: 0.25 },
                    { label: '50%', ratio: 0.5 },
                    { label: 'Total', ratio: 1 },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => applyQuickRatio(chip.ratio)}
                      className="rounded-md border border-blue-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#1D4ED8] transition-colors hover:bg-[#1D63DC] hover:text-white cursor-pointer"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-blue-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1D63DC] to-[#16A34A] transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.max(0, liveImpact.projectedUtilizationPercent))}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Row 2: Importe | Método de Pago */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="qp-amount" className="block text-xs font-semibold text-[#0F2749]">
              Importe <span className="text-rose-500">*</span>
            </label>
            <div className="flex h-9 overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20">
              <span className="flex items-center border-r border-slate-200/90 bg-slate-100/90 px-2.5 font-mono text-xs font-bold text-[#0F2749]">
                {currencyPrefix}
              </span>
              <input
                id="qp-amount"
                type="text"
                inputMode="decimal"
                placeholder="12,500"
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value.replace(/,/g, ''))}
                className="w-full min-w-0 bg-transparent px-2.5 font-mono text-sm font-semibold text-[#0F2749] tabular-nums placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            {errors.amount && <p className="text-[11px] text-rose-600">{errors.amount}</p>}
          </div>

          <div className="space-y-1">
            <label htmlFor="qp-method" className="block text-xs font-semibold text-[#0F2749]">
              Método de Pago <span className="text-rose-500">*</span>
            </label>
            <div className="relative flex items-center">
              <Landmark className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#0F2749]/65" />
              <select
                id="qp-method"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="h-9 w-full appearance-none rounded-xl border border-slate-200/90 bg-white pr-6 pl-7.5 text-[11.5px] font-medium text-[#0F2749] shadow-2xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-slate-400" />
            </div>
            {errors.method && <p className="text-[11px] text-rose-600">{errors.method}</p>}
          </div>
        </div>

        {/* Row 3: Cuenta de Origen | Referencia */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="qp-source" className="block text-xs font-semibold text-[#0F2749]">
              Cuenta de Origen
            </label>
            <div className="relative flex items-center">
              <Building2 className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#0F2749]/65" />
              <select
                id="qp-source"
                value={sourceAccount}
                onChange={(e) => setSourceAccount(e.target.value)}
                className="h-9 w-full appearance-none rounded-xl border border-slate-200/90 bg-white pr-6 pl-7.5 text-[11.5px] font-medium text-[#0F2749] shadow-2xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              >
                {SOURCE_ACCOUNTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-slate-400" />
            </div>
            {errors.sourceAccount && (
              <p className="text-[11px] text-rose-600">{errors.sourceAccount}</p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="qp-reference" className="block text-xs font-semibold text-[#0F2749]">
              Referencia
            </label>
            <div className="relative">
              <Hash className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#0F2749]/65" />
              <input
                id="qp-reference"
                placeholder="TRX-2026-1234"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="h-9 w-full rounded-xl border border-slate-200/90 bg-white pr-2.5 pl-8 font-mono text-[12px] text-slate-800 shadow-2xs placeholder:font-sans placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            {errors.reference && <p className="text-[11px] text-rose-600">{errors.reference}</p>}
          </div>
        </div>

        {sourceAccount === 'Otra cuenta bancaria' && (
          <div className="space-y-1">
            <label htmlFor="qp-custom-source" className="block text-xs font-semibold text-[#0F2749]">
              Nombre de la cuenta
            </label>
            <input
              id="qp-custom-source"
              placeholder="Ej. Ahorros Banreservas •••• 3310"
              value={customSource}
              onChange={(e) => setCustomSource(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-[12.5px] text-slate-800 shadow-2xs placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        )}

        {/* Row 4: Moneda | Estado */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[0.85fr_1.35fr]">
          <div className="space-y-1">
            <label htmlFor="qp-currency" className="block text-xs font-semibold text-[#0F2749]">
              Moneda <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <select
                id="qp-currency"
                value={currency}
                onChange={(e) => handleCurrencyChange(e.target.value as Currency)}
                className="h-9 w-full appearance-none rounded-xl border border-slate-200/90 bg-white pr-7 pl-3 text-[12.5px] font-semibold text-[#0F2749] shadow-2xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              >
                <option value="DOP">DOP</option>
                <option value="USD">USD</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            </div>
          </div>

          <div className="space-y-1">
            <span className="block text-xs font-semibold text-[#0F2749]">Estado del pago</span>
            <div className="grid h-9 grid-cols-2 gap-1 rounded-xl border border-slate-200/90 bg-slate-50/80 p-0.5">
              {(
                [
                  { value: 'Contabilizado', label: 'Completado' },
                  { value: 'Pendiente', label: 'Pendiente' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatus(opt.value)}
                  className={`rounded-lg text-[11.5px] font-semibold transition-colors cursor-pointer ${
                    status === opt.value
                      ? opt.value === 'Contabilizado'
                        ? 'bg-[#16A34A] text-white shadow-2xs'
                        : 'bg-amber-500 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-[#0F2749]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 5: Observaciones */}
        <div className="space-y-1">
          <label htmlFor="qp-notes" className="block text-xs font-semibold text-[#0F2749]">
            Observaciones
          </label>
          <textarea
            id="qp-notes"
            rows={2}
            placeholder="Pago correspondiente al mes actual"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="h-[46px] w-full resize-none rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 text-[12.5px] text-slate-800 shadow-2xs placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {errors.notes && <p className="text-[11px] text-rose-600">{errors.notes}</p>}
        </div>

        {/* Row 6: Factura / Comprobante de pago */}
        <ReceiptDropzone
          id="qp-receipt"
          compact
          disabled={saving || cards.length === 0}
          file={receiptFile}
          onFileChange={setReceiptFile}
          error={receiptError}
          onErrorChange={setReceiptError}
        />

        {/* Footer Buttons matching mockup */}
        <div className="mt-auto grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-[1.65fr_0.95fr]">
          <button
            type="submit"
            disabled={saving || cards.length === 0}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-4 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 disabled:opacity-55 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Guardando...' : 'Guardar Pago'}</span>
          </button>

          <button
            type="button"
            onClick={resetForm}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-300/90 bg-white px-4 text-sm font-semibold text-[#0F2749] transition-colors hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Limpiar</span>
          </button>
        </div>
      </form>
    </section>
  );
}
