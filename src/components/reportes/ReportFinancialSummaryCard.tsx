import { AlertTriangle, CheckCircle2, FileText, Sparkles, Trophy } from 'lucide-react';
import type { Currency } from '../../types/finance';
import { formatConsumoCompactMoney } from '../../utils/consumosView';

interface ReportFinancialSummaryCardProps {
  currency: Currency;
  totalIncomeMinor: number;
  totalSpentMinor: number;
  balanceMinor: number;
  savingsRatePercent: number;
  healthStatus: 'excellent' | 'positive' | 'warning';
  onOpenGeneralReport: () => void;
}

export function ReportFinancialSummaryCard({
  currency,
  totalIncomeMinor,
  totalSpentMinor,
  balanceMinor,
  savingsRatePercent,
  healthStatus,
  onOpenGeneralReport,
}: ReportFinancialSummaryCardProps) {
  return (
    <section
      aria-label="Resumen Financiero"
      className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-3 flex items-center gap-2">
        <FileText className="h-5 w-5 text-[#1D63DC]" />
        <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
          Resumen Financiero
        </h2>
      </div>

      <div className="grid flex-1 grid-cols-1 gap-3.5 sm:grid-cols-[1.28fr_1fr]">
        {/* Left Concept / Amount Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#E6EFFC] text-xs font-bold text-[#0F2749]">
                <th className="px-3.5 py-2.5 text-left">Concepto</th>
                <th className="px-3.5 py-2.5 text-right">Monto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              <tr>
                <td className="px-3.5 py-2.5 font-medium text-[#0F2749]">Total Ingresos</td>
                <td className="px-3.5 py-2.5 text-right font-mono font-extrabold text-[#1D63DC] tabular-nums whitespace-nowrap">
                  {formatConsumoCompactMoney(totalIncomeMinor, currency)}
                </td>
              </tr>
              <tr>
                <td className="px-3.5 py-2.5 font-medium text-[#0F2749]">Total Gastos</td>
                <td className="px-3.5 py-2.5 text-right font-mono font-extrabold text-[#DC2626] tabular-nums whitespace-nowrap">
                  {formatConsumoCompactMoney(totalSpentMinor, currency)}
                </td>
              </tr>
              <tr>
                <td className="px-3.5 py-2.5 font-medium text-[#0F2749]">Balance del Mes</td>
                <td
                  className={`px-3.5 py-2.5 text-right font-mono font-extrabold tabular-nums whitespace-nowrap ${
                    balanceMinor < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                  }`}
                >
                  {balanceMinor < 0 ? '-' : ''}
                  {formatConsumoCompactMoney(Math.abs(balanceMinor), currency)}
                </td>
              </tr>
              <tr>
                <td className="px-3.5 py-2.5 font-medium text-[#0F2749]">Tasa de Ahorro</td>
                <td className="px-3.5 py-2.5 text-right font-mono font-extrabold text-[#0F2749] tabular-nums whitespace-nowrap">
                  {savingsRatePercent}%
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Right Health Status Box */}
        {healthStatus === 'excellent' ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-200/80 bg-[#E6F9ED] px-4 py-5 text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100/80 text-amber-500 shadow-2xs">
              <Trophy className="h-7 w-7 fill-amber-400 text-amber-500" />
            </div>
            <p className="text-lg font-extrabold text-[#14532D]">¡Excelente!</p>
            <p className="mt-1 text-xs leading-relaxed text-[#14532D]/85">
              Mantienes un buen control de tus finanzas.
            </p>
            <button
              type="button"
              onClick={onOpenGeneralReport}
              className="mt-3.5 inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-1.5 text-xs font-bold text-[#15803D] shadow-2xs transition-colors hover:bg-emerald-50 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5 fill-[#16A34A] text-white" />
              Sigue así
            </button>
          </div>
        ) : healthStatus === 'positive' ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-blue-200/80 bg-[#EBF2FE] px-4 py-5 text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#1D63DC] shadow-2xs">
              <Sparkles className="h-6 w-6" />
            </div>
            <p className="text-lg font-extrabold text-[#0F2749]">¡Buen ritmo!</p>
            <p className="mt-1 text-xs leading-relaxed text-[#0F2749]/80">
              Tu balance es positivo; aparta reservas para elevar tu ahorro.
            </p>
            <button
              type="button"
              onClick={onOpenGeneralReport}
              className="mt-3.5 inline-flex items-center gap-1.5 rounded-xl border border-blue-300 bg-white px-3.5 py-1.5 text-xs font-bold text-[#1D4ED8] shadow-2xs transition-colors hover:bg-blue-50 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Ver detalle
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-xl border border-rose-200/80 bg-rose-50 px-4 py-5 text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-rose-600 shadow-2xs">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <p className="text-lg font-extrabold text-rose-900">Atención</p>
            <p className="mt-1 text-xs leading-relaxed text-rose-900/80">
              Tus gastos superan tus ingresos en este período.
            </p>
            <button
              type="button"
              onClick={onOpenGeneralReport}
              className="mt-3.5 inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-bold text-rose-700 shadow-2xs transition-colors hover:bg-rose-50 cursor-pointer"
            >
              Revisar gastos
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
