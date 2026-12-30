import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Calendar,
  FileText,
  Handshake,
  Landmark,
  Percent,
  Save,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../../context/AppContext';
import { CURRENCIES, type Currency } from '../../types/finance';
import {
  LOAN_CATEGORIES,
  LOAN_FREQUENCIES,
  LOAN_STATUSES,
  type LoanCategory,
  type LoanFrequency,
  type LoanRecord,
  type LoanStatus,
} from '../../types/loan';
import { fromMinorUnits, toMinorUnits } from '../../utils/calculations';
import { generateSafeId, getTodayIso } from '../../utils/finance';
import {
  advanceDueDateIso,
  calculatePeriodicInstallmentMinor,
  formatLoanCardAmount,
  validateLoanForm,
} from '../../utils/loansView';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

export interface LoanFormPreset {
  category?: LoanCategory;
  currency?: Currency;
  principalAmount?: string;
  annualInterestRate?: string;
  termMonths?: string;
  frequency?: LoanFrequency;
  installmentAmount?: string;
  name?: string;
  lender?: string;
}

interface LoanFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingLoan: LoanRecord | null;
  defaultCurrency?: Currency;
  preset?: LoanFormPreset | null;
}

export function LoanFormModal({
  open,
  onOpenChange,
  editingLoan,
  defaultCurrency = 'DOP',
  preset = null,
}: LoanFormModalProps) {
  const { saveLoan } = useApp();

  const [name, setName] = useState('');
  const [lender, setLender] = useState('');
  const [category, setCategory] = useState<LoanCategory>('Préstamo personal');
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [principalAmount, setPrincipalAmount] = useState('');
  const [remainingAmount, setRemainingAmount] = useState('');
  const [annualInterestRate, setAnnualInterestRate] = useState('14.0');
  const [termMonths, setTermMonths] = useState('12');
  const [frequency, setFrequency] = useState<LoanFrequency>('Mensual');
  const [installmentAmount, setInstallmentAmount] = useState('');
  const [autoInstallment, setAutoInstallment] = useState(true);
  const [installmentsPaid, setInstallmentsPaid] = useState('0');
  const [startDate, setStartDate] = useState(getTodayIso());
  const [nextDueDate, setNextDueDate] = useState(() =>
    advanceDueDateIso(getTodayIso(), 'Mensual'),
  );
  const [status, setStatus] = useState<LoanStatus>('Activo');
  const [notes, setNotes] = useState('');
  const [syncDisbursementToIncome, setSyncDisbursementToIncome] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateSafeId('loan'));

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setIdempotencyKey(generateSafeId('loan'));

    if (editingLoan) {
      setName(editingLoan.name);
      setLender(editingLoan.lender);
      setCategory(editingLoan.category);
      setCurrency(editingLoan.currency);
      setPrincipalAmount(fromMinorUnits(editingLoan.principalMinor).toFixed(2));
      setRemainingAmount(fromMinorUnits(editingLoan.remainingBalanceMinor).toFixed(2));
      setAnnualInterestRate(String(editingLoan.annualInterestRate));
      setTermMonths(String(editingLoan.termMonths));
      setFrequency(editingLoan.frequency);
      setInstallmentAmount(fromMinorUnits(editingLoan.installmentAmountMinor).toFixed(2));
      setAutoInstallment(false);
      setInstallmentsPaid(String(editingLoan.installmentsPaid));
      setStartDate(editingLoan.startDate);
      setNextDueDate(editingLoan.nextDueDate);
      setStatus(editingLoan.status);
      setNotes(editingLoan.notes);
      setSyncDisbursementToIncome(false);
    } else {
      const today = getTodayIso();
      const freq = preset?.frequency ?? 'Mensual';
      setName(preset?.name ?? '');
      setLender(preset?.lender ?? '');
      setCategory(preset?.category ?? 'Préstamo personal');
      setCurrency(preset?.currency ?? defaultCurrency);
      setPrincipalAmount(preset?.principalAmount ?? '');
      setRemainingAmount(preset?.principalAmount ?? '');
      setAnnualInterestRate(preset?.annualInterestRate ?? '14.0');
      setTermMonths(preset?.termMonths ?? '12');
      setFrequency(freq);
      setInstallmentAmount(preset?.installmentAmount ?? '');
      setAutoInstallment(!preset?.installmentAmount);
      setInstallmentsPaid('0');
      setStartDate(today);
      setNextDueDate(advanceDueDateIso(today, freq));
      setStatus('Activo');
      setNotes('');
      setSyncDisbursementToIncome(false);
    }
  }, [defaultCurrency, editingLoan, open, preset]);

  const estimatedInstallmentMinor = useMemo(() => {
    const p = Number(principalAmount);
    const rate = Number(annualInterestRate || 0);
    const term = Math.max(1, Math.round(Number(termMonths || 1)));
    if (!Number.isFinite(p) || p <= 0) return 0;
    return calculatePeriodicInstallmentMinor({
      principalMinor: toMinorUnits(p),
      annualInterestRate: Number.isFinite(rate) ? rate : 0,
      termCount: term,
      frequency,
    });
  }, [annualInterestRate, frequency, principalAmount, termMonths]);

  useEffect(() => {
    if (!open || !autoInstallment) return;
    if (estimatedInstallmentMinor > 0) {
      setInstallmentAmount(fromMinorUnits(estimatedInstallmentMinor).toFixed(2));
    } else {
      setInstallmentAmount('');
    }
  }, [autoInstallment, estimatedInstallmentMinor, open]);

  const handlePrincipalChange = (val: string) => {
    const prevPrincipal = principalAmount;
    setPrincipalAmount(val);
    if (!editingLoan && (remainingAmount === '' || remainingAmount === prevPrincipal)) {
      setRemainingAmount(val);
    }
  };

  const handleFrequencyChange = (nextFreq: LoanFrequency) => {
    setFrequency(nextFreq);
    if (!editingLoan && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      setNextDueDate(advanceDueDateIso(startDate, nextFreq));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateLoanForm({
      name,
      lender,
      category,
      currency,
      principalAmount,
      remainingAmount,
      annualInterestRate,
      termMonths,
      installmentAmount,
      installmentsPaid,
      startDate,
      nextDueDate,
      frequency,
      status,
      notes,
    });

    if (
      !validation.valid ||
      validation.principalMinor === undefined ||
      validation.remainingBalanceMinor === undefined ||
      validation.installmentAmountMinor === undefined
    ) {
      setFormError(validation.error || 'Verifica los campos del formulario.');
      return;
    }

    setFormError(null);
    setSaving(true);
    try {
      const res = await saveLoan(
        {
          id: editingLoan?.id,
          name,
          lender,
          category,
          currency,
          principalMinor: validation.principalMinor,
          remainingBalanceMinor: validation.remainingBalanceMinor,
          annualInterestRate: validation.annualInterestRate ?? 0,
          installmentAmountMinor: validation.installmentAmountMinor,
          termMonths: validation.termMonths ?? 1,
          installmentsPaid: validation.installmentsPaid ?? 0,
          startDate,
          nextDueDate,
          frequency,
          status,
          notes,
          idempotencyKey,
        },
        editingLoan,
        { syncDisbursementToIncome },
      );

      if (res.duplicate) {
        toast.info('Este préstamo o deuda ya fue registrado.');
      } else {
        toast.success(
          editingLoan
            ? 'Préstamo o deuda actualizado correctamente.'
            : syncDisbursementToIncome
              ? 'Préstamo registrado y desembolso reflejado en Ingresos.'
              : 'Préstamo o deuda registrado correctamente.',
        );
      }
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo guardar el registro.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] max-w-2xl flex-col overflow-hidden border-slate-200/90 p-0 shadow-2xl dark:border-slate-700 sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
        <div className="shrink-0 bg-gradient-to-r from-[#0A2558] via-[#1346A8] to-[#1D63DC] px-6 py-4 text-white">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
              <Handshake className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-extrabold tracking-tight text-white">
                {editingLoan ? 'Editar Préstamo o Deuda' : 'Nuevo Préstamo o Deuda'}
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100/90">
                Configura capital, tasa, cuotas y vencimiento para cálculo automático de amortización y alertas.
              </DialogDescription>
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#F8FAFC] p-5 space-y-4 dark:bg-slate-950 sm:p-6"
        >
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
              {formError}
            </div>
          )}

          {/* Category + Currency */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="loan-category" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                Categoría *
              </label>
              <select
                id="loan-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as LoanCategory)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0F2749] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {LOAN_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="loan-currency" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                Moneda *
              </label>
              <select
                id="loan-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0F2749] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Description + Lender */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="loan-name" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                Descripción / Concepto *
              </label>
              <input
                id="loan-name"
                type="text"
                required
                maxLength={80}
                placeholder="Ej. Préstamo Personal, Financiamiento Auto"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F2749] placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="loan-lender" className="flex items-center gap-1 text-xs font-bold text-[#0F2749] dark:text-slate-200">
                <Landmark className="h-3.5 w-3.5 text-[#1D63DC]" />
                <span>Institución / Acreedor *</span>
              </label>
              <input
                id="loan-lender"
                type="text"
                required
                maxLength={80}
                placeholder="Ej. Banco Popular, Juan Pérez, Tienda X"
                value={lender}
                onChange={(e) => setLender(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F2749] placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Capital, Balance, Interest, Term */}
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label htmlFor="loan-principal" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                Monto Original *
              </label>
              <input
                id="loan-principal"
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="50000.00"
                value={principalAmount}
                onChange={(e) => handlePrincipalChange(e.target.value)}
                className="h-9.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-mono text-sm font-semibold text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="loan-remaining" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                Saldo Actual *
              </label>
              <input
                id="loan-remaining"
                type="number"
                step="0.01"
                min="0"
                required
                placeholder="32000.00"
                value={remainingAmount}
                onChange={(e) => setRemainingAmount(e.target.value)}
                className="h-9.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-mono text-sm font-semibold text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="loan-rate" className="flex items-center gap-1 text-xs font-bold text-[#0F2749] dark:text-slate-200">
                <Percent className="h-3 w-3 text-[#1D63DC]" />
                <span>Tasa Anual (%)</span>
              </label>
              <input
                id="loan-rate"
                type="number"
                step="0.01"
                min="0"
                max="200"
                placeholder="14.0"
                value={annualInterestRate}
                onChange={(e) => setAnnualInterestRate(e.target.value)}
                className="h-9.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-mono text-sm font-semibold text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="loan-term" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                Plazo (cuotas) *
              </label>
              <input
                id="loan-term"
                type="number"
                min="1"
                max="360"
                required
                value={termMonths}
                onChange={(e) => setTermMonths(e.target.value)}
                className="h-9.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-mono text-sm font-semibold text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Frequency, Installment, Paid Count */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label htmlFor="loan-freq" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                Frecuencia de pago
              </label>
              <select
                id="loan-freq"
                value={frequency}
                onChange={(e) => handleFrequencyChange(e.target.value as LoanFrequency)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0F2749] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {LOAN_FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="loan-installment" className="text-xs font-bold text-[#0F2749] dark:text-slate-200">
                  Cuota periódica *
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setAutoInstallment(true);
                    if (estimatedInstallmentMinor > 0) {
                      setInstallmentAmount(fromMinorUnits(estimatedInstallmentMinor).toFixed(2));
                    }
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1D63DC] hover:underline cursor-pointer"
                >
                  <Calculator className="h-3 w-3" />
                  Calcular
                </button>
              </div>
              <input
                id="loan-installment"
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="5000.00"
                value={installmentAmount}
                onChange={(e) => {
                  setAutoInstallment(false);
                  setInstallmentAmount(e.target.value);
                }}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm font-semibold text-[#0F2749] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              {estimatedInstallmentMinor > 0 && (
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  Sugerida ({frequency}): {formatLoanCardAmount(estimatedInstallmentMinor, currency)}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="loan-paid-count" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                Cuotas pagadas
              </label>
              <input
                id="loan-paid-count"
                type="number"
                min="0"
                max={Number(termMonths || 360)}
                value={installmentsPaid}
                onChange={(e) => setInstallmentsPaid(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm font-semibold text-[#0F2749] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Dates + Status */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label htmlFor="loan-start" className="flex items-center gap-1 text-xs font-bold text-[#0F2749] dark:text-slate-200">
                <Calendar className="h-3.5 w-3.5 text-[#1D63DC]" />
                <span>Fecha de inicio *</span>
              </label>
              <input
                id="loan-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F2749] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="loan-due" className="flex items-center gap-1 text-xs font-bold text-[#0F2749] dark:text-slate-200">
                <Calendar className="h-3.5 w-3.5 text-rose-500" />
                <span>Próximo vencimiento *</span>
              </label>
              <input
                id="loan-due"
                type="date"
                required
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F2749] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="loan-status" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                Estado
              </label>
              <select
                id="loan-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as LoanStatus)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0F2749] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {LOAN_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Optional Income Sync on New Loan */}
          {!editingLoan && (
            <label className="flex items-start gap-2.5 rounded-xl border border-blue-200/80 bg-blue-50/70 px-3.5 py-2.5 text-xs dark:border-blue-900/60 dark:bg-blue-950/30 cursor-pointer">
              <input
                type="checkbox"
                checked={syncDisbursementToIncome}
                onChange={(e) => setSyncDisbursementToIncome(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1D63DC]"
              />
              <div>
                <p className="flex items-center gap-1.5 font-bold text-[#0F2749] dark:text-blue-200">
                  <TrendingUp className="h-3.5 w-3.5 text-[#1D63DC]" />
                  <span>Registrar desembolso recibido en Ingresos</span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                  Crea automáticamente un movimiento de ingreso recibido por el monto original sin duplicados.
                </p>
              </div>
            </label>
          )}

          {/* Notes */}
          <div className="space-y-1">
            <label htmlFor="loan-notes" className="flex items-center gap-1 text-xs font-bold text-[#0F2749] dark:text-slate-200">
              <FileText className="h-3.5 w-3.5 text-slate-500" />
              <span>Notas adicionales</span>
            </label>
            <textarea
              id="loan-notes"
              rows={2}
              maxLength={400}
              placeholder="Condiciones de pago, penalidad por abono anticipado, garantías, etc."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F2749] placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/80 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-5 text-xs font-bold text-white shadow-sm hover:brightness-105 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Guardando...' : editingLoan ? 'Guardar Cambios' : 'Guardar Préstamo'}</span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
