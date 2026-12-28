import { BarChart3 } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { CURRENCIES, type Currency } from '../../types/finance';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import type {
  BudgetCategorySlice,
  BudgetSummaryResult,
  BudgetSummaryTimeframe,
} from '../../utils/presupuestosView';

interface BudgetCategoryDonutCardProps {
  summary: BudgetSummaryResult;
  currency: Currency;
  showCurrencyToggle: boolean;
  onCurrencyChange: (currency: Currency) => void;
  timeframe: BudgetSummaryTimeframe;
  onTimeframeChange: (timeframe: BudgetSummaryTimeframe) => void;
  onSelectCategory?: (category: string) => void;
}

export function BudgetCategoryDonutCard({
  summary,
  currency,
  showCurrencyToggle,
  onCurrencyChange,
  timeframe,
  onTimeframeChange,
  onSelectCategory,
}: BudgetCategoryDonutCardProps) {
  const usingLimits = summary.totalSpentMinor === 0 && summary.totalBudgetedMinor > 0;
  const centerValueMinor = usingLimits ? summary.totalBudgetedMinor : summary.totalSpentMinor;
  const centerLabel = usingLimits ? 'Presup.' : 'Gastado';

  const chartData = summary.slices.map((s) => ({
    name: s.category,
    value: usingLimits ? s.limitMinor : s.spentMinor,
    sharePercent: s.sharePercent,
    color: s.color,
    raw: s,
  }));

  return (
    <section
      aria-label="Resumen por Categoría"
      className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Resumen por Categoría
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {showCurrencyToggle && (
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
              {CURRENCIES.map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => onCurrencyChange(cur)}
                  className={`rounded-lg px-2 py-1 transition-colors cursor-pointer ${
                    currency === cur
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
              aria-label="Período del resumen por categoría"
              value={timeframe}
              onChange={(e) => onTimeframeChange(e.target.value as BudgetSummaryTimeframe)}
              className="h-8 appearance-none rounded-xl border border-slate-200 bg-white pr-7 pl-2.5 text-xs font-semibold text-[#0F2749] shadow-2xs hover:border-blue-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              <option value="this_month">Este Mes</option>
              <option value="prev_month">Mes Anterior</option>
              <option value="all">Todos los meses</option>
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[10px] text-slate-500">
              ▾
            </span>
          </div>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-xl bg-slate-50/70 px-4 py-10 text-center text-xs text-slate-500">
          No hay presupuestos ni consumos registrados para este período en {currency}.
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 py-1 sm:flex-row sm:gap-6">
          {/* Donut Chart */}
          <div className="relative h-[184px] w-[184px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={84}
                  paddingAngle={1.5}
                  startAngle={90}
                  endAngle={-270}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  onClick={(_data, idx) => {
                    const slice = chartData[idx];
                    if (slice && slice.name !== 'Otros') {
                      onSelectCategory?.(slice.name);
                    }
                  }}
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={entry.color}
                      className={entry.name !== 'Otros' ? 'cursor-pointer' : undefined}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number | string | ReadonlyArray<number | string> | undefined) => [
                    formatConsumoCompactMoney(Number(value ?? 0), currency),
                    usingLimits ? 'Presupuestado' : 'Gastado',
                  ]}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 10px 25px rgba(15, 39, 73, 0.12)',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Centered Readout */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-[15px] font-extrabold leading-tight text-[#0F2749] tabular-nums">
                {formatConsumoCompactMoney(centerValueMinor, currency)}
              </span>
              <span className="mt-0.5 text-[11px] font-semibold text-slate-500">
                {centerLabel}
              </span>
            </div>
          </div>

          {/* Stacked Legend */}
          <ul className="w-full min-w-0 flex-1 space-y-2.5 sm:max-w-[240px]">
            {summary.slices.map((slice: BudgetCategorySlice) => {
              const valueMinor = usingLimits ? slice.limitMinor : slice.spentMinor;
              const clickable = slice.category !== 'Otros' && Boolean(onSelectCategory);
              return (
                <li key={slice.category}>
                  <button
                    type="button"
                    disabled={!clickable}
                    onClick={() => clickable && onSelectCategory?.(slice.category)}
                    className={`flex w-full items-start gap-2.5 rounded-xl px-2 py-1 text-left transition-colors ${
                      clickable ? 'hover:bg-blue-50/70 cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    <span
                      className="mt-1 h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: slice.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-[#0F2749]">
                        {slice.category}
                      </p>
                      <p className="font-mono text-xs font-bold text-[#0F2749] tabular-nums">
                        {formatConsumoCompactMoney(valueMinor, currency)}{' '}
                        <span className="font-sans font-semibold text-slate-500">
                          ({slice.sharePercent}%)
                        </span>
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
