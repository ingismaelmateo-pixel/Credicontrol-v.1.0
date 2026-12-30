import { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Handshake,
  History,
  Pencil,
  TableProperties,
  Trash2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../../context/AppContext';
import type { LoanPaymentRecord, LoanRecord } from '../../types/loan';
import {
  buildAmortizationSchedule,
  formatLoanCardAmount,
  formatLoanSlashDate,
  resolveEffectiveLoanStatus,
} from '../../utils/loansView';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

interface LoanDetailModalProps {
  loan: LoanRecord | null;
  payments: LoanPaymentRecord[];
  onClose: () => void;
  onEdit: (loan: LoanRecord) => void;
  onRegisterPayment: (loan: LoanRecord) => void;
}

export function LoanDetailModal({
  loan,
  payments,
  onClose,
  onEdit,
  onRegisterPayment,
}: LoanDetailModalProps) {
  const { deleteLoanPayment } = useApp();
  const [activeTab, setActiveTab] = useState<'amortizacion' | 'pagos'>('amortizacion');
  const [deletingPayId, setDeletingPayId] = useState<string | null>(null);

  const schedule = useMemo(
    () => (loan ? buildAmortizationSchedule(loan) : []),
    [loan],
  );

  const loanPayments = useMemo(
    () =>
      loan
        ? payments
            .filter((p) => p.loanId === loan.id)
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [loan, payments],
  );

  if (!loan) return null;

  const effStatus = resolveEffectiveLoanStatus(loan);
  const paidCapitalMinor = Math.max(0, loan.principalMinor - loan.remainingBalanceMinor);
  const progressPct =
    loan.principalMinor > 0
      ? Math.min(100, Math.round((paidCapitalMinor / loan.principalMinor) * 100))
      : 0;

  const handleDeletePayment = async (p: LoanPaymentRecord) => {
    setDeletingPayId(p.id);
    try {
      await deleteLoanPayment(p);
      toast.success('Abono revertido y saldo del préstamo restaurado.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo revertir el abono.');
    } finally {
      setDeletingPayId(null);
    }
  };

  return (
    <Dialog open={Boolean(loan)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[92dvh] max-w-3xl flex-col overflow-hidden border-slate-200/90 p-0 shadow-2xl dark:border-slate-700 sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
        <div className="shrink-0 bg-gradient-to-r from-[#0A2558] via-[#1346A8] to-[#1D63DC] px-6 py-4 text-white">
          <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                <Handshake className="h-5 w-5" />
              </span>
              <div>
                <DialogTitle className="text-lg font-extrabold tracking-tight text-white">
                  {loan.name}
                </DialogTitle>
                <DialogDescription className="text-xs text-blue-100/90">
                  {loan.category} · {loan.lender} · {loan.frequency} ({loan.annualInterestRate.toFixed(1)}% anual)
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {effStatus !== 'Pagado' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRegisterPayment(loan);
                  }}
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-bold text-white shadow-xs hover:bg-emerald-600 cursor-pointer"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  Registrar Pago
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(loan);
                }}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-bold text-white hover:bg-white/25 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
              <p className="text-[10.5px] text-blue-100/80">Monto Original</p>
              <p className="font-mono text-sm font-extrabold tabular-nums">
                {formatLoanCardAmount(loan.principalMinor, loan.currency)}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
              <p className="text-[10.5px] text-blue-100/80">Saldo Actual</p>
              <p className="font-mono text-sm font-extrabold text-amber-200 tabular-nums">
                {formatLoanCardAmount(loan.remainingBalanceMinor, loan.currency)}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
              <p className="text-[10.5px] text-blue-100/80">Cuota ({loan.frequency})</p>
              <p className="font-mono text-sm font-extrabold tabular-nums">
                {formatLoanCardAmount(loan.installmentAmountMinor, loan.currency)}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
              <p className="text-[10.5px] text-blue-100/80">Próx. Vencimiento</p>
              <p className="font-mono text-sm font-extrabold tabular-nums">
                {effStatus === 'Pagado' ? 'Saldado' : formatLoanSlashDate(loan.nextDueDate)}
              </p>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-[#F8FAFC] p-5 space-y-4 dark:bg-slate-950 sm:p-6">
          {/* Progress Bar */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
              <span className="text-[#0F2749] dark:text-slate-100">
                Capital amortizado: {formatLoanCardAmount(paidCapitalMinor, loan.currency)} ({progressPct}%)
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                Cuotas: {loan.installmentsPaid} de {loan.termMonths}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0D63F3] to-[#16A34A] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            {loan.notes && (
              <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400">
                <strong className="text-[#0F2749] dark:text-slate-200">Notas:</strong> {loan.notes}
              </p>
            )}
          </div>

          {/* Sub-navigation Tabs */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('amortizacion')}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'amortizacion'
                  ? 'bg-[#0F2749] text-white dark:bg-[#1D63DC]'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <TableProperties className="h-3.5 w-3.5" />
              <span>Tabla de Amortización ({schedule.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pagos')}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'pagos'
                  ? 'bg-[#0F2749] text-white dark:bg-[#1D63DC]'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Pagos Registrados ({loanPayments.length})</span>
            </button>
          </div>

          {activeTab === 'amortizacion' ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="max-h-72 overflow-x-auto overflow-y-auto">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold text-[#0F2749] dark:bg-slate-800 dark:text-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5">#</th>
                      <th className="px-3.5 py-2.5">Fecha</th>
                      <th className="px-3.5 py-2.5">Cuota</th>
                      <th className="px-3.5 py-2.5">Capital</th>
                      <th className="px-3.5 py-2.5">Interés</th>
                      <th className="px-3.5 py-2.5">Saldo Final</th>
                      <th className="px-3.5 py-2.5">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {schedule.map((row) => (
                      <tr
                        key={row.installmentNumber}
                        className={
                          row.isCurrent
                            ? 'bg-blue-50/70 dark:bg-blue-950/30'
                            : row.isOverdue
                              ? 'bg-rose-50/60 dark:bg-rose-950/20'
                              : ''
                        }
                      >
                        <td className="px-3.5 py-2 font-mono font-bold text-[#0F2749] dark:text-slate-200">
                          {row.installmentNumber}
                        </td>
                        <td className="px-3.5 py-2 font-mono text-slate-600 dark:text-slate-300">
                          {formatLoanSlashDate(row.dueDate)}
                        </td>
                        <td className="px-3.5 py-2 font-mono font-bold text-[#0F2749] tabular-nums dark:text-white">
                          {formatLoanCardAmount(row.paymentMinor, loan.currency)}
                        </td>
                        <td className="px-3.5 py-2 font-mono text-emerald-700 tabular-nums dark:text-emerald-400">
                          {formatLoanCardAmount(row.principalMinor, loan.currency)}
                        </td>
                        <td className="px-3.5 py-2 font-mono text-amber-700 tabular-nums dark:text-amber-400">
                          {formatLoanCardAmount(row.interestMinor, loan.currency)}
                        </td>
                        <td className="px-3.5 py-2 font-mono font-semibold text-[#0F2749] tabular-nums dark:text-slate-200">
                          {formatLoanCardAmount(row.endingBalanceMinor, loan.currency)}
                        </td>
                        <td className="px-3.5 py-2">
                          {row.isPaid ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              Pagada
                            </span>
                          ) : row.isOverdue ? (
                            <span className="inline-flex rounded-md bg-rose-100 px-2 py-0.5 text-[10.5px] font-bold text-rose-700">
                              Vencida
                            </span>
                          ) : row.isCurrent ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-blue-100 px-2 py-0.5 text-[10.5px] font-bold text-blue-700">
                              <Calendar className="h-3 w-3" />
                              Próxima
                            </span>
                          ) : (
                            <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                              Programada
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : loanPayments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Aún no se han registrado pagos para este préstamo o deuda.
            </div>
          ) : (
            <div className="space-y-2.5">
              {loanPayments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <p className="text-xs font-bold text-[#0F2749] dark:text-slate-100">
                      {p.paymentType} · {formatLoanSlashDate(p.date)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {p.paymentMethod}
                      {p.reference ? ` · Ref: ${p.reference}` : ''}
                      {p.linkedExpenseId ? ' · Reflejado en Gastos' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="font-mono text-xs font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
                        {formatLoanCardAmount(p.amountMinor, p.currency)}
                      </p>
                      <p className="text-[10.5px] text-slate-500 tabular-nums">
                        Cap: {formatLoanCardAmount(p.principalPaidMinor, p.currency)} · Int:{' '}
                        {formatLoanCardAmount(p.interestPaidMinor, p.currency)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={deletingPayId === p.id}
                      onClick={() => void handleDeletePayment(p)}
                      title="Revertir este abono"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
