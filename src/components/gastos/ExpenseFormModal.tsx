import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard as CreditCardIcon,
  FileText,
  ReceiptText,
  Repeat,
  Save,
  ShieldCheck,
  Store,
  Tag,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../../context/AppContext';
import {
  CURRENCIES,
  EXPENSE_CATEGORIES,
  type Currency,
  type ExpenseCategory,
} from '../../types/finance';
import {
  EXPENSE_RECURRENCES,
  GENERAL_EXPENSE_STATUSES,
  GENERAL_PAYMENT_METHODS,
  type ExpenseRecurrence,
  type GeneralExpenseRecord,
  type GeneralExpenseStatus,
  type GeneralPaymentMethod,
} from '../../types/workspace';
import { fromMinorUnits, parseMoneyInputToMinor } from '../../utils/calculations';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import { computeBillingPeriod, generateSafeId, getTodayIso } from '../../utils/finance';
import { validateGeneralExpenseForm } from '../../utils/gastosView';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

interface ExpenseFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingExpense: GeneralExpenseRecord | null;
  defaultCurrency?: Currency;
  defaultPaymentMethod?: GeneralPaymentMethod;
  defaultRecurrence?: ExpenseRecurrence;
}

export function ExpenseFormModal({
  open,
  onOpenChange,
  editingExpense,
  defaultCurrency = 'DOP',
  defaultPaymentMethod = 'Efectivo',
  defaultRecurrence = 'Único',
}: ExpenseFormModalProps) {
  const { cards, budgets, generalExpenses, saveGeneralExpense, saveTransaction } = useApp();

  const [description, setDescription] = useState('');
  const [merchant, setMerchant] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Alimentación');
  const [amountRaw, setAmountRaw] = useState('');
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [date, setDate] = useState(getTodayIso());
  const [paymentMethod, setPaymentMethod] = useState<GeneralPaymentMethod>(defaultPaymentMethod);
  const [cardId, setCardId] = useState('');
  const [syncToCardLedger, setSyncToCardLedger] = useState(false);
  const [recurrence, setRecurrence] = useState<ExpenseRecurrence>(defaultRecurrence);
  const [status, setStatus] = useState<GeneralExpenseStatus>('Pagado');
  const [notes, setNotes] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateSafeId('gexp'));

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setIdempotencyKey(generateSafeId('gexp'));
    if (editingExpense) {
      setDescription(editingExpense.description);
      setMerchant(editingExpense.merchant);
      setCategory(editingExpense.category);
      setAmountRaw(fromMinorUnits(editingExpense.amountMinor).toFixed(2));
      setCurrency(editingExpense.currency);
      setDate(editingExpense.date);
      setPaymentMethod(editingExpense.paymentMethod);
      setCardId(editingExpense.cardId || '');
      setSyncToCardLedger(false);
      setRecurrence(editingExpense.recurrence);
      setStatus(editingExpense.status);
      setNotes(editingExpense.notes);
      setAttachmentName(editingExpense.attachmentName || '');
    } else {
      setDescription('');
      setMerchant('');
      setCategory('Alimentación');
      setAmountRaw('');
      setCurrency(defaultCurrency);
      setDate(getTodayIso());
      setPaymentMethod(defaultPaymentMethod);
      const activeMatchingCard =
        cards.find((c) => c.currency === defaultCurrency && c.status === 'Activa') || cards[0];
      setCardId(activeMatchingCard?.id || '');
      setSyncToCardLedger(defaultPaymentMethod === 'Tarjeta de Crédito');
      setRecurrence(defaultRecurrence);
      setStatus('Pagado');
      setNotes('');
      setAttachmentName('');
    }
  }, [cards, defaultCurrency, defaultPaymentMethod, defaultRecurrence, editingExpense, open]);

  const activeCards = useMemo(
    () => cards.filter((c) => c.status !== 'Cancelada'),
    [cards],
  );

  const selectedCard = useMemo(
    () => activeCards.find((c) => c.id === cardId),
    [activeCards, cardId],
  );

  const liveAmountMinor = useMemo(() => {
    const parsed = parseMoneyInputToMinor(amountRaw);
    return parsed !== null && parsed > 0 ? parsed : 0;
  }, [amountRaw]);

  const categoryBudgetPreview = useMemo(() => {
    const period = date.slice(0, 7);
    const matchingBudget = budgets.find(
      (b) => b.category === category && b.month === period && b.currency === currency,
    );
    if (!matchingBudget) return null;
    const limitMinor = Math.round(matchingBudget.limitAmount * 100);
    const existingSpentMinor = generalExpenses
      .filter(
        (g) =>
          g.id !== editingExpense?.id &&
          g.category === category &&
          g.currency === currency &&
          g.date.slice(0, 7) === period,
      )
      .reduce((sum, g) => sum + g.amountMinor, 0);
    const projectedMinor = existingSpentMinor + liveAmountMinor;
    const pct = limitMinor > 0 ? Math.round((projectedMinor / limitMinor) * 100) : 0;
    return { limitMinor, projectedMinor, pct };
  }, [budgets, category, currency, date, editingExpense?.id, generalExpenses, liveAmountMinor]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { errors: valErrors, amountMinor } = validateGeneralExpenseForm({
      description,
      merchant,
      category,
      amountRaw,
      currency,
      date,
      paymentMethod,
      cardId,
      recurrence,
      status,
      notes,
    });

    if (Object.keys(valErrors).length > 0 || amountMinor === null) {
      setErrors(valErrors);
      toast.error('Revisa los campos marcados antes de guardar.');
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      const res = await saveGeneralExpense(
        {
          id: editingExpense?.id,
          date,
          description,
          merchant,
          category,
          amountMinor,
          currency,
          paymentMethod,
          cardId: paymentMethod === 'Tarjeta de Crédito' ? cardId : undefined,
          recurrence,
          status,
          notes,
          attachmentName: attachmentName || undefined,
          idempotencyKey,
        },
        editingExpense,
      );

      if (res.duplicate) {
        toast.info('Este gasto ya había sido registrado.');
        onOpenChange(false);
        return;
      }

      if (
        !editingExpense &&
        paymentMethod === 'Tarjeta de Crédito' &&
        syncToCardLedger &&
        selectedCard
      ) {
        await saveTransaction({
          cardId: selectedCard.id,
          date,
          billingPeriod: computeBillingPeriod(date, selectedCard.cutoffDay),
          merchant: merchant.trim() || description.trim().slice(0, 40),
          description: description.trim(),
          category,
          amountMinor,
          currency: selectedCard.currency,
          type: 'Compra',
          direction: 'charge',
          status: status === 'Pagado' ? 'Contabilizado' : 'Pendiente',
          installmentCount: 1,
          notes: notes.trim() || 'Sincronizado desde Módulo de Gastos',
          idempotencyKey: `tx_sync_${res.id}`,
        });
      }

      toast.success(
        editingExpense
          ? 'Gasto actualizado correctamente.'
          : 'Gasto registrado correctamente.',
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el gasto.');
    } finally {
      setSaving(false);
    }
  };

  const currencyPrefix = currency === 'DOP' ? 'RD$' : 'US$';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl overflow-hidden border-slate-200/90 p-0 dark:border-slate-700">
        {/* Elegant Navy-to-Royal-Blue Header */}
        <div className="bg-gradient-to-r from-[#0A2558] via-[#1346A8] to-[#1D63DC] px-6 py-5 text-white">
          <div className="flex items-start justify-between gap-4 pr-8">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-xs">
                <ReceiptText className="h-5 w-5 text-white" />
              </div>
              <div>
                <DialogTitle className="text-lg font-extrabold tracking-tight text-white">
                  {editingExpense ? 'Editar Gasto' : 'Nuevo Gasto'}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-blue-100/90">
                  Registra un movimiento con su categoría, método de pago y control presupuestario.
                </DialogDescription>
              </div>
            </div>
            {liveAmountMinor > 0 && (
              <div className="hidden rounded-xl bg-white/15 px-3 py-1.5 text-right ring-1 ring-white/20 sm:block">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-100">
                  Monto
                </p>
                <p className="font-mono text-sm font-extrabold text-white tabular-nums">
                  {formatConsumoCompactMoney(liveAmountMinor, currency)}
                </p>
              </div>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[78vh] space-y-5 overflow-y-auto px-6 py-5">
          {/* Quick Category Pills */}
          <div>
            <label className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#0F2749] dark:text-slate-200">
              <Tag className="h-3.5 w-3.5 text-[#1D63DC]" />
              Categoría del gasto
            </label>
            <div className="flex flex-wrap gap-1.5">
              {EXPENSE_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'border-[#1D63DC] bg-[#1D63DC] text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:border-blue-300 hover:bg-blue-50/70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
            {errors.category && <p className="mt-1 text-xs text-rose-600">{errors.category}</p>}
          </div>

          {/* Description & Merchant */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="gasto-desc"
                className="mb-1.5 block text-xs font-bold text-[#0F2749] dark:text-slate-200"
              >
                Descripción *
              </label>
              <input
                id="gasto-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Compra supermercado o Pago internet"
                maxLength={160}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D63DC] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              {errors.description && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.description}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="gasto-merchant"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0F2749] dark:text-slate-200"
              >
                <Store className="h-3.5 w-3.5 text-slate-400" />
                Comercio o proveedor
              </label>
              <input
                id="gasto-merchant"
                type="text"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="Ej. Supermercado Nacional, Claro"
                maxLength={80}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D63DC] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              {errors.merchant && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.merchant}</p>
              )}
            </div>
          </div>

          {/* Amount, Currency, Date */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label
                htmlFor="gasto-amount"
                className="mb-1.5 block text-xs font-bold text-[#0F2749] dark:text-slate-200"
              >
                Monto *
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-bold text-slate-500">
                  {currencyPrefix}
                </span>
                <input
                  id="gasto-amount"
                  type="text"
                  inputMode="decimal"
                  value={amountRaw}
                  onChange={(e) => setAmountRaw(e.target.value)}
                  placeholder="0.00"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-11 font-mono text-sm font-bold text-[#0F2749] placeholder:text-slate-400 focus:border-[#1D63DC] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              {errors.amount && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.amount}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="gasto-currency"
                className="mb-1.5 block text-xs font-bold text-[#0F2749] dark:text-slate-200"
              >
                Moneda
              </label>
              <select
                id="gasto-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 focus:border-[#1D63DC] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {CURRENCIES.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur === 'DOP' ? 'DOP (RD$)' : 'USD (US$)'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="gasto-date"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0F2749] dark:text-slate-200"
              >
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                Fecha *
              </label>
              <input
                id="gasto-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#1D63DC] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              {errors.date && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.date}</p>
              )}
            </div>
          </div>

          {/* Payment Method, Recurrence, Status */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="gasto-method"
                className="mb-1.5 block text-xs font-bold text-[#0F2749] dark:text-slate-200"
              >
                Método de Pago
              </label>
              <select
                id="gasto-method"
                value={paymentMethod}
                onChange={(e) => {
                  const next = e.target.value as GeneralPaymentMethod;
                  setPaymentMethod(next);
                  if (next === 'Tarjeta de Crédito' && !cardId && activeCards[0]) {
                    setCardId(activeCards[0].id);
                  }
                }}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 focus:border-[#1D63DC] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {GENERAL_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="gasto-recurrence"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0F2749] dark:text-slate-200"
              >
                <Repeat className="h-3.5 w-3.5 text-slate-400" />
                Recurrencia
              </label>
              <select
                id="gasto-recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as ExpenseRecurrence)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 focus:border-[#1D63DC] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {EXPENSE_RECURRENCES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                Estado
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {GENERAL_EXPENSE_STATUSES.map((st) => {
                  const active = status === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatus(st)}
                      className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? st === 'Pagado'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {st === 'Pagado' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" />
                      )}
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Dynamic Card Picker when Credit Card is selected */}
          {paymentMethod === 'Tarjeta de Crédito' && (
            <div className="rounded-2xl border border-blue-200/90 bg-blue-50/70 p-4 dark:border-blue-800/60 dark:bg-blue-950/30">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                <div>
                  <label
                    htmlFor="gasto-card"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0F2749] dark:text-blue-200"
                  >
                    <CreditCardIcon className="h-3.5 w-3.5 text-[#1D63DC]" />
                    Tarjeta asociada *
                  </label>
                  <select
                    id="gasto-card"
                    value={cardId}
                    onChange={(e) => setCardId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-blue-200 bg-white px-3 text-sm font-semibold text-slate-800 focus:border-[#1D63DC] focus:outline-none dark:border-blue-800 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Selecciona una tarjeta...</option>
                    {activeCards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (•••• {c.lastFour}) · {c.currency}
                      </option>
                    ))}
                  </select>
                  {errors.cardId && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errors.cardId}</p>
                  )}
                </div>

                {!editingExpense && (
                  <label className="flex items-start gap-2.5 rounded-xl border border-blue-200/80 bg-white/80 p-2.5 text-xs text-slate-700 dark:border-blue-900 dark:bg-slate-900/80 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncToCardLedger}
                      onChange={(e) => setSyncToCardLedger(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1D63DC]"
                    />
                    <span>
                      <strong className="block font-semibold text-[#0F2749] dark:text-white">
                        Reflejar en Consumos de Tarjeta
                      </strong>
                      Sincroniza este cargo en el libro mayor de la tarjeta seleccionada.
                    </span>
                  </label>
                )}
              </div>
            </div>
          )}

          {/* Live Budget Preview for Selected Category */}
          {categoryBudgetPreview && (
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/60">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-600 dark:text-slate-300">
                  Presupuesto de {category} ({date.slice(0, 7)})
                </span>
                <span
                  className={
                    categoryBudgetPreview.pct > 100
                      ? 'font-bold text-rose-600 dark:text-rose-400'
                      : categoryBudgetPreview.pct >= 80
                        ? 'font-bold text-amber-600 dark:text-amber-400'
                        : 'font-bold text-emerald-600 dark:text-emerald-400'
                  }
                >
                  {formatConsumoCompactMoney(categoryBudgetPreview.projectedMinor, currency)} /{' '}
                  {formatConsumoCompactMoney(categoryBudgetPreview.limitMinor, currency)} (
                  {categoryBudgetPreview.pct}%)
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div
                  className={`h-full rounded-full transition-all ${
                    categoryBudgetPreview.pct > 100
                      ? 'bg-rose-500'
                      : categoryBudgetPreview.pct >= 80
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, categoryBudgetPreview.pct)}%` }}
                />
              </div>
            </div>
          )}

          {/* Notes & Optional Attachment Name */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="gasto-notes"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0F2749] dark:text-slate-200"
              >
                <FileText className="h-3.5 w-3.5 text-slate-400" />
                Notas adicionales
              </label>
              <input
                id="gasto-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Detalle opcional o referencia de recibo..."
                maxLength={400}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1D63DC] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="gasto-receipt"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0F2749] dark:text-slate-200"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                Referencia de comprobante (opcional)
              </label>
              <input
                id="gasto-receipt"
                type="text"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Ej. factura_dic_001.pdf"
                maxLength={160}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1D63DC] focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#1D6FF2] to-[#0E5CE0] px-5 text-xs font-bold text-white shadow-md shadow-blue-600/25 hover:from-[#1660DC] hover:to-[#0C4CC4] disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Guardando...' : editingExpense ? 'Guardar Cambios' : 'Registrar Gasto'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
