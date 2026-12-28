import { BarChart3 } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { Currency } from '../../types/finance';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import type { ReportCategorySlice } from '../../utils/reportesView';

interface ReportCategoryDonutCardProps {
  slices: ReportCategorySlice[];
  totalSpentMinor: number;
  currency: Currency;
  onSelectCategory: (category: string) => void;
}

export function ReportCategoryDonutCard({
  slices,
  totalSpentMinor,
  currency,
  onSelectCategory,
}: ReportCategoryDonutCardProps) {
  const chartData = slices.map((s) => ({
    name: s.category,
    value: s.amountMinor,
    sharePercent: s.sharePercent,
    color: s.color,
  }));

  const slicesTotalMinor = slices.reduce((sum, slice) => sum + slice.amountMinor, 0);
  const centerAmountMinor = slicesTotalMinor > 0 ? slicesTotalMinor : totalSpentMinor;

  return (
    <section
      aria-label="Reporte de Gastos por Categoría"
      className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-3 flex items-center gap-2">
        <BarChart3 className="h-5 w-5 text-[#1D63DC]" />
        <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
          Reporte de Gastos por Categoría
        </h2>
      </div>

      {chartData.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-xl bg-slate-50/70 px-4 py-10 text-center text-xs text-slate-500">
          No hay gastos contabilizados en este período ({currency}).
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
                    if (slice) onSelectCategory(slice.name);
                  }}
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} className="cursor-pointer" />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number | string | ReadonlyArray<number | string> | undefined) => [
                    formatConsumoCompactMoney(Number(value ?? 0), currency),
                    'Gastado',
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

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-[15px] font-extrabold leading-tight text-[#0F2749] tabular-nums">
                {formatConsumoCompactMoney(centerAmountMinor, currency)}
              </span>
              <span className="mt-0.5 text-[11px] font-semibold text-slate-500">
                Total Gastos
              </span>
            </div>
          </div>

          {/* Stacked Legend */}
          <ul className="w-full min-w-0 flex-1 space-y-2.5 sm:max-w-[230px]">
            {slices.map((slice) => (
              <li key={slice.category}>
                <button
                  type="button"
                  onClick={() => onSelectCategory(slice.category)}
                  className="flex w-full items-start gap-2.5 rounded-xl px-2 py-1 text-left transition-colors hover:bg-blue-50/70 cursor-pointer"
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
                      {formatConsumoCompactMoney(slice.amountMinor, currency)}{' '}
                      <span className="font-sans font-semibold text-slate-500">
                        ({slice.sharePercent}%)
                      </span>
                    </p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
