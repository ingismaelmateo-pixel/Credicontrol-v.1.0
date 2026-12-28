import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  CreditCard as CreditCardIcon,
  FileText,
  FileUp,
  Info,
  Paperclip,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { CreditCard } from '../types/finance';
import type { ReconciliationStatus, StatementRecord } from '../types/statement';
import type { SaveStatementInput } from '../services/StatementService';
import { fromMinorUnits, parseMoneyInputToMinor } from '../utils/calculations';
import { formatPeriodLabel } from '../utils/finance';
import { formatConsumoCompactMoney } from '../utils/consumosView';
import { formatFileSizeCompact, formatSignedCompactMoney } from '../utils/estadosCuentaView';
import { resolveEffectiveCycleDates, validatePdfFile, validateStatementForm } from '../utils/statements';
import { InlineCardBrandChip } from './consumos/CategoryVisuals';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';

interface StatementFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cards: CreditCard[];
  existing: StatementRecord | null;
  allStatements: StatementRecord[];
  defaultCardId: string;
  defaultPeriod: string;
  suggestedPreviousMinor: number;
  suggestedPurchasesMinor: number;
  suggestedPaymentsMinor: number;
  suggestedCreditsMinor: number;
  suggestedInterestMinor: number;
  suggestedFeesMinor: number;
  suggestedBalanceAtCutoffMinor: number;
  onSave: (
    input: SaveStatementInput,
    existing: StatementRecord | null,
    reason: string,
    pdfFile: File | null,
  ) => Promise<void>;
}

function minorToInputString(minor: number | null | undefined): string {
  if (minor === null || minor === undefined) return '';
  return fromMinorUnits(minor).toFixed(2);
}

function parseOrZeroMinor(raw: string): number {
  const parsed = parseMoneyInputToMinor(raw);
  return parsed !== null && Number.isFinite(parsed) ? parsed : 0;
}

export function StatementFormModal({
  open,
  onOpenChange,
  cards,
  existing,
  allStatements,
  defaultCardId,
  defaultPeriod,
  suggestedPreviousMinor,
  suggestedPurchasesMinor,
  suggestedPaymentsMinor,
  suggestedCreditsMinor,
  suggestedInterestMinor,
  suggestedFeesMinor,
  suggestedBalanceAtCutoffMinor,
  onSave,
}: StatementFormModalProps) {
  const [cardId, setCardId] = useState(defaultCardId);
  const [period, setPeriod] = useState(defaultPeriod);
  const [cycleStartDate, setCycleStartDate] = useState('');
  const [cutoffDate, setCutoffDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [datesConfirmedFromBank, setDatesConfirmedFromBank] = useState(false);

  const [previousBalance, setPreviousBalance] = useState('');
  const [bankPurchases, setBankPurchases] = useState('');
  const [bankPayments, setBankPayments] = useState('');
  const [bankCredits, setBankCredits] = useState('');
  const [bankInterest, setBankInterest] = useState('');
  const [bankFees, setBankFees] = useState('');
  const [bankBalanceAtCutoff, setBankBalanceAtCutoff] = useState('');
  const [minimumPayment, setMinimumPayment] = useState('');
  const [fullPaymentToAvoidInterest, setFullPaymentToAvoidInterest] = useState('');
  const [reconciliationStatus, setReconciliationStatus] = useState<ReconciliationStatus>('pending');
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const selectedCard = cards.find((c) => c.id === cardId) || cards[0] || null;
  const currency = existing?.currency ?? selectedCard?.currency ?? 'DOP';
  const currencyPrefix = currency === 'DOP' ? 'RD$' : 'US$';

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setPdfFile(null);
    setPdfError(null);
    setReason('');

    if (existing) {
      setCardId(existing.cardId);
      setPeriod(existing.period);
      setCycleStartDate(existing.cycleStartDate);
      setCutoffDate(existing.cutoffDate);
      setDueDate(existing.dueDate);
      setDatesConfirmedFromBank(existing.datesConfirmedFromBank);
      setPreviousBalance(minorToInputString(existing.previousBalanceMinor));
      setBankPurchases(minorToInputString(existing.bankPurchasesMinor));
      setBankPayments(minorToInputString(existing.bankPaymentsMinor));
      setBankCredits(minorToInputString(existing.bankCreditsMinor));
      setBankInterest(minorToInputString(existing.bankInterestMinor));
      setBankFees(minorToInputString(existing.bankFeesMinor));
      setBankBalanceAtCutoff(minorToInputString(existing.bankBalanceAtCutoffMinor));
      setMinimumPayment(minorToInputString(existing.minimumPaymentMinor));
      setFullPaymentToAvoidInterest(minorToInputString(existing.fullPaymentToAvoidInterestMinor));
      setReconciliationStatus(existing.reconciliationStatus);
      setNotes(existing.notes);
      return;
    }

    const card = cards.find((c) => c.id === defaultCardId) || cards[0];
    setCardId(card?.id || '');
    setPeriod(defaultPeriod);
    if (card) {
      const resolved = resolveEffectiveCycleDates(card, defaultPeriod, allStatements);
      setCycleStartDate(resolved.cycleStartDate);
      setCutoffDate(resolved.cutoffDate);
      setDueDate(resolved.dueDate);
      setDatesConfirmedFromBank(resolved.isOfficialCycleDates);
    }
    setPreviousBalance(minorToInputString(suggestedPreviousMinor));
    setBankPurchases(minorToInputString(suggestedPurchasesMinor));
    setBankPayments(minorToInputString(suggestedPaymentsMinor));
    setBankCredits(minorToInputString(suggestedCreditsMinor));
    setBankInterest(minorToInputString(suggestedInterestMinor));
    setBankFees(minorToInputString(suggestedFeesMinor));
    setBankBalanceAtCutoff(minorToInputString(suggestedBalanceAtCutoffMinor));
    setMinimumPayment('');
    setFullPaymentToAvoidInterest('');
    setReconciliationStatus('pending');
    setNotes('');
  }, [
    allStatements,
    cards,
    defaultCardId,
    defaultPeriod,
    existing,
    open,
    suggestedBalanceAtCutoffMinor,
    suggestedCreditsMinor,
    suggestedFeesMinor,
    suggestedInterestMinor,
    suggestedPaymentsMinor,
    suggestedPreviousMinor,
    suggestedPurchasesMinor,
  ]);

  // Live equation & reconciliation diff
  const liveComputedFormulaMinor = useMemo(() => {
    return (
      parseOrZeroMinor(previousBalance) +
      parseOrZeroMinor(bankPurchases) +
      parseOrZeroMinor(bankInterest) +
      parseOrZeroMinor(bankFees) -
      parseOrZeroMinor(bankCredits) -
      parseOrZeroMinor(bankPayments)
    );
  }, [bankCredits, bankFees, bankInterest, bankPayments, bankPurchases, previousBalance]);

  const enteredBankBalanceMinor = useMemo(
    () => parseMoneyInputToMinor(bankBalanceAtCutoff),
    [bankBalanceAtCutoff],
  );

  const liveDiffVsSystemMinor = useMemo(() => {
    if (enteredBankBalanceMinor === null) return null;
    return enteredBankBalanceMinor - suggestedBalanceAtCutoffMinor;
  }, [enteredBankBalanceMinor, suggestedBalanceAtCutoffMinor]);

  const handleCardOrPeriodChange = (nextCardId: string, nextPeriod: string) => {
    setCardId(nextCardId);
    setPeriod(nextPeriod);
    if (existing) return;
    const card = cards.find((c) => c.id === nextCardId);
    if (card && /^\d{4}-\d{2}$/.test(nextPeriod)) {
      const resolved = resolveEffectiveCycleDates(card, nextPeriod, allStatements);
      setCycleStartDate(resolved.cycleStartDate);
      setCutoffDate(resolved.cutoffDate);
      setDueDate(resolved.dueDate);
      setDatesConfirmedFromBank(resolved.isOfficialCycleDates);
    }
  };

  const applySystemSuggestions = () => {
    setPreviousBalance(minorToInputString(suggestedPreviousMinor));
    setBankPurchases(minorToInputString(suggestedPurchasesMinor));
    setBankPayments(minorToInputString(suggestedPaymentsMinor));
    setBankCredits(minorToInputString(suggestedCreditsMinor));
    setBankInterest(minorToInputString(suggestedInterestMinor));
    setBankFees(minorToInputString(suggestedFeesMinor));
    setBankBalanceAtCutoff(minorToInputString(suggestedBalanceAtCutoffMinor));
    toast.info('Totales completados con los registros actuales del sistema.');
  };

  const applyFormulaSum = () => {
    setBankBalanceAtCutoff(fromMinorUnits(Math.max(0, liveComputedFormulaMinor)).toFixed(2));
  };

  const handleFile = (file: File | null | undefined) => {
    if (!file) {
      setPdfFile(null);
      setPdfError(null);
      return;
    }
    const err = validatePdfFile(file);
    if (err) {
      setPdfFile(null);
      setPdfError(err);
      return;
    }
    setPdfFile(file);
    setPdfError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCard) {
      toast.error('Debes seleccionar una tarjeta válida.');
      return;
    }
    const result = validateStatementForm({
      cardId,
      period,
      cycleStartDate,
      cutoffDate,
      dueDate,
      previousBalance,
      bankPurchases,
      bankPayments,
      bankCredits,
      bankInterest,
      bankFees,
      bankBalanceAtCutoff,
      minimumPayment,
      fullPaymentToAvoidInterest,
      notes,
    });
    if (!result.parsed) {
      setErrors(result.errors);
      toast.error('Revisa los campos marcados antes de guardar.');
      return;
    }
    if (pdfError) {
      toast.error(pdfError);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      const payload: SaveStatementInput = {
        id: existing?.id,
        cardId: existing?.cardId ?? selectedCard.id,
        period,
        currency,
        cycleStartDate,
        cutoffDate,
        dueDate,
        datesConfirmedFromBank,
        ...result.parsed,
        reconciliationStatus: existing?.reconciliationStatus ?? reconciliationStatus,
        notes: notes.trim(),
      };
      const auditReason =
        reason.trim() ||
        (existing
          ? `Actualización del período ${formatPeriodLabel(period)}`
          : `Registro inicial del estado bancario ${formatPeriodLabel(period)}`);
      await onSave(payload, existing, auditReason, pdfFile);
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'No se pudo guardar el estado de cuenta.',
      );
    } finally {
      setSaving(false);
    }
  };

  const renderMoneyInput = (
    id: string,
    label: string,
    value: string,
    onChange: (val: string) => void,
    placeholder = '0.00',
    error?: string,
    accentClass?: string,
  ) => (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs font-semibold text-[#0F2749]">
        {label}
      </label>
      <div
        className={`flex h-9.5 overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50/60 transition-colors focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20 ${
          accentClass ?? ''
        }`}
      >
        <span className="flex items-center border-r border-slate-200/90 bg-slate-100/90 px-2.5 font-mono text-[11px] font-bold text-[#0F2749]">
          {currencyPrefix}
        </span>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full min-w-0 bg-transparent px-2.5 font-mono text-sm font-semibold text-[#0F2749] tabular-nums placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
        />
      </div>
      {error && <p className="text-[11px] text-rose-600">{error}</p>}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] max-w-2xl flex-col overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15 [&>button]:hover:text-white">
        {/* Navy-Blue Gradient Header matching cohesive palette */}
        <div className="shrink-0 bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 text-white sm:px-6">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-bold tracking-tight text-white">
                {existing ? 'Editar estado bancario' : 'Registrar estado bancario'}
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100/90">
                Ingresa las fechas y totales oficiales del banco para conciliar tu corte en vivo.
              </DialogDescription>
            </div>
          </div>

          {/* Dynamic Reconciliation Preview Bar */}
          {selectedCard && (
            <div className="mt-3.5 rounded-xl bg-white/10 p-3 ring-1 ring-white/15">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <InlineCardBrandChip brand={selectedCard.brand} />
                  <span className="font-semibold text-white">
                    {selectedCard.name} ·••• {selectedCard.lastFour}
                  </span>
                </div>
                {liveDiffVsSystemMinor === null ? (
                  <span className="rounded-lg bg-white/15 px-2 py-0.5 text-[11px] font-medium text-blue-100">
                    Ingresa el balance bancario
                  </span>
                ) : liveDiffVsSystemMinor === 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/25 px-2 py-0.5 text-[11px] font-bold text-emerald-100 ring-1 ring-emerald-300/40">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Coincide con el sistema
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/25 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-100 ring-1 ring-amber-300/40 tabular-nums">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Dif: {formatSignedCompactMoney(liveDiffVsSystemMinor, currency)}
                  </span>
                )}
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-3">
                <div className="rounded-lg bg-white/10 px-2.5 py-1.5">
                  <span className="block text-blue-100/80">Sistema al corte</span>
                  <span className="font-mono font-bold text-white tabular-nums">
                    {formatConsumoCompactMoney(suggestedBalanceAtCutoffMinor, currency)}
                  </span>
                </div>
                <div className="rounded-lg bg-white/10 px-2.5 py-1.5">
                  <span className="block text-blue-100/80">Suma de campos</span>
                  <span className="font-mono font-bold text-white tabular-nums">
                    {formatConsumoCompactMoney(liveComputedFormulaMinor, currency)}
                  </span>
                </div>
                <div className="col-span-2 rounded-lg bg-white/10 px-2.5 py-1.5 sm:col-span-1">
                  <span className="block text-blue-100/80">Banco ingresado</span>
                  <span className="font-mono font-bold text-emerald-200 tabular-nums">
                    {enteredBankBalanceMinor === null
                      ? '—'
                      : formatConsumoCompactMoney(enteredBankBalanceMinor, currency)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Body + Sticky Footer */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 flex-1 flex-col bg-[#F8FAFC]"
        >
          <div className="flex-1 min-h-0 space-y-3.5 overflow-y-auto px-5 py-4 sm:px-6">
            {/* Section 1: Card & Period */}
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="sf-card" className="block text-xs font-semibold text-[#0F2749]">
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
                    id="sf-card"
                    value={cardId}
                    disabled={Boolean(existing)}
                    onChange={(e) => handleCardOrPeriodChange(e.target.value, period)}
                    className="h-9.5 w-full appearance-none rounded-xl border border-slate-200/90 bg-slate-50/60 pr-7 pl-13 text-[12.5px] font-medium text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-65 cursor-pointer"
                  >
                    {cards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — {c.bank} (•••• {c.lastFour})
                      </option>
                    ))}
                  </select>
                  <span className="pointer-events-none absolute right-2.5 text-xs text-slate-400">
                    ▾
                  </span>
                </div>
                {errors.cardId && <p className="text-[11px] text-rose-600">{errors.cardId}</p>}
              </div>

              <div className="space-y-1">
                <label htmlFor="sf-period" className="block text-xs font-semibold text-[#0F2749]">
                  Período de facturación <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#0F2749]/65" />
                  <input
                    id="sf-period"
                    type="month"
                    value={period}
                    disabled={Boolean(existing)}
                    onChange={(e) => handleCardOrPeriodChange(cardId, e.target.value)}
                    className="h-9.5 w-full rounded-xl border border-slate-200/90 bg-slate-50/60 pr-3 pl-8 text-[13px] font-medium text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-65"
                  />
                </div>
                {errors.period && <p className="text-[11px] text-rose-600">{errors.period}</p>}
              </div>
            </div>

            {/* Section 2: Cycle Dates */}
            <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#0F2749]">
                  <CalendarCheck2 className="h-4 w-4 text-[#1D63DC]" />
                  Fechas exactas del ciclo bancario
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Ajusta según el PDF oficial si el banco movió el corte por fin de semana o feriado.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  {
                    id: 'sf-start',
                    label: 'Inicio del ciclo',
                    val: cycleStartDate,
                    set: setCycleStartDate,
                    err: errors.cycleStartDate,
                  },
                  {
                    id: 'sf-cutoff',
                    label: 'Fecha de corte',
                    val: cutoffDate,
                    set: setCutoffDate,
                    err: errors.cutoffDate,
                  },
                  {
                    id: 'sf-due',
                    label: 'Fecha límite de pago',
                    val: dueDate,
                    set: setDueDate,
                    err: errors.dueDate,
                  },
                ].map((f) => (
                  <div key={f.id} className="space-y-1">
                    <label htmlFor={f.id} className="block text-xs font-semibold text-[#0F2749]">
                      {f.label}
                    </label>
                    <input
                      id={f.id}
                      type="date"
                      value={f.val}
                      onChange={(e) => f.set(e.target.value)}
                      className="h-9.5 w-full rounded-xl border border-slate-200/90 bg-slate-50/60 px-2.5 text-[12.5px] font-medium text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                    {f.err && <p className="text-[11px] text-rose-600">{f.err}</p>}
                  </div>
                ))}
              </div>

              <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-blue-50/60 px-3 py-2 text-xs font-medium text-[#1E3A8A]">
                <input
                  type="checkbox"
                  checked={datesConfirmedFromBank}
                  onChange={(e) => setDatesConfirmedFromBank(e.target.checked)}
                  className="h-4 w-4 rounded border-blue-300 text-[#1D63DC] focus:ring-blue-500"
                />
                Confirmo que estas fechas coinciden con el estado oficial emitido por el banco.
              </label>
            </div>

            {/* Section 3: Bank Totals */}
            <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F2749]">
                  Totales del estado de cuenta ({currency})
                </h3>
                {!existing && (
                  <button
                    type="button"
                    onClick={applySystemSuggestions}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] transition-colors hover:bg-[#1D63DC] hover:text-white cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    Usar valores del sistema
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {renderMoneyInput('sf-prev', 'Balance anterior', previousBalance, setPreviousBalance, '0.00', errors.previousBalance)}
                {renderMoneyInput('sf-purch', 'Compras del período', bankPurchases, setBankPurchases, '0.00', errors.bankPurchases)}
                {renderMoneyInput('sf-pays', 'Pagos realizados', bankPayments, setBankPayments, '0.00', errors.bankPayments)}
                {renderMoneyInput('sf-cred', 'Devoluciones y créditos', bankCredits, setBankCredits, '0.00', errors.bankCredits)}
                {renderMoneyInput('sf-int', 'Intereses', bankInterest, setBankInterest, '0.00', errors.bankInterest)}
                {renderMoneyInput('sf-fees', 'Comisiones y cargos', bankFees, setBankFees, '0.00', errors.bankFees)}

                <div className="space-y-1 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="sf-bal" className="block text-xs font-bold text-[#0F2749]">
                      Balance al corte informado por el banco <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={applyFormulaSum}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      <Calculator className="h-3 w-3" />
                      Usar suma calculada ({formatConsumoCompactMoney(Math.max(0, liveComputedFormulaMinor), currency)})
                    </button>
                  </div>
                  <div className="flex h-10.5 overflow-hidden rounded-xl border border-blue-200 bg-blue-50/40 focus-within:border-[#1D63DC] focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20">
                    <span className="flex items-center border-r border-blue-200 bg-[#0F2749] px-3 font-mono text-xs font-bold text-white">
                      {currencyPrefix}
                    </span>
                    <input
                      id="sf-bal"
                      type="text"
                      inputMode="decimal"
                      placeholder="0.00"
                      value={bankBalanceAtCutoff}
                      onChange={(e) => setBankBalanceAtCutoff(e.target.value)}
                      className="w-full min-w-0 bg-transparent px-3 font-mono text-base font-extrabold text-[#0F2749] tabular-nums placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                  {errors.bankBalanceAtCutoff && (
                    <p className="text-[11px] text-rose-600">{errors.bankBalanceAtCutoff}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Section 4: Official Payment Figures */}
            <div className="space-y-3 rounded-2xl border border-blue-200/80 bg-blue-50/55 p-4">
              <p className="flex items-start gap-2 text-xs text-[#1E3A8A]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1D63DC]" />
                <span>
                  Introduce el valor oficial del banco (no se inventa automáticamente). Si aún no lo
                  tienes, déjalo vacío y aparecerá como «No ingresado».
                </span>
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {renderMoneyInput(
                  'sf-min',
                  'Pago mínimo oficial (opcional)',
                  minimumPayment,
                  setMinimumPayment,
                  'Vacío = No ingresado',
                  errors.minimumPayment,
                  'bg-white',
                )}
                {renderMoneyInput(
                  'sf-full',
                  'Pago total sin intereses (opcional)',
                  fullPaymentToAvoidInterest,
                  setFullPaymentToAvoidInterest,
                  'Vacío = No ingresado',
                  errors.fullPaymentToAvoidInterest,
                  'bg-white',
                )}
              </div>
            </div>

            {/* Section 5: PDF Attachment Dropzone */}
            <div className="space-y-1.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <label htmlFor="sf-pdf" className="flex items-center gap-1.5 text-xs font-semibold text-[#0F2749]">
                <Paperclip className="h-3.5 w-3.5 text-[#1D63DC]" />
                <span>PDF oficial del estado de cuenta</span>
                <span className="font-normal text-slate-400">(opcional · máx. 15 MB)</span>
              </label>

              <input
                id="sf-pdf"
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => handleFile(e.target.files?.[0])}
                className="sr-only"
              />

              {pdfFile ? (
                <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50/50 px-3 py-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-600 font-bold text-[10px]">
                    PDF
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#0F2749]">{pdfFile.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {formatFileSizeCompact(pdfFile.size)} · listo para guardar
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Quitar PDF seleccionado"
                    onClick={() => setPdfFile(null)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-100 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <label
                  htmlFor="sf-pdf"
                  onDragEnter={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    handleFile(e.dataTransfer.files?.[0]);
                  }}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-3 text-xs transition-colors ${
                    dragActive
                      ? 'border-[#1D63DC] bg-blue-50 text-[#1D4ED8]'
                      : 'border-slate-300 bg-slate-50/70 text-slate-600 hover:border-blue-400 hover:bg-blue-50/40'
                  }`}
                >
                  <FileUp className="h-4 w-4 text-[#1D63DC]" />
                  <span>
                    <strong className="font-semibold text-[#1D4ED8]">
                      {existing?.attachment ? 'Reemplazar PDF' : 'Adjuntar PDF'}
                    </strong>{' '}
                    o arrastra el archivo aquí
                    {existing?.attachment && (
                      <span className="ml-1 text-slate-500">
                        (Actual: {existing.attachment.fileName})
                      </span>
                    )}
                  </span>
                </label>
              )}
              {pdfError && <p className="text-[11px] text-rose-600">{pdfError}</p>}
            </div>

            {/* Section 6: Notes & Audit Reason */}
            <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="space-y-1">
                <label htmlFor="sf-notes" className="block text-xs font-semibold text-[#0F2749]">
                  Observaciones (opcional)
                </label>
                <textarea
                  id="sf-notes"
                  rows={2}
                  placeholder="Notas sobre diferencias, comisiones en revisión o comentarios..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                {errors.notes && <p className="text-[11px] text-rose-600">{errors.notes}</p>}
              </div>

              {existing && (
                <div className="space-y-1">
                  <label htmlFor="sf-reason" className="block text-xs font-semibold text-[#0F2749]">
                    Motivo de la actualización (auditoría)
                  </label>
                  <input
                    id="sf-reason"
                    type="text"
                    placeholder="Ej.: Ajuste de fecha de corte según PDF oficial"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="h-9.5 w-full rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              )}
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
                  : existing
                    ? 'Guardar cambios'
                    : 'Guardar estado de cuenta'}
              </span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
