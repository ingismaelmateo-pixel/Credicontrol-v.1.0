import { AlertTriangle, CheckCircle2, Plus, Target, XCircle } from 'lucide-react';
import type { Currency } from '../../types/finance';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import type { BudgetSummaryResult } from '../../utils/presupuestosView';

interface BudgetProgressSummaryCardProps {
  summary: BudgetSummaryResult;
  currency: Currency;
  onCreateBudget: () => void;
}

export function BudgetProgressSummaryCard({
  summary,
  currency,
  onCreateBudget,
}: BudgetProgressSummaryCardProps) {
  const barWidth = Math.min(100, Math.max(0, summary.compliancePercent));
  const barFillClass =
    summary.alertLevel === 'critical100'
      ? 'bg-gradient-to-r from-[#EF4444] to-[#DC2626]'
      : summary.alertLevel === 'warning80'
        ? 'bg-gradient-to-r from-[#F59E0B] to-[#D97706]'
        : 'bg-gradient-to-r from-[#0D63F3] to-[#2563EB]';

  const hasBudgets = summary.budgetCount > 0;

  return (
    <section
      aria-label="Avance del Presupuesto"
      className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      <div>
        <div className="mb-4 flex items-center gap-2">
          <Target className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Avance del Presupuesto
          </h2>
        </div>

        {/* Thick Horizontal Progress Bar + Percentage */}
        <div className="flex items-center gap-3.5">
          <div className="h-5 flex-1 overflow-hidden rounded-full bg-[#E5ECF7]">
            <div
              className={`h-full rounded-full transition-all duration-500 ${barFillClass}`}
              style={{ width: `${barWidth}%` }}
            />
          </div>
          <span className="shrink-0 font-mono text-2xl font-extrabold leading-none text-[#0F2749] tabular-nums">
            {summary.compliancePercent}%
          </span>
        </div>

        {/* 3-Column Summary Metrics */}
        <div className="mt-6 grid grid-cols-3 divide-x divide-slate-200/90 text-center">
          <div className="px-2">
            <p className="text-xs font-medium text-slate-500">Presupuestado</p>
            <p className="mt-1 font-mono text-base font-extrabold text-[#0F2749] tabular-nums sm:text-lg">
              {formatConsumoCompactMoney(summary.totalBudgetedMinor, currency)}
            </p>
          </div>
          <div className="px-2">
            <p className="text-xs font-medium text-slate-500">Gastado</p>
            <p className="mt-1 font-mono text-base font-extrabold text-[#0F2749] tabular-nums sm:text-lg">
              {formatConsumoCompactMoney(summary.totalSpentMinor, currency)}
            </p>
          </div>
          <div className="px-2">
            <p className="text-xs font-medium text-slate-500">Restante</p>
            <p
              className={`mt-1 font-mono text-base font-extrabold tabular-nums sm:text-lg ${
                summary.totalRemainingMinor < 0 ? 'text-rose-600' : 'text-[#16A34A]'
              }`}
            >
              {formatConsumoCompactMoney(summary.totalRemainingMinor, currency)}
            </p>
          </div>
        </div>
      </div>

      {/* Contextual Status Banner */}
      <div className="mt-6">
        {!hasBudgets ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200/80 bg-[#EBF2FE] px-4 py-3 text-xs font-semibold text-[#0F2749]">
            <span>Crea tu primer presupuesto en {currency} para monitorear tu progreso.</span>
            <button
              type="button"
              onClick={onCreateBudget}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1D63DC] px-2.5 py-1.5 text-[11px] font-bold text-white hover:brightness-105 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Crear
            </button>
          </div>
        ) : summary.alertLevel === 'critical100' ? (
          <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
            <XCircle className="h-6 w-6 shrink-0 fill-rose-600 text-white" />
            <p className="text-xs font-semibold text-rose-900 sm:text-[13px]">
              Has superado tu presupuesto del período. Revisa las categorías excedidas.
            </p>
          </div>
        ) : summary.alertLevel === 'warning80' ? (
          <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <AlertTriangle className="h-6 w-6 shrink-0 text-amber-600" />
            <p className="text-xs font-semibold text-amber-900 sm:text-[13px]">
              Atención: te acercas al límite de tu presupuesto ({summary.compliancePercent}% usado).
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-[#E6F9ED] px-4 py-3">
            <CheckCircle2 className="h-6 w-6 shrink-0 fill-[#16A34A] text-white" />
            <p className="text-xs font-semibold text-[#14532D] sm:text-[13px]">
              Vas en buen camino para cumplir tu presupuesto.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
