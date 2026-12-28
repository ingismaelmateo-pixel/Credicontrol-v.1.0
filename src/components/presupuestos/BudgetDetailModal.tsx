import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Pencil,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Expense, MonthlyBudget } from '../../types/finance';
import { toMinorUnits } from '../../utils/calculations';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import { formatShortDate } from '../../utils/finance';
import {
  formatBudgetShortPeriod,
  getBudgetDisplayBadge,
  type BudgetRowItem,
} from '../../utils/presupuestosView';
import { getCategoryIconMeta } from '../consumos/CategoryVisuals';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

interface BudgetDetailModalProps {
  item: BudgetRowItem | null;
  expenses: Expense[];
  onClose: () => void;
  onEdit: (budget: MonthlyBudget) => void;
  onDelete: (budget: MonthlyBudget) => void;
}

export function BudgetDetailModal({
  item,
  expenses,
  onClose,
  onEdit,
  onDelete,
}: BudgetDetailModalProps) {
  if (!item) return null;

  const { budget, limitMinor, spentMinor, remainingMinor, percentUsed, alertLevel } = item;
  const badge = getBudgetDisplayBadge(alertLevel);
  const { Icon: CatIcon, colorClass } = getCategoryIconMeta(budget.category);

  const matchingExpenses = expenses
    .filter(
      (e) =>
        e.currency === budget.currency &&
        e.category === budget.category &&
        e.date.startsWith(budget.month),
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <Dialog open={Boolean(item)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[88dvh] max-w-lg flex-col overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
        <div className="shrink-0 bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 text-white sm:px-6">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <CatIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="truncate text-lg font-bold text-white">
                {budget.category}
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100/90">
                Presupuesto de {formatBudgetShortPeriod(budget.month)} · {budget.currency}
              </DialogDescription>
            </div>
          </div>

          <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-xl bg-white/10 p-3 text-center ring-1 ring-white/15">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wide text-blue-100/80">
                Presupuestado
              </p>
              <p className="mt-0.5 font-mono text-sm font-extrabold text-white tabular-nums">
                {formatConsumoCompactMoney(limitMinor, budget.currency)}
              </p>
            </div>
            <div className="border-x border-white/15">
              <p className="text-[10px] font-medium uppercase tracking-wide text-blue-100/80">
                Gastado
              </p>
              <p className="mt-0.5 font-mono text-sm font-extrabold text-white tabular-nums">
                {formatConsumoCompactMoney(spentMinor, budget.currency)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wide text-blue-100/80">
                Restante
              </p>
              <p
                className={`mt-0.5 font-mono text-sm font-extrabold tabular-nums ${
                  remainingMinor < 0 ? 'text-rose-200' : 'text-emerald-200'
                }`}
              >
                {formatConsumoCompactMoney(remainingMinor, budget.currency)}
              </p>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#F8FAFC] px-5 py-4 sm:px-6">
          {/* Progress Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F2749]">
                {alertLevel === 'critical100' ? (
                  <XCircle className="h-4 w-4 text-rose-600" />
                ) : alertLevel === 'warning80' ? (
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                )}
                {badge.label}
              </span>
              <span className="font-mono text-sm font-extrabold text-[#0F2749] tabular-nums">
                {percentUsed.toFixed(1)}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full ${
                  alertLevel === 'critical100'
                    ? 'bg-rose-500'
                    : alertLevel === 'warning80'
                      ? 'bg-amber-500'
                      : 'bg-[#0D63F3]'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, percentUsed))}%` }}
              />
            </div>
          </div>

          {/* Matching Expenses */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
              <h3 className="text-xs font-bold text-[#0F2749]">
                Consumos asociados ({matchingExpenses.length})
              </h3>
              <Link
                to="/consumos"
                onClick={onClose}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1D63DC] hover:underline"
              >
                Ver consumos
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {matchingExpenses.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-slate-500">
                Aún no hay consumos en {budget.category} para {formatBudgetShortPeriod(budget.month)}.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {matchingExpenses.map((e) => {
                  const isCredit = e.type === 'Crédito/Devolución';
                  return (
                    <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CatIcon className={`h-4 w-4 shrink-0 ${colorClass}`} />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#0F2749]">
                            {e.merchant || e.description}
                          </p>
                          <p className="text-[11px] text-slate-500">{formatShortDate(e.date)}</p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-xs font-extrabold tabular-nums ${
                          isCredit ? 'text-emerald-700' : 'text-[#0F2749]'
                        }`}
                      >
                        {isCredit ? '-' : ''}
                        {formatConsumoCompactMoney(toMinorUnits(e.amount), e.currency)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-white px-5 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => {
              onClose();
              onDelete(budget);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Eliminar
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-[#0F2749] hover:bg-slate-50 cursor-pointer"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(budget);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-4 text-xs font-bold text-white hover:brightness-105 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
