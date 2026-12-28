import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PieChart as PieChartIcon,
  Save,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../../context/AppContext';
import {
  CURRENCIES,
  EXPENSE_CATEGORIES,
  type Currency,
  type ExpenseCategory,
  type MonthlyBudget,
} from '../../types/finance';
import { fromMinorUnits } from '../../utils/calculations';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import { formatPeriodLabel, generateSafeId } from '../../utils/finance';
import {
  computeCategorySpentMinorForMonth,
  formatBudgetShortPeriod,
  validateBudgetFormInput,
} from '../../utils/presupuestosView';
import { getCategoryIconMeta } from '../consumos/CategoryVisuals';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

interface BudgetFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingBudget?: MonthlyBudget | null;
  defaultCurrency: Currency;
  defaultMonth: string;
  onSwitchToEdit?: (budget: MonthlyBudget) => void;
}

export function BudgetFormModal({
  open,
  onOpenChange,
  editingBudget,
  defaultCurrency,
  defaultMonth,
  onSwitchToEdit,
}: BudgetFormModalProps) {
  const { budgets, expenses, saveBudget } = useApp();

  const [category, setCategory] = useState<ExpenseCategory>('Alimentación');
  const [month, setMonth] = useState(defaultMonth);
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [limitRaw, setLimitRaw] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editingBudget) {
      setCategory(editingBudget.category);
      setMonth(editingBudget.month);
      setCurrency(editingBudget.currency);
      setLimitRaw(String(editingBudget.limitAmount));
    } else {
      setCategory('Alimentación');
      setMonth(defaultMonth);
      setCurrency(defaultCurrency);
      setLimitRaw('');
    }
  }, [defaultCurrency, defaultMonth, editingBudget, open]);

  const currencyPrefix = currency === 'DOP' ? 'RD$' : 'US$';

  const currentSpentMinor = useMemo(
    () =>
      computeCategorySpentMinorForMonth({
        expenses,
        category,
        currency,
        month,
      }),
    [category, currency, expenses, month],
  );

  const liveValidation = useMemo(
    () => validateBudgetFormInput({ category, month, currency, limitRaw }),
    [category, currency, limitRaw, month],
  );

  const liveLimitMinor = liveValidation.limitMinor && liveValidation.limitMinor > 0
    ? liveValidation.limitMinor
    : 0;
  const liveRemainingMinor = liveLimitMinor > 0 ? liveLimitMinor - currentSpentMinor : 0;
  const livePercent = liveLimitMinor > 0 ? Math.round((currentSpentMinor / liveLimitMinor) * 100) : 0;
  const liveAlert: 'ok' | 'warning80' | 'critical100' =
    liveLimitMinor > 0 && livePercent >= 100
      ? 'critical100'
      : liveLimitMinor > 0 && livePercent >= 80
        ? 'warning80'
        : 'ok';

  const duplicateBudget = useMemo(
    () =>
      budgets.find(
        (b) =>
          b.id !== editingBudget?.id &&
          b.category === category &&
          b.month === month &&
          b.currency === currency,
      ) ?? null,
    [budgets, category, currency, editingBudget?.id, month],
  );

  const { Icon: CatIcon } = getCategoryIconMeta(category);

  const handleQuickFill = (multiplier: number) => {
    if (currentSpentMinor <= 0) return;
    const targetMinor = Math.ceil((currentSpentMinor * multiplier) / 100) * 100;
    setLimitRaw(fromMinorUnits(targetMinor).toFixed(2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Object.keys(liveValidation.errors).length > 0 || liveValidation.limitMinor === null) {
      setErrors(liveValidation.errors);
      toast.error('Revisa los campos marcados antes de guardar.');
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await saveBudget(
        {
          id: editingBudget?.id || duplicateBudget?.id || generateSafeId('bud'),
          category,
          month,
          currency,
          limitAmount: fromMinorUnits(liveValidation.limitMinor),
        },
        Boolean(editingBudget || duplicateBudget),
      );
      toast.success(
        editingBudget || duplicateBudget
          ? 'Presupuesto actualizado correctamente.'
          : 'Presupuesto creado con alertas automáticas al 80% y 100%.',
      );
      onOpenChange(false);
    } catch {
      toast.error('No se pudo guardar el presupuesto.');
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
              <PieChartIcon className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-bold tracking-tight text-white">
                {editingBudget ? 'Editar Presupuesto' : 'Nuevo Presupuesto'}
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100/90">
                Define tu límite mensual y recibe alertas automáticas al 80% y 100%.
              </DialogDescription>
            </div>
          </div>

          {/* Dynamic Live Preview Card */}
          <div className="mt-3.5 rounded-xl bg-white/10 p-3 ring-1 ring-white/15">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/20 text-white">
                  <CatIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">{category}</p>
                  <p className="text-[11px] text-blue-100/85">
                    {formatBudgetShortPeriod(month)} · {currency}
                  </p>
                </div>
              </div>

              {liveLimitMinor > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                    liveAlert === 'critical100'
                      ? 'bg-rose-500/30 text-rose-100 ring-rose-300/40'
                      : liveAlert === 'warning80'
                        ? 'bg-amber-500/30 text-amber-100 ring-amber-300/40'
                        : 'bg-emerald-500/25 text-emerald-100 ring-emerald-300/40'
                  }`}
                >
                  {liveAlert === 'critical100' ? (
                    <>
                      <XCircle className="h-3 w-3" />
                      Excedido ({livePercent}%)
                    </>
                  ) : liveAlert === 'warning80' ? (
                    <>
                      <AlertTriangle className="h-3 w-3" />
                      Alerta ({livePercent}%)
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      En rango ({livePercent}%)
                    </>
                  )}
                </span>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[10.5px] font-medium uppercase tracking-wide text-blue-100/80">
                  Límite mensual
                </p>
                <p className="font-mono text-2xl font-extrabold leading-tight text-white tabular-nums">
                  {formatConsumoCompactMoney(liveLimitMinor, currency)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-blue-100">
                <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 font-mono tabular-nums">
                  Gastado: {formatConsumoCompactMoney(currentSpentMinor, currency)}
                </span>
                {liveLimitMinor > 0 && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono tabular-nums ${
                      liveRemainingMinor < 0
                        ? 'bg-rose-500/30 text-rose-100'
                        : 'bg-emerald-500/25 text-emerald-100'
                    }`}
                  >
                    Resta: {formatConsumoCompactMoney(liveRemainingMinor, currency)}
                  </span>
                )}
              </div>
            </div>

            {liveLimitMinor > 0 && (
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    liveAlert === 'critical100'
                      ? 'bg-rose-400'
                      : liveAlert === 'warning80'
                        ? 'bg-amber-300'
                        : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, livePercent))}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Scrollable Body + Sticky Footer */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 flex-1 flex-col bg-[#F8FAFC]"
        >
          <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-4 sm:px-6">
            {duplicateBudget && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <span className="flex items-center gap-1.5 font-medium">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  Ya existe un presupuesto de <strong>{category}</strong> en{' '}
                  {formatPeriodLabel(month)} ({formatConsumoCompactMoney(Math.round(duplicateBudget.limitAmount * 100), currency)}).
                </span>
                {onSwitchToEdit && (
                  <button
                    type="button"
                    onClick={() => onSwitchToEdit(duplicateBudget)}
                    className="font-bold text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    Editar existente
                  </button>
                )}
              </div>
            )}

            {/* Section 1: Category Selector */}
            <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <span className="block text-xs font-semibold text-[#0F2749]">
                Categoría de gasto <span className="text-rose-500">*</span>
              </span>
              <div className="flex flex-wrap gap-2">
                {EXPENSE_CATEGORIES.map((cat) => {
                  const meta = getCategoryIconMeta(cat);
                  const ItemIcon = meta.Icon;
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? 'border-[#1D63DC] bg-[#EBF2FE] text-[#1D4ED8] ring-2 ring-blue-500/20'
                          : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-white'
                      }`}
                    >
                      <ItemIcon
                        className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#1D63DC]' : meta.colorClass}`}
                      />
                      <span>{cat}</span>
                    </button>
                  );
                })}
              </div>
              {errors.category && <p className="text-[11px] text-rose-600">{errors.category}</p>}
            </div>

            {/* Section 2: Month, Currency & Monthly Limit */}
            <div className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="bud-month" className="block text-xs font-semibold text-[#0F2749]">
                    Mes <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="bud-month"
                    type="month"
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 text-sm font-medium text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {errors.month && <p className="text-[11px] text-rose-600">{errors.month}</p>}
                </div>

                <div className="space-y-1">
                  <span className="block text-xs font-semibold text-[#0F2749]">Moneda</span>
                  <div className="grid h-10 grid-cols-2 gap-1 rounded-xl border border-slate-200/90 bg-slate-50/80 p-1">
                    {CURRENCIES.map((cur) => (
                      <button
                        key={cur}
                        type="button"
                        onClick={() => setCurrency(cur)}
                        className={`rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          currency === cur
                            ? 'bg-[#0F2749] text-white shadow-2xs'
                            : 'text-slate-600 hover:text-[#0F2749]'
                        }`}
                      >
                        {cur}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="bud-limit" className="block text-xs font-semibold text-[#0F2749]">
                  Presupuesto mensual ({currency}) <span className="text-rose-500">*</span>
                </label>
                <div className="flex h-10 overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50/60 focus-within:border-[#1D63DC] focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20">
                  <span className="flex items-center border-r border-slate-200 bg-[#0F2749] px-3 font-mono text-xs font-bold text-white">
                    {currencyPrefix}
                  </span>
                  <input
                    id="bud-limit"
                    type="text"
                    inputMode="decimal"
                    placeholder="15000.00"
                    value={limitRaw}
                    onChange={(e) => setLimitRaw(e.target.value)}
                    className="w-full min-w-0 bg-transparent px-3 font-mono text-base font-extrabold text-[#0F2749] tabular-nums placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
                {currentSpentMinor > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => handleQuickFill(1)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#EBF2FE] px-2.5 py-1 text-[11px] font-bold text-[#1D4ED8] hover:bg-blue-100 cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      Gasto actual ({formatConsumoCompactMoney(currentSpentMinor, currency)})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickFill(1.2)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-bold text-[#15803D] hover:bg-emerald-100 cursor-pointer"
                    >
                      +20% holgura ({formatConsumoCompactMoney(Math.ceil((currentSpentMinor * 1.2) / 100) * 100, currency)})
                    </button>
                  </div>
                )}
                {errors.limitAmount && (
                  <p className="text-[11px] text-rose-600">{errors.limitAmount}</p>
                )}
              </div>
            </div>

            {/* Alert Threshold Note */}
            <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-[#EBF2FE]/70 px-3.5 py-2.5 text-xs text-[#0F2749]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1D63DC]" />
              <span>
                Las alertas automáticas se activan al alcanzar el <strong>80%</strong> (preventiva) y el{' '}
                <strong>100%</strong> (presupuesto excedido) según tus consumos contabilizados del mes.
              </span>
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
              disabled={saving}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-6 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>
                {saving
                  ? 'Guardando...'
                  : editingBudget || duplicateBudget
                    ? 'Guardar cambios'
                    : 'Crear presupuesto'}
              </span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
