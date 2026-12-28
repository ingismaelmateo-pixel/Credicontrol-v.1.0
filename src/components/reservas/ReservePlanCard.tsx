import { BarChart3 } from 'lucide-react';
import type { Currency } from '../../types/finance';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import type { ReservePlanSummary, ReserveTimeframeFilter } from '../../utils/reservasView';

interface ReservePlanCardProps {
  summary: ReservePlanSummary;
  timeframe: ReserveTimeframeFilter;
  onTimeframeChange: (tf: ReserveTimeframeFilter) => void;
  showCurrencyToggle: boolean;
  onCurrencyChange: (currency: Currency) => void;
}

export function ReservePlanCard({
  summary,
  timeframe,
  onTimeframeChange,
  showCurrencyToggle,
  onCurrencyChange,
}: ReservePlanCardProps) {
  const size = 156;
  const strokeWidth = 17;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.min(100, Math.max(0, summary.completionPercent));
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <section
      aria-label="Mi Plan de Reservas"
      className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Mi Plan de Reservas
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {showCurrencyToggle && (
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
              {(['DOP', 'USD'] as Currency[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => onCurrencyChange(cur)}
                  className={`rounded-lg px-2 py-1 transition-colors cursor-pointer ${
                    summary.currency === cur
                      ? 'bg-[#1D63DC] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-[#0F2749]'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          )}

          <div className="relative">
            <select
              aria-label="Período del plan de reservas"
              value={timeframe}
              onChange={(e) => onTimeframeChange(e.target.value as ReserveTimeframeFilter)}
              className="h-9 appearance-none rounded-xl border border-slate-200 bg-white pr-7 pl-3 text-xs font-semibold text-[#0F2749] shadow-2xs hover:border-blue-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              <option value="all">Todas</option>
              <option value="this_month">Este Mes</option>
              <option value="next_month">Próximo Mes</option>
              <option value="this_year">Este Año</option>
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-slate-500">
              ▾
            </span>
          </div>
        </div>
      </div>

      <div className="grid flex-1 grid-cols-1 items-center gap-6 sm:grid-cols-[auto_1fr]">
        {/* Circular Progress Donut */}
        <div className="relative mx-auto flex h-[156px] w-[156px] items-center justify-center">
          <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#DCE5F2"
              strokeWidth={strokeWidth}
            />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={pct >= 100 ? '#16A34A' : '#0D63F3'}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="font-mono text-[32px] font-extrabold leading-none text-[#0F2749] tabular-nums">
              {pct}%
            </span>
            <span className="mt-1.5 text-xs font-bold text-[#0F2749]">Completado</span>
          </div>
        </div>

        {/* 3 Vertical Stacked Metrics */}
        <div className="flex flex-col justify-center space-y-4 sm:border-l sm:border-blue-100 sm:pl-6">
          <div>
            <p className="text-xs font-semibold text-slate-600">Monto Planificado</p>
            <p className="mt-0.5 font-mono text-[22px] font-extrabold leading-tight text-[#0F2749] tabular-nums">
              {formatConsumoCompactMoney(summary.plannedMinor, summary.currency)}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-600">Reservado</p>
            <p className="mt-0.5 font-mono text-[22px] font-extrabold leading-tight text-[#0D63F3] tabular-nums">
              {formatConsumoCompactMoney(summary.reservedMinor, summary.currency)}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-600">Pendiente</p>
            <p className="mt-0.5 font-mono text-[22px] font-extrabold leading-tight text-[#EA7614] tabular-nums">
              {formatConsumoCompactMoney(summary.pendingMinor, summary.currency)}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
