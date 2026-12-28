import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  CreditCard as CreditCardIcon,
  Plus,
  RotateCcw,
  Save,
  Store,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  EXPENSE_CATEGORIES,
  type CreditCard,
  type Currency,
  type ExpenseCategory,
} from '../../types/finance';
import {
  TRANSACTION_TYPES,
  type TransactionType,
} from '../../types/transaction';
import type { CreateTransactionInput } from '../../services/TransactionService';
import {
  generateIdempotencyKey,
  getDefaultDirectionForType,
  validateTransactionForm,
} from '../../utils/ledger';
import {
  formatConsumoCompactMoney,
  projectCardUtilizationAfterChangeMinor,
} from '../../utils/consumosView';
import { parseMoneyInputToMinor, toMinorUnits } from '../../utils/calculations';
import { computeBillingPeriod, formatPeriodLabel, getTodayIso } from '../../utils/finance';
import { getCategoryIconMeta, InlineCardBrandChip } from './CategoryVisuals';
import { ReceiptDropzone } from './ReceiptDropzone';

interface QuickConsumoFormProps {
  cards: CreditCard[];
  activeCurrency: Currency;
  cardBalancesMinor: Map<string, number>;
  onSubmitTransaction: (input: CreateTransactionInput) => Promise<{ id: string; duplicate: boolean }>;
  onSelectCurrency?: (currency: Currency) => void;
}

export function QuickConsumoForm({
  cards,
  activeCurrency,
  cardBalancesMinor,
  onSubmitTransaction,
  onSelectCurrency,
}: QuickConsumoFormProps) {
  const [cardId, setCardId] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [merchant, setMerchant] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Alimentación');
  const [type, setType] = useState<TransactionType>('Compra');
  const [amountRaw, setAmountRaw] = useState('');
  const [installmentsRaw, setInstallmentsRaw] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const cardMap = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const selectedCard = cardMap.get(cardId);
  const currency: Currency = selectedCard?.currency || activeCurrency;
  const currencyPrefix = currency === 'DOP' ? 'RD$' : 'US$';

  // Pick a sensible initial card matching activeCurrency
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
  }, [activeCurrency, cardId, cardMap, cards]);

  const direction = getDefaultDirectionForType(type);
  const isCredit = direction === 'credit';
  const supportsInstallments = type === 'Compra' || type === 'Avance de efectivo';
  const parsedAmountMinor = useMemo(() => parseMoneyInputToMinor(amountRaw), [amountRaw]);
  const parsedInstallments = Number(installmentsRaw.trim() || '1');

  const previewPeriod =
    selectedCard && date ? computeBillingPeriod(date, selectedCard.cutoffDay) : '';

  const liveImpact = useMemo(() => {
    if (!selectedCard || !parsedAmountMinor || parsedAmountMinor <= 0) return null;
    const limitMinor =
      typeof selectedCard.creditLimitMinor === 'number'
        ? selectedCard.creditLimitMinor
        : toMinorUnits(selectedCard.creditLimit);
    const currentBalanceMinor = cardBalancesMinor.get(selectedCard.id) ?? 0;
    return projectCardUtilizationAfterChangeMinor({
      limitMinor,
      currentBalanceMinor,
      deltaMinor: isCredit ? -parsedAmountMinor : parsedAmountMinor,
    });
  }, [cardBalancesMinor, isCredit, parsedAmountMinor, selectedCard]);

  const resetForm = () => {
    setDate(getTodayIso());
    setMerchant('');
    setDescription('');
    setCategory('Alimentación');
    setType('Compra');
    setAmountRaw('');
    setInstallmentsRaw('');
    setNotes('');
    setReceiptFile(null);
    setReceiptError(null);
    setErrors({});
  };

  const handleCardChange = (nextId: string) => {
    setCardId(nextId);
    const nextCard = cardMap.get(nextId);
    if (nextCard && nextCard.currency !== activeCurrency) {
      onSelectCurrency?.(nextCard.currency);
    }
  };

  const handleCurrencyChange = (nextCurrency: Currency) => {
    if (nextCurrency === currency) return;
    const match =
      cards.find((c) => c.currency === nextCurrency && c.status === 'Activa') ||
      cards.find((c) => c.currency === nextCurrency);
    if (match) {
      setCardId(match.id);
      onSelectCurrency?.(nextCurrency);
    } else {
      toast.info(`No tienes tarjetas registradas en ${nextCurrency}.`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCard) {
      toast.error('Primero debes registrar al menos una tarjeta.');
      return;
    }

    const effectiveDesc = description.trim();
    const validation = validateTransactionForm({
      cardId,
      date,
      merchant,
      description: effectiveDesc,
      category,
      amountRaw,
      currency,
      type,
      status: 'Contabilizado',
      installmentsRaw: supportsInstallments ? installmentsRaw || '1' : '1',
      notes,
    });
    setErrors(validation.errors);
    if (
      Object.keys(validation.errors).length > 0 ||
      !validation.amountMinor ||
      !validation.installmentCount
    ) {
      return;
    }

    if (receiptError) {
      return;
    }

    setSaving(true);
    try {
      const billingPeriod = computeBillingPeriod(date, selectedCard.cutoffDay);
      const res = await onSubmitTransaction({
        cardId,
        date,
        billingPeriod,
        merchant: merchant.trim(),
        description: effectiveDesc,
        category,
        amountMinor: validation.amountMinor,
        currency,
        type,
        direction,
        status: 'Contabilizado',
        installmentCount: supportsInstallments ? validation.installmentCount : 1,
        idempotencyKey: generateIdempotencyKey('tx'),
        notes: notes.trim(),
        receiptFile: receiptFile ?? undefined,
      });
      if (res.duplicate) {
        toast.info('Este consumo ya había sido registrado.');
      } else {
        toast.success(
          isCredit
            ? `Movimiento (${type}) registrado y aplicado al balance.`
            : receiptFile
              ? 'Consumo guardado con su factura adjunta.'
              : 'Consumo guardado y contabilizado correctamente.',
        );
      }
      resetForm();
    } catch {
      toast.error('No se pudo guardar el consumo. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const ActiveCategoryIcon = getCategoryIconMeta(category).Icon;
  const installmentPreviewMinor =
    supportsInstallments &&
    parsedAmountMinor &&
    parsedAmountMinor > 0 &&
    Number.isInteger(parsedInstallments) &&
    parsedInstallments > 1
      ? Math.round(parsedAmountMinor / parsedInstallments)
      : null;

  return (
    <section
      aria-label="Registrar Consumo"
      className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
    >
      {/* Header matching mockup */}
      <div className="mb-2.5 flex items-center gap-2.5">
        <span className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-xs">
          <Plus className="h-4 w-4 stroke-[2.75]" />
        </span>
        <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">Registrar Consumo</h2>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-1 flex-col gap-2">
        {/* Row 1: Tarjeta | Fecha */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.28fr_0.9fr]">
          <div className="space-y-1">
            <label htmlFor="qc-card" className="block text-xs font-semibold text-[#0F2749]">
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
                id="qc-card"
                disabled={cards.length === 0}
                value={cardId}
                onChange={(e) => handleCardChange(e.target.value)}
                className="h-9 w-full appearance-none rounded-xl border border-slate-200/90 bg-white pr-7 pl-13 text-[13px] font-medium text-[#0F2749] shadow-2xs transition-colors focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50 cursor-pointer"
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
            <label htmlFor="qc-date" className="block text-xs font-semibold text-[#0F2749]">
              Fecha <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-[#0F2749]/70" />
              <input
                id="qc-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-9 w-full rounded-xl border border-slate-200/90 bg-white pr-2.5 pl-8.5 text-[13px] font-medium text-[#0F2749] shadow-2xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            {errors.date && <p className="text-[11px] text-rose-600">{errors.date}</p>}
          </div>
        </div>

        {/* Row 2: Establecimiento | Descripción */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="qc-merchant" className="block text-xs font-semibold text-[#0F2749]">
              Establecimiento <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Store className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#0F2749]/65" />
              <input
                id="qc-merchant"
                placeholder="Ej. Supermercado Nacional"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                className="h-9 w-full rounded-xl border border-slate-200/90 bg-white pr-2.5 pl-8 text-[12.5px] text-slate-800 shadow-2xs placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            {errors.merchant && <p className="text-[11px] text-rose-600">{errors.merchant}</p>}
          </div>

          <div className="space-y-1">
            <label htmlFor="qc-description" className="block text-xs font-semibold text-[#0F2749]">
              Descripción <span className="text-rose-500">*</span>
            </label>
            <input
              id="qc-description"
              placeholder="Compra semanal de alimentos"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200/90 bg-white px-2.5 text-[12.5px] text-slate-800 shadow-2xs placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {errors.description && (
              <p className="text-[11px] text-rose-600">{errors.description}</p>
            )}
          </div>
        </div>

        {/* Row 3: Categoría | Tipo de Consumo */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="qc-category" className="block text-xs font-semibold text-[#0F2749]">
              Categoría <span className="text-rose-500">*</span>
            </label>
            <div className="relative flex items-center">
              <ActiveCategoryIcon
                className={`pointer-events-none absolute left-2.5 h-4 w-4 ${getCategoryIconMeta(category).colorClass}`}
              />
              <select
                id="qc-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="h-9 w-full appearance-none rounded-xl border border-slate-200/90 bg-white pr-7 pl-8.5 text-[13px] font-medium text-[#0F2749] shadow-2xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-400" />
            </div>
            {errors.category && <p className="text-[11px] text-rose-600">{errors.category}</p>}
          </div>

          <div className="space-y-1">
            <label htmlFor="qc-type" className="block text-xs font-semibold text-[#0F2749]">
              Tipo de Consumo
            </label>
            <div className="relative flex items-center">
              <CreditCardIcon className="pointer-events-none absolute left-2.5 h-4 w-4 text-[#0F2749]/65" />
              <select
                id="qc-type"
                value={type}
                onChange={(e) => {
                  const next = e.target.value as TransactionType;
                  setType(next);
                  if (next !== 'Compra' && next !== 'Avance de efectivo') {
                    setInstallmentsRaw('');
                  }
                }}
                className="h-9 w-full appearance-none rounded-xl border border-slate-200/90 bg-white pr-7 pl-8.5 text-[13px] font-medium text-[#0F2749] shadow-2xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              >
                {TRANSACTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-400" />
            </div>
          </div>
        </div>

        {/* Row 4: Importe | Moneda | Cuotas */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.2fr_0.9fr_0.95fr]">
          <div className="space-y-1">
            <label htmlFor="qc-amount" className="block text-xs font-semibold text-[#0F2749]">
              Importe <span className="text-rose-500">*</span>
            </label>
            <div className="flex h-9 overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20">
              <span className="flex items-center border-r border-slate-200/90 bg-slate-100/90 px-2.5 font-mono text-xs font-bold text-[#0F2749]">
                {currencyPrefix}
              </span>
              <input
                id="qc-amount"
                type="text"
                inputMode="decimal"
                placeholder="5,000"
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value.replace(/,/g, ''))}
                className="w-full min-w-0 bg-transparent px-2.5 font-mono text-sm font-semibold text-[#0F2749] tabular-nums placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            {errors.amount && <p className="text-[11px] text-rose-600">{errors.amount}</p>}
          </div>

          <div className="space-y-1">
            <label htmlFor="qc-currency" className="block text-xs font-semibold text-[#0F2749]">
              Moneda <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <select
                id="qc-currency"
                value={currency}
                onChange={(e) => handleCurrencyChange(e.target.value as Currency)}
                className="h-9 w-full appearance-none rounded-xl border border-slate-200/90 bg-white pr-7 pl-3 text-[13px] font-semibold text-[#0F2749] shadow-2xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              >
                <option value="DOP">DOP</option>
                <option value="USD">USD</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="qc-installments" className="block text-xs font-semibold text-[#0F2749]">
              Cuotas
            </label>
            <input
              id="qc-installments"
              type="number"
              min={1}
              max={120}
              step={1}
              disabled={!supportsInstallments}
              placeholder="Opcional"
              value={installmentsRaw}
              onChange={(e) => setInstallmentsRaw(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-[13px] font-medium text-[#0F2749] shadow-2xs tabular-nums placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50"
            />
            {errors.installments && (
              <p className="text-[11px] text-rose-600">{errors.installments}</p>
            )}
          </div>
        </div>

        {/* Dynamic Live Preview Strip when amount or installment entered */}
        {(liveImpact || previewPeriod) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/55 px-3 py-2 text-[11px] text-[#0F2749]">
            <span>
              Ciclo: <strong>{previewPeriod ? formatPeriodLabel(previewPeriod) : '—'}</strong>
              {installmentPreviewMinor !== null && (
                <>
                  {' '}
                  · {parsedInstallments} cuotas de{' '}
                  <strong className="font-mono tabular-nums">
                    {formatConsumoCompactMoney(installmentPreviewMinor, currency)}
                  </strong>
                </>
              )}
            </span>
            {liveImpact && (
              <span className="font-mono tabular-nums">
                Uso:{' '}
                <strong
                  className={
                    liveImpact.exceedsLimit ? 'text-rose-700' : 'text-[#1D4ED8]'
                  }
                >
                  {Math.round(liveImpact.projectedUtilizationPercent)}%
                </strong>
              </span>
            )}
          </div>
        )}

        {/* Row 5: Observaciones */}
        <div className="space-y-1">
          <label htmlFor="qc-notes" className="block text-xs font-semibold text-[#0F2749]">
            Observaciones
          </label>
          <textarea
            id="qc-notes"
            rows={2}
            placeholder="Ninguna"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="h-[44px] w-full resize-none rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 text-[12.5px] text-slate-800 shadow-2xs placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {errors.notes && <p className="text-[11px] text-rose-600">{errors.notes}</p>}
        </div>

        {/* Row 6: Factura / Comprobante */}
        <ReceiptDropzone
          id="qc-receipt"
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
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 disabled:opacity-55 cursor-pointer ${
              isCredit
                ? 'bg-gradient-to-r from-[#16A34A] to-[#0B7449]'
                : 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8]'
            }`}
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Guardando...' : isCredit ? 'Guardar Movimiento' : 'Guardar Consumo'}</span>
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
