import { useMemo, useState } from 'react';
import { ArrowRight, Calculator } from 'lucide-react';
import { CURRENCIES, type Currency } from '../../types/finance';
import { LOAN_FREQUENCIES, type LoanFrequency, type LoanRecord } from '../../types/loan';
import { toMinorUnits } from '../../utils/calculations';
import { getTodayIso } from '../../utils/finance';
import {
  advanceDueDateIso,
  buildAmortizationSchedule,
  calculatePeriodicInstallmentMinor,
  formatLoanCardAmount,
  formatLoanSlashDate,
} from '../../utils/loansView';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import type { LoanFormPreset } from './LoanFormModal';

interface LoanSimulatorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultCurrency?: Currency;
  onCreateFromSimulation: (preset: LoanFormPreset) => void;
}

export function LoanSimulatorModal({
  open,
  onOpenChange,
  defaultCurrency = 'DOP',
  onCreateFromSimulation,
}: LoanSimulatorModalProps) {
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [principal, setPrincipal] = useState('50000');
  const [rate, setRate] = useState('14');
  const [term, setTerm] = useState('12');
  const [frequency, setFrequency] = useState<LoanFrequency>('Mensual');

  const simulation = useMemo(() => {
    const pNum = Math.max(0, Number(principal) || 0);
    const rNum = Math.max(0, Number(rate) || 0);
    const tNum = Math.max(1, Math.min(360, Math.round(Number(term) || 1)));
    const principalMinor = toMinorUnits(pNum);
    if (principalMinor <= 0) {
      return {
        principalMinor: 0,
        installmentMinor: 0,
        totalPayableMinor: 0,
        totalInterestMinor: 0,
        rows: [],
      };
    }

    const installmentMinor = calculatePeriodicInstallmentMinor({
      principalMinor,
      annualInterestRate: rNum,
      termCount: tNum,
      frequency,
    });

    const today = getTodayIso();
    const dummyLoan: LoanRecord = {
      id: 'sim_preview',
      ownerId: 'sim',
      name: 'Simulación',
      lender: 'Simulador',
      category: 'Préstamo personal',
      kind: 'Préstamo',
      currency,
      principalMinor,
      remainingBalanceMinor: principalMinor,
      annualInterestRate: rNum,
      installmentAmountMinor: installmentMinor,
      termMonths: tNum,
      installmentsPaid: 0,
      startDate: today,
      nextDueDate: advanceDueDateIso(today, frequency),
      frequency,
      status: 'Activo',
      notes: '',
      idempotencyKey: 'sim_preview',
      amountUnit: 'minor',
    };

    const rows = buildAmortizationSchedule(dummyLoan, today);
    const totalPayableMinor = rows.reduce((s, r) => s + r.paymentMinor, 0);
    const totalInterestMinor = Math.max(0, totalPayableMinor - principalMinor);

    return {
      principalMinor,
      installmentMinor,
      totalPayableMinor,
      totalInterestMinor,
      rows,
    };
  }, [currency, frequency, principal, rate, term]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] max-w-2xl flex-col overflow-hidden border-slate-200/90 p-0 shadow-2xl dark:border-slate-700 sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
        <div className="shrink-0 bg-gradient-to-r from-[#0A2558] via-[#1346A8] to-[#1D63DC] px-6 py-4 text-white">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
              <Calculator className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-extrabold tracking-tight text-white">
                Simulador de Préstamo
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100/90">
                Calcula cuota periódica, intereses totales y tabla de amortización antes de asumir la deuda.
              </DialogDescription>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#F8FAFC] p-5 dark:bg-slate-950 sm:p-6">
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <label htmlFor="sim-cur" className="block text-[11px] font-bold text-[#0F2749] dark:text-slate-200">
                Moneda
              </label>
              <select
                id="sim-cur"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className="h-9.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-[#0F2749] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 lg:col-span-2">
              <label htmlFor="sim-amount" className="block text-[11px] font-bold text-[#0F2749] dark:text-slate-200">
                Capital solicitado
              </label>
              <input
                id="sim-amount"
                type="number"
                step="100"
                min="1"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                className="h-9.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-mono text-sm font-bold text-[#0F2749] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="sim-rate" className="block text-[11px] font-bold text-[#0F2749] dark:text-slate-200">
                Tasa Anual (%)
              </label>
              <input
                id="sim-rate"
                type="number"
                step="0.5"
                min="0"
                max="200"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="h-9.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-mono text-sm font-bold text-[#0F2749] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="sim-term" className="block text-[11px] font-bold text-[#0F2749] dark:text-slate-200">
                Cuotas
              </label>
              <input
                id="sim-term"
                type="number"
                min="1"
                max="360"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="h-9.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-mono text-sm font-bold text-[#0F2749] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1 sm:col-span-2 lg:col-span-5">
              <span className="block text-[11px] font-bold text-[#0F2749] dark:text-slate-200">
                Frecuencia
              </span>
              <div className="flex flex-wrap gap-2">
                {LOAN_FREQUENCIES.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFrequency(f)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      frequency === f
                        ? 'bg-[#1D63DC] text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-gradient-to-br from-[#0F4CA8] to-[#08265E] p-4 text-white">
              <p className="text-xs text-blue-100">Cuota Estimada ({frequency})</p>
              <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                {formatLoanCardAmount(simulation.installmentMinor, currency)}
              </p>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#5B21B6] p-4 text-white">
              <p className="text-xs text-purple-100">Total Intereses</p>
              <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                {formatLoanCardAmount(simulation.totalInterestMinor, currency)}
              </p>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-[#0EA5C6] to-[#0C4A6E] p-4 text-white">
              <p className="text-xs text-cyan-100">Total a Pagar</p>
              <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                {formatLoanCardAmount(simulation.totalPayableMinor, currency)}
              </p>
            </div>
          </div>

          {simulation.rows.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 px-4 py-2.5 text-xs font-bold text-[#0F2749] dark:border-slate-800 dark:text-slate-100">
                Proyección de primeras {Math.min(12, simulation.rows.length)} cuotas
              </div>
              <div className="max-h-56 overflow-x-auto overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-bold text-[#0F2749] dark:bg-slate-800 dark:text-slate-200">
                    <tr>
                      <th className="px-3.5 py-2">#</th>
                      <th className="px-3.5 py-2">Vencimiento</th>
                      <th className="px-3.5 py-2">Cuota</th>
                      <th className="px-3.5 py-2">Capital</th>
                      <th className="px-3.5 py-2">Interés</th>
                      <th className="px-3.5 py-2">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {simulation.rows.slice(0, 12).map((row) => (
                      <tr key={row.installmentNumber}>
                        <td className="px-3.5 py-1.5 font-mono font-bold">{row.installmentNumber}</td>
                        <td className="px-3.5 py-1.5 font-mono text-slate-600 dark:text-slate-300">
                          {formatLoanSlashDate(row.dueDate)}
                        </td>
                        <td className="px-3.5 py-1.5 font-mono font-bold tabular-nums">
                          {formatLoanCardAmount(row.paymentMinor, currency)}
                        </td>
                        <td className="px-3.5 py-1.5 font-mono text-emerald-700 tabular-nums dark:text-emerald-400">
                          {formatLoanCardAmount(row.principalMinor, currency)}
                        </td>
                        <td className="px-3.5 py-1.5 font-mono text-amber-700 tabular-nums dark:text-amber-400">
                          {formatLoanCardAmount(row.interestMinor, currency)}
                        </td>
                        <td className="px-3.5 py-1.5 font-mono font-semibold tabular-nums">
                          {formatLoanCardAmount(row.endingBalanceMinor, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/80 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Cerrar
            </button>
            <button
              type="button"
              disabled={simulation.principalMinor <= 0}
              onClick={() => {
                onOpenChange(false);
                onCreateFromSimulation({
                  category: 'Préstamo personal',
                  currency,
                  principalAmount: principal,
                  annualInterestRate: rate,
                  termMonths: term,
                  frequency,
                  installmentAmount: (simulation.installmentMinor / 100).toFixed(2),
                });
              }}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-5 text-xs font-bold text-white shadow-sm hover:brightness-105 disabled:opacity-50 cursor-pointer"
            >
              <span>Crear Préstamo con estos datos</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
