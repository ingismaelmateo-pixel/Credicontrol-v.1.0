import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard as CreditCardIcon,
  Layers,
  PlusCircle,
  Save,
  Store,
  Tag,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  EXPENSE_CATEGORIES,
  type CreditCard,
  type Currency,
  type ExpenseCategory,
} from '../types/finance';
import {
  TRANSACTION_TYPES,
  type LedgerStatus,
  type LedgerTransaction,
  type TransactionDirection,
  type TransactionType,
} from '../types/transaction';
import type { CreateTransactionInput } from '../services/TransactionService';
import {
  buildInstallmentSchedule,
  generateIdempotencyKey,
  getDefaultDirectionForType,
  validateTransactionForm,
} from '../utils/ledger';
import {
  formatConsumoCompactMoney,
  projectCardUtilizationAfterChangeMinor,
} from '../utils/consumosView';
import { fromMinorUnits, parseMoneyInputToMinor, toMinorUnits } from '../utils/calculations';
import {
  computeBillingPeriod,
  formatCurrency,
  formatPeriodLabel,
  formatShortDate,
  getTodayIso,
} from '../utils/finance';
import { getCategoryIconMeta, InlineCardBrandChip } from './consumos/CategoryVisuals';
import { ReceiptDropzone } from './consumos/ReceiptDropzone';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';

interface TransactionFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cards: CreditCard[];
  cardBalancesMinor?: Map<string, number>;
  defaultType?: TransactionType;
  defaultCardId?: string;
  onSubmitTransaction: (input: CreateTransactionInput) => Promise<{ id: string; duplicate: boolean }>;
}

const INSTALLMENT_PRESETS = [1, 3, 6, 12, 18, 24];

export function TransactionForm({
  open,
  onOpenChange,
  cards,
  cardBalancesMinor,
  defaultType = 'Compra',
  defaultCardId,
  onSubmitTransaction,
}: TransactionFormProps) {
  const [cardId, setCardId] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [merchant, setMerchant] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Alimentación');
  const [amountRaw, setAmountRaw] = useState('');
  const [type, setType] = useState<TransactionType>(defaultType);
  const [direction, setDirection] = useState<TransactionDirection>(
    getDefaultDirectionForType(defaultType),
  );
  const [status, setStatus] = useState<LedgerStatus>('Contabilizado');
  const [installmentsRaw, setInstallmentsRaw] = useState('1');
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

  useEffect(() => {
    if (!open) return;
    const initialCard =
      (defaultCardId && cardMap.get(defaultCardId)) ||
      cards.find((c) => c.status === 'Activa') ||
      cards[0];
    setCardId(initialCard?.id || '');
    setDate(getTodayIso());
    setMerchant('');
    setDescription('');
    setCategory(
      defaultType === 'Comisión' || defaultType === 'Interés' ? 'Servicios' : 'Alimentación',
    );
    setAmountRaw('');
    setType(defaultType);
    setDirection(getDefaultDirectionForType(defaultType));
    setStatus('Contabilizado');
    setInstallmentsRaw('1');
    setNotes('');
    setReceiptFile(null);
    setReceiptError(null);
    setIdempotencyKey(generateIdempotencyKey('tx'));
    setErrors({});
    setSaving(false);
  }, [open, defaultType, defaultCardId, cards, cardMap]);

  const supportsDirectionChoice = type === 'Ajuste bancario' || type === 'Reverso';
  const supportsInstallments = type === 'Compra' || type === 'Avance de efectivo';
  const isCredit = direction === 'credit';

  const previewPeriod =
    selectedCard && date ? computeBillingPeriod(date, selectedCard.cutoffDay) : '';

  const parsedAmountMinor = useMemo(() => parseMoneyInputToMinor(amountRaw), [amountRaw]);

  const liveImpact = useMemo(() => {
    if (!selectedCard) return null;
    const limitMinor =
      typeof selectedCard.creditLimitMinor === 'number'
        ? selectedCard.creditLimitMinor
        : toMinorUnits(selectedCard.creditLimit);
    const currentBal = cardBalancesMinor
      ? cardBalancesMinor.get(selectedCard.id) ?? 0
      : typeof selectedCard.openingBalanceMinor === 'number'
        ? selectedCard.openingBalanceMinor
        : toMinorUnits(selectedCard.openingBalance);
    const effectiveDelta =
      status === 'Contabilizado' && parsedAmountMinor && parsedAmountMinor > 0
        ? isCredit
          ? -parsedAmountMinor
          : parsedAmountMinor
        : 0;
    return projectCardUtilizationAfterChangeMinor({
      limitMinor,
      currentBalanceMinor: currentBal,
      deltaMinor: effectiveDelta,
    });
  }, [cardBalancesMinor, isCredit, parsedAmountMinor, selectedCard, status]);

  const previewSchedule = useMemo(() => {
    if (!supportsInstallments || !selectedCard || !parsedAmountMinor || parsedAmountMinor <= 0) {
      return [];
    }
    const instNum = Number(installmentsRaw);
    if (!Number.isInteger(instNum) || instNum <= 1 || instNum > 120) return [];
    const mockTx: LedgerTransaction = {
      id: 'preview',
      ownerId: '',
      cardId: selectedCard.id,
      date,
      billingPeriod: previewPeriod || date.slice(0, 7),
      merchant: '',
      description: '',
      category,
      amountMinor: parsedAmountMinor,
      currency,
      type,
      direction,
      status,
      installmentCount: instNum,
      installmentsPaid: 0,
      idempotencyKey: 'preview',
      notes: '',
      amountUnit: 'minor',
    };
    return buildInstallmentSchedule(mockTx, selectedCard);
  }, [
    category,
    currency,
    date,
    direction,
    installmentsRaw,
    parsedAmountMinor,
    previewPeriod,
    selectedCard,
    status,
    supportsInstallments,
    type,
  ]);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setDirection(getDefaultDirectionForType(nextType));
    if (nextType !== 'Compra' && nextType !== 'Avance de efectivo') {
      setInstallmentsRaw('1');
    }
    if (nextType === 'Interés' || nextType === 'Comisión') {
      setCategory('Servicios');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateTransactionForm({
      cardId,
      date,
      merchant,
      description,
      category,
      amountRaw,
      currency,
      type,
      status,
      installmentsRaw: supportsInstallments ? installmentsRaw : '1',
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

    const billingPeriod = selectedCard
      ? computeBillingPeriod(date, selectedCard.cutoffDay)
      : date.slice(0, 7);

    setSaving(true);
    try {
      const res = await onSubmitTransaction({
        cardId,
        date,
        billingPeriod,
        merchant: merchant.trim(),
        description: description.trim(),
        category,
        amountMinor: validation.amountMinor,
        currency,
        type,
        direction,
        status,
        installmentCount: supportsInstallments ? validation.installmentCount : 1,
        idempotencyKey,
        notes: notes.trim(),
        receiptFile: receiptFile ?? undefined,
      });
      if (res.duplicate) {
        toast.info('Este movimiento ya había sido registrado (operación idempotente protegida).');
      } else {
        toast.success(
          status === 'Pendiente'
            ? `Movimiento (${type}) registrado como Pendiente. No afecta el balance hasta confirmarlo.`
            : receiptFile
              ? `Movimiento (${type}) contabilizado con su factura adjunta.`
              : `Movimiento (${type}) contabilizado en el libro de movimientos.`,
        );
      }
      onOpenChange(false);
    } catch {
      toast.error('No se pudo registrar el movimiento. Puedes reintentar de forma segura.');
    } finally {
      setSaving(false);
    }
  };

  const ActiveCategoryIcon = getCategoryIconMeta(category).Icon;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] max-w-2xl flex-col overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15 [&>button]:hover:text-white">
        {/* Dynamic Gradient Header */}
        <div
          className={`relative shrink-0 px-5 py-4 sm:px-6 sm:py-4 text-white transition-colors ${
            isCredit
              ? 'bg-gradient-to-r from-[#065F46] via-[#0B7449] to-[#16A34A]'
              : 'bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC]'
          }`}
        >
          <div className="flex items-start justify-between gap-4 pr-8">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur-xs">
                {isCredit ? (
                  <ArrowDownLeft className="h-5 w-5" />
                ) : (
                  <PlusCircle className="h-5 w-5" />
                )}
              </span>
              <div>
                <DialogTitle className="text-lg font-bold tracking-tight text-white">
                  Nuevo Movimiento
                </DialogTitle>
                <DialogDescription className="text-xs text-white/80">
                  {isCredit
                    ? 'Abono, devolución o crédito que reduce el balance de la tarjeta.'
                    : 'Registra consumos, cargos, avances, comisiones o intereses con auditoría.'}
                </DialogDescription>
              </div>
            </div>
          </div>

          {/* Live Effect Ribbon */}
          {selectedCard && liveImpact && (
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/10 px-3.5 py-2 text-xs ring-1 ring-white/15">
              <div className="flex items-center gap-2">
                <InlineCardBrandChip brand={selectedCard.brand} />
                <span className="font-semibold text-white">
                  {selectedCard.name} ·••• {selectedCard.lastFour}
                </span>
              </div>
              <div className="flex items-center gap-3 font-mono tabular-nums">
                <span className="text-white/80">
                  Uso:{' '}
                  <strong className="text-white">
                    {Math.round(liveImpact.currentUtilizationPercent)}%
                  </strong>
                  {parsedAmountMinor && parsedAmountMinor > 0 && status === 'Contabilizado' && (
                    <>
                      {' '}
                      →{' '}
                      <strong
                        className={
                          liveImpact.exceedsLimit ? 'text-rose-200' : 'text-emerald-200'
                        }
                      >
                        {Math.round(liveImpact.projectedUtilizationPercent)}%
                      </strong>
                    </>
                  )}
                </span>
                <span className="hidden sm:inline text-white/50">|</span>
                <span className="hidden sm:inline text-white/85">
                  Disp:{' '}
                  <strong className="text-white">
                    {formatConsumoCompactMoney(liveImpact.projectedAvailableMinor, currency)}
                  </strong>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Form Body + Fixed Footer */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 flex-1 flex-col bg-[#F8FAFC]"
        >
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6 space-y-3.5">
          {/* Interactive Type Segmented Selector */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#0F2749]">
              Tipo de movimiento
            </span>
            <div className="flex flex-wrap gap-1.5">
              {TRANSACTION_TYPES.map((t) => {
                const active = type === t;
                const creditType = t === 'Devolución' || t === 'Reverso';
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleTypeChange(t)}
                    className={`rounded-xl px-2.5 py-1.5 text-[11.5px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? creditType
                          ? 'bg-[#16A34A] text-white shadow-xs'
                          : 'bg-[#1D63DC] text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-[#0F2749]'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
            {errors.type && <p className="text-xs text-rose-600">{errors.type}</p>}
          </div>

          {supportsDirectionChoice && (
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setDirection('charge')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  direction === 'charge'
                    ? 'bg-[#0F2749] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                Cargo (+ deuda)
              </button>
              <button
                type="button"
                onClick={() => setDirection('credit')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  direction === 'credit'
                    ? 'bg-[#16A34A] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ArrowDownLeft className="h-3.5 w-3.5" />
                Crédito (- deuda)
              </button>
            </div>
          )}

          {/* White Field Card */}
          <div className="grid grid-cols-1 gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:grid-cols-2">
            {/* Tarjeta */}
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="tx-card" className="block text-xs font-semibold text-[#0F2749]">
                Tarjeta <span className="text-rose-500">*</span>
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
                  id="tx-card"
                  value={cardId}
                  onChange={(e) => setCardId(e.target.value)}
                  className="h-11 w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/60 pr-9 pl-14 text-sm font-medium text-[#0F2749] transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.bank} (•••• {c.lastFour}) · {c.currency}
                      {c.status !== 'Activa' ? ` [${c.status}]` : ''}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-3 text-xs text-slate-400">
                  ▾
                </span>
              </div>
              {errors.cardId && <p className="text-xs text-rose-600">{errors.cardId}</p>}
            </div>

            {/* Fecha */}
            <div className="space-y-1.5">
              <label htmlFor="tx-date" className="block text-xs font-semibold text-[#0F2749]">
                Fecha <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Calendar className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#0F2749]/65" />
                <input
                  id="tx-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/60 pr-3 pl-9 text-sm text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              {previewPeriod && (
                <p className="text-[11px] text-slate-500">
                  Ciclo: <strong className="text-[#0F2749]">{formatPeriodLabel(previewPeriod)}</strong>
                </p>
              )}
              {errors.date && <p className="text-xs text-rose-600">{errors.date}</p>}
            </div>

            {/* Importe */}
            <div className="space-y-1.5">
              <label htmlFor="tx-amount" className="block text-xs font-semibold text-[#0F2749]">
                Importe ({currency}) <span className="text-rose-500">*</span>
              </label>
              <div className="flex h-10 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20">
                <span className="flex items-center border-r border-slate-200 bg-slate-100/90 px-3 font-mono text-xs font-bold text-[#0F2749]">
                  {currencyPrefix}
                </span>
                <input
                  id="tx-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amountRaw}
                  onChange={(e) => setAmountRaw(e.target.value)}
                  className="w-full bg-transparent px-3 font-mono text-sm font-semibold text-[#0F2749] tabular-nums placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              {errors.amount && <p className="text-xs text-rose-600">{errors.amount}</p>}
              {liveImpact?.exceedsLimit && status === 'Contabilizado' && !isCredit && (
                <p className="text-[11px] font-medium text-amber-700">
                  Este monto supera el límite disponible de la tarjeta.
                </p>
              )}
            </div>

            {/* Establecimiento */}
            <div className="space-y-1.5">
              <label htmlFor="tx-merchant" className="block text-xs font-semibold text-[#0F2749]">
                Establecimiento / Concepto <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Store className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#0F2749]/65" />
                <input
                  id="tx-merchant"
                  placeholder={
                    type === 'Interés'
                      ? 'Ej. Intereses del período'
                      : type === 'Comisión'
                        ? 'Ej. Comisión anual'
                        : 'Ej. Supermercado Nacional'
                  }
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/60 pr-3 pl-9 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              {errors.merchant && <p className="text-xs text-rose-600">{errors.merchant}</p>}
            </div>

            {/* Categoría */}
            <div className="space-y-1.5">
              <label htmlFor="tx-category" className="block text-xs font-semibold text-[#0F2749]">
                Categoría <span className="text-rose-500">*</span>
              </label>
              <div className="relative flex items-center">
                <ActiveCategoryIcon
                  className={`pointer-events-none absolute left-3 h-4 w-4 ${getCategoryIconMeta(category).colorClass}`}
                />
                <select
                  id="tx-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/60 pr-8 pl-9 text-sm font-medium text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-3 text-xs text-slate-400">
                  ▾
                </span>
              </div>
              {errors.category && <p className="text-xs text-rose-600">{errors.category}</p>}
            </div>

            {/* Descripción */}
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="tx-desc" className="block text-xs font-semibold text-[#0F2749]">
                Descripción <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Tag className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#0F2749]/60" />
                <input
                  id="tx-desc"
                  placeholder="Detalle claro para conciliación del estado de cuenta"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/60 pr-3 pl-9 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              {errors.description && <p className="text-xs text-rose-600">{errors.description}</p>}
            </div>

            {/* Estado Toggle */}
            <div className="space-y-1.5 sm:col-span-2">
              <span className="block text-xs font-semibold text-[#0F2749]">Estado inicial</span>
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
                  Contabilizado (afecta balance)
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

            {/* Dynamic Installments Section */}
            {supportsInstallments && (
              <div className="space-y-2 sm:col-span-2 rounded-xl border border-blue-100 bg-blue-50/45 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="tx-installments"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2749]"
                  >
                    <Layers className="h-3.5 w-3.5 text-[#1D63DC]" />
                    Plan de cuotas
                  </label>
                  <div className="flex flex-wrap items-center gap-1">
                    {INSTALLMENT_PRESETS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setInstallmentsRaw(String(n))}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                          Number(installmentsRaw) === n
                            ? 'bg-[#1D63DC] text-white'
                            : 'bg-white text-slate-600 hover:bg-blue-100'
                        }`}
                      >
                        {n === 1 ? 'Contado' : `${n}x`}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    id="tx-installments"
                    type="number"
                    min={1}
                    max={120}
                    step={1}
                    value={installmentsRaw}
                    onChange={(e) => setInstallmentsRaw(e.target.value)}
                    className="h-9 w-24 rounded-lg border border-slate-200 bg-white px-3 text-sm font-mono font-semibold text-[#0F2749] tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <p className="text-[11px] text-slate-600">
                    1 = pago único · &gt;1 = plan mensual sin duplicar deuda
                  </p>
                </div>
                {errors.installments && (
                  <p className="text-xs text-rose-600">{errors.installments}</p>
                )}

                {previewSchedule.length > 1 && (
                  <div className="mt-2 max-h-36 overflow-y-auto rounded-lg border border-blue-200/70 bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500">
                        <tr>
                          <th className="px-3 py-1.5">Cuota</th>
                          <th className="px-3 py-1.5">Período</th>
                          <th className="px-3 py-1.5">Vencimiento est.</th>
                          <th className="px-3 py-1.5 text-right">Monto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewSchedule.map((row) => (
                          <tr key={row.number}>
                            <td className="px-3 py-1.5 font-medium text-slate-700">
                              {row.number}/{row.totalInstallments}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-slate-600">{row.period}</td>
                            <td className="px-3 py-1.5 font-mono text-slate-600">
                              {formatShortDate(row.dueDate)}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono font-semibold text-[#0F2749] tabular-nums">
                              {formatCurrency(fromMinorUnits(row.amountMinor), currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Observaciones */}
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="tx-notes" className="block text-xs font-semibold text-[#0F2749]">
                Observaciones (opcional)
              </label>
              <textarea
                id="tx-notes"
                rows={2}
                placeholder="Referencia, comprobante o notas adicionales..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {errors.notes && <p className="text-xs text-rose-600">{errors.notes}</p>}
            </div>

            {/* Factura / Comprobante */}
            <div className="sm:col-span-2">
              <ReceiptDropzone
                id="tx-receipt"
                disabled={saving}
                file={receiptFile}
                onFileChange={setReceiptFile}
                error={receiptError}
                onErrorChange={setReceiptError}
              />
            </div>
          </div>
          </div>

          {/* Sticky Action Footer */}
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
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 disabled:opacity-60 cursor-pointer ${
                isCredit
                  ? 'bg-gradient-to-r from-[#16A34A] to-[#0B7449]'
                  : 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8]'
              }`}
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Guardando...' : 'Registrar movimiento'}</span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
