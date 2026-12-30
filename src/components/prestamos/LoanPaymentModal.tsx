import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ReceiptText,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../../context/AppContext';
import type { LoanPaymentType, LoanRecord } from '../../types/loan';
import { GENERAL_PAYMENT_METHODS, type GeneralPaymentMethod } from '../../types/workspace';
import { fromMinorUnits, parseMoneyInputToMinor } from '../../utils/calculations';
import { generateSafeId, getTodayIso } from '../../utils/finance';
import {
  computeLoanPaymentBreakdown,
  formatLoanCardAmount,
  validateLoanPaymentForm,
} from '../../utils/loansView';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

interface LoanPaymentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loans: LoanRecord[];
  defaultLoanId?: string;
}

const PAYMENT_TYPES: LoanPaymentType[] = ['Cuota', 'Abono a capital', 'Liquidación'];

export function LoanPaymentModal({
  open,
  onOpenChange,
  loans,
  defaultLoanId,
}: LoanPaymentModalProps) {
  const { recordLoanPayment } = useApp();

  const payableLoans = useMemo(
    () => loans.filter((l) => l.status !== 'Pagado' && l.remainingBalanceMinor > 0),
    [loans],
  );

  const [loanId, setLoanId] = useState('');
  const [paymentType, setPaymentType] = useState<LoanPaymentType>('Cuota');
  const [amountRaw, setAmountRaw] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [paymentMethod, setPaymentMethod] = useState<GeneralPaymentMethod>('Transferencia bancaria');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [syncToExpenses, setSyncToExpenses] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateSafeId('lpay'));

  const selectedLoan = useMemo(
    () => payableLoans.find((l) => l.id === loanId) ?? payableLoans[0],
    [loanId, payableLoans],
  );

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setIdempotencyKey(generateSafeId('lpay'));
    const initial =
      (defaultLoanId && payableLoans.find((l) => l.id === defaultLoanId)) || payableLoans[0];
    setLoanId(initial?.id || '');
    setPaymentType('Cuota');
    setDate(getTodayIso());
    setPaymentMethod('Transferencia bancaria');
    setReference('');
    setNotes('');
    setSyncToExpenses(true);
    if (initial) {
      const suggested = Math.min(initial.installmentAmountMinor, initial.remainingBalanceMinor);
      setAmountRaw(fromMinorUnits(suggested).toFixed(2));
    } else {
      setAmountRaw('');
    }
  }, [defaultLoanId, open, payableLoans]);

  const handleSelectLoan = (nextId: string) => {
    setLoanId(nextId);
    const target = payableLoans.find((l) => l.id === nextId);
    if (target) {
      const suggested =
        paymentType === 'Liquidación'
          ? target.remainingBalanceMinor
          : Math.min(target.installmentAmountMinor, target.remainingBalanceMinor);
      setAmountRaw(fromMinorUnits(suggested).toFixed(2));
    }
  };

  const handleSelectType = (nextType: LoanPaymentType) => {
    setPaymentType(nextType);
    if (!selectedLoan) return;
    if (nextType === 'Liquidación') {
      setAmountRaw(fromMinorUnits(selectedLoan.remainingBalanceMinor).toFixed(2));
    } else if (nextType === 'Cuota') {
      setAmountRaw(
        fromMinorUnits(
          Math.min(selectedLoan.installmentAmountMinor, selectedLoan.remainingBalanceMinor),
        ).toFixed(2),
      );
    }
  };

  const liveBreakdown = useMemo(() => {
    if (!selectedLoan) return null;
    const minor = parseMoneyInputToMinor(amountRaw);
    if (minor === null || minor <= 0) return null;
    return computeLoanPaymentBreakdown({
      loan: selectedLoan,
      amountMinor: minor,
      paymentType,
    });
  }, [amountRaw, paymentType, selectedLoan]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateLoanPaymentForm(
      {
        loanId: selectedLoan?.id || '',
        date,
        amount: amountRaw,
        paymentType,
        paymentMethod,
        reference,
        notes,
        syncToExpenses,
      },
      selectedLoan,
    );

    if (!validation.valid || validation.amountMinor === undefined || !selectedLoan) {
      setFormError(validation.error || 'Verifica los datos del pago.');
      return;
    }

    setFormError(null);
    setSaving(true);
    try {
      const res = await recordLoanPayment({
        loan: selectedLoan,
        date,
        amountMinor: validation.amountMinor,
        paymentType,
        paymentMethod,
        reference,
        notes,
        syncToExpenses,
        idempotencyKey,
      });

      if (res.duplicate) {
        toast.info('Este pago ya había sido registrado.');
      } else {
        toast.success(
          syncToExpenses
            ? 'Pago aplicado al préstamo y reflejado en Gastos y Pagos.'
            : 'Pago aplicado al saldo pendiente del préstamo.',
        );
      }
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo registrar el pago.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] max-w-xl flex-col overflow-hidden border-slate-200/90 p-0 shadow-2xl dark:border-slate-700 sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
        <div className="shrink-0 bg-gradient-to-r from-[#0A532C] via-[#127C43] to-[#16A34A] px-6 py-4 text-white">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
              <Wallet className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-extrabold tracking-tight text-white">
                Registrar Pago o Abono
              </DialogTitle>
              <DialogDescription className="text-xs text-emerald-100/90">
                Descuenta capital e intereses, actualiza el calendario y sincroniza tu gasto sin duplicar.
              </DialogDescription>
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#F8FAFC] p-5 space-y-4 dark:bg-slate-950 sm:p-6"
        >
          {payableLoans.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm font-bold text-[#0F2749] dark:text-slate-100">
                No tienes préstamos o deudas pendientes por pagar
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Agrega un nuevo préstamo o deuda para registrar cuotas y abonos.
              </p>
            </div>
          ) : (
            <>
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
                  {formError}
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="pay-loan-id" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                  Préstamo o Deuda *
                </label>
                <select
                  id="pay-loan-id"
                  value={selectedLoan?.id || ''}
                  onChange={(e) => handleSelectLoan(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0F2749] focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {payableLoans.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.lender}) — Saldo: {formatLoanCardAmount(l.remainingBalanceMinor, l.currency)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_TYPES.map((pt) => {
                  const active = paymentType === pt;
                  return (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => handleSelectType(pt)}
                      className={`h-9 rounded-xl border px-2 text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      {pt}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="pay-amount" className="text-xs font-bold text-[#0F2749] dark:text-slate-200">
                      Importe ({selectedLoan?.currency}) *
                    </label>
                    {selectedLoan && (
                      <div className="flex items-center gap-1.5 text-[10.5px] font-bold">
                        <button
                          type="button"
                          onClick={() =>
                            setAmountRaw(
                              fromMinorUnits(
                                Math.min(
                                  selectedLoan.installmentAmountMinor,
                                  selectedLoan.remainingBalanceMinor,
                                ),
                              ).toFixed(2),
                            )
                          }
                          className="text-[#1D63DC] hover:underline cursor-pointer"
                        >
                          Cuota
                        </button>
                        <span className="text-slate-300">·</span>
                        <button
                          type="button"
                          onClick={() =>
                            setAmountRaw(
                              fromMinorUnits(selectedLoan.remainingBalanceMinor).toFixed(2),
                            )
                          }
                          className="text-emerald-600 hover:underline cursor-pointer"
                        >
                          Liquidar
                        </button>
                      </div>
                    )}
                  </div>
                  <input
                    id="pay-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amountRaw}
                    onChange={(e) => setAmountRaw(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm font-bold text-[#0F2749] focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="pay-date" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                    Fecha del pago *
                  </label>
                  <input
                    id="pay-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F2749] focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {liveBreakdown && selectedLoan && (
                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3 text-center dark:border-emerald-900/60 dark:bg-emerald-950/30">
                  <div>
                    <p className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400">
                      A Capital
                    </p>
                    <p className="font-mono text-xs font-extrabold text-emerald-700 tabular-nums dark:text-emerald-300">
                      {formatLoanCardAmount(liveBreakdown.principalPaidMinor, selectedLoan.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400">
                      Interés cubierto
                    </p>
                    <p className="font-mono text-xs font-extrabold text-amber-700 tabular-nums dark:text-amber-300">
                      {formatLoanCardAmount(liveBreakdown.interestPaidMinor, selectedLoan.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400">
                      Saldo restante
                    </p>
                    <p className="font-mono text-xs font-extrabold text-[#0F2749] tabular-nums dark:text-white">
                      {formatLoanCardAmount(
                        liveBreakdown.nextRemainingBalanceMinor,
                        selectedLoan.currency,
                      )}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="pay-method" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                    Método de pago
                  </label>
                  <select
                    id="pay-method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as GeneralPaymentMethod)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-[#0F2749] focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    {GENERAL_PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="pay-ref" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                    Referencia / Comprobante
                  </label>
                  <input
                    id="pay-ref"
                    type="text"
                    maxLength={80}
                    placeholder="Ej. TRF-849201"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F2749] placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-blue-200/80 bg-blue-50/70 px-3.5 py-2.5 text-xs dark:border-blue-900/60 dark:bg-blue-950/30 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncToExpenses}
                  onChange={(e) => setSyncToExpenses(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
                <div>
                  <p className="flex items-center gap-1.5 font-bold text-[#0F2749] dark:text-blue-200">
                    <ReceiptText className="h-3.5 w-3.5 text-[#1D63DC]" />
                    <span>Reflejar este pago en Gastos automáticamente</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                    Mantiene sincronizados Gastos, Dashboard y Reportes sin duplicar registros.
                  </p>
                </div>
              </label>

              <div className="space-y-1">
                <label htmlFor="pay-notes" className="block text-xs font-bold text-[#0F2749] dark:text-slate-200">
                  Notas
                </label>
                <input
                  id="pay-notes"
                  type="text"
                  maxLength={240}
                  placeholder="Observación opcional del pago"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F2749] placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/80 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
            {payableLoans.length > 0 && (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#16A34A] to-[#127C43] px-5 text-xs font-bold text-white shadow-sm hover:brightness-105 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{saving ? 'Aplicando...' : 'Aplicar Pago'}</span>
              </button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
