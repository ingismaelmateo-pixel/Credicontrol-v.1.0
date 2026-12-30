import { useMemo, useState } from 'react';
import { Download, History, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../../context/AppContext';
import type { Currency } from '../../types/finance';
import type { LoanPaymentRecord, LoanRecord } from '../../types/loan';
import {
  buildLoanPaymentsCsv,
  formatLoanCardAmount,
  formatLoanSlashDate,
} from '../../utils/loansView';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

interface LoanPaymentHistoryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loans: LoanRecord[];
  payments: LoanPaymentRecord[];
  currency: Currency;
}

export function LoanPaymentHistoryModal({
  open,
  onOpenChange,
  loans,
  payments,
  currency,
}: LoanPaymentHistoryModalProps) {
  const { deleteLoanPayment } = useApp();
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loanMap = useMemo(() => new Map(loans.map((l) => [l.id, l])), [loans]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments
      .filter((p) => {
        if (p.currency !== currency) return false;
        if (!q) return true;
        const loan = loanMap.get(p.loanId);
        const hay =
          `${loan?.name || ''} ${loan?.lender || ''} ${p.paymentType} ${p.paymentMethod} ${p.reference}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [currency, loanMap, payments, search]);

  const totalPaidMinor = useMemo(
    () => filtered.reduce((s, p) => s + p.amountMinor, 0),
    [filtered],
  );

  const handleExportCsv = () => {
    const csv = buildLoanPaymentsCsv(filtered, loanMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `credicontrol_pagos_prestamos_${currency}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Historial de pagos exportado en CSV.');
  };

  const handleDelete = async (payment: LoanPaymentRecord) => {
    setDeletingId(payment.id);
    try {
      await deleteLoanPayment(payment);
      toast.success('Pago revertido y saldo del préstamo restaurado.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo revertir el pago.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] max-w-3xl flex-col overflow-hidden border-slate-200/90 p-0 shadow-2xl dark:border-slate-700 sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
        <div className="shrink-0 bg-gradient-to-r from-[#5B21B6] via-[#7C3AED] to-[#8B5CF6] px-6 py-4 text-white">
          <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                <History className="h-5 w-5" />
              </span>
              <div>
                <DialogTitle className="text-lg font-extrabold tracking-tight text-white">
                  Historial de Pagos y Abonos ({currency})
                </DialogTitle>
                <DialogDescription className="text-xs text-purple-100/90">
                  {filtered.length} pago(s) · Total abonado:{' '}
                  {formatLoanCardAmount(totalPaidMinor, currency)}
                </DialogDescription>
              </div>
            </div>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-[#4C1D95] shadow-2xs hover:bg-purple-50 disabled:opacity-45 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar CSV
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#F8FAFC] p-5 dark:bg-slate-950 sm:p-6">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              placeholder="Buscar por préstamo, método o referencia..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-10 text-xs text-[#0F2749] placeholder:text-slate-400 focus:border-purple-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              No hay pagos registrados en {currency} que coincidan con tu búsqueda.
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="max-h-80 overflow-x-auto overflow-y-auto">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold text-[#0F2749] dark:bg-slate-800 dark:text-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5">Fecha</th>
                      <th className="px-3.5 py-2.5">Préstamo / Deuda</th>
                      <th className="px-3.5 py-2.5">Tipo / Método</th>
                      <th className="px-3.5 py-2.5">Total</th>
                      <th className="px-3.5 py-2.5">Capital / Int.</th>
                      <th className="px-3.5 py-2.5">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filtered.map((p) => {
                      const loan = loanMap.get(p.loanId);
                      return (
                        <tr key={p.id}>
                          <td className="px-3.5 py-2.5 font-mono text-slate-600 dark:text-slate-300">
                            {formatLoanSlashDate(p.date)}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <p className="font-bold text-[#0F2749] dark:text-slate-100">
                              {loan?.name || 'Registro eliminado'}
                            </p>
                            {p.linkedExpenseId && (
                              <span className="inline-block rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                                En Gastos
                              </span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                            <p className="font-semibold text-[#0F2749] dark:text-slate-200">
                              {p.paymentType}
                            </p>
                            <p className="text-[11px] text-slate-500">{p.paymentMethod}</p>
                          </td>
                          <td className="px-3.5 py-2.5 font-mono font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
                            {formatLoanCardAmount(p.amountMinor, p.currency)}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                            Cap: {formatLoanCardAmount(p.principalPaidMinor, p.currency)}
                            <br />
                            Int: {formatLoanCardAmount(p.interestPaidMinor, p.currency)}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <button
                              type="button"
                              disabled={deletingId === p.id}
                              onClick={() => void handleDelete(p)}
                              title="Revertir pago"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
