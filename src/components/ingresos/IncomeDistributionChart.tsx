import { DollarSign } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { Currency } from '../../types/finance';
import type { IncomeCategory } from '../../types/planning';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import type { IncomeCategorySlice } from '../../utils/ingresosView';

interface IncomeDistributionChartProps {
  slices: IncomeCategorySlice[];
  currency: Currency;
  selectedCategory: 'ALL' | IncomeCategory;
  onSelectCategory: (category: 'ALL' | IncomeCategory) => void;
}

interface PieLabelArgs {
  cx?: number;
  cy?: number;
  midAngle?: number;
  innerRadius?: number;
  outerRadius?: number;
  percent?: number;
}

function renderInsidePercentLabel({
  cx = 0,
  cy = 0,
  midAngle = 0,
  innerRadius = 0,
  outerRadius = 0,
  percent = 0,
  payload,
}: PieLabelArgs & { payload?: { percent?: number } }) {
  const raw = typeof payload?.percent === 'number' ? payload.percent : percent * 100;
  const pct = Math.round(raw > 100 ? raw / 100 : raw);
  if (pct < 9) return null;
  const RADIAN = Math.PI / 180;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.56;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);

  return (
    <text
      x={x}
      y={y}
      fill="#FFFFFF"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={13}
      fontWeight={800}
    >
      {`${pct}%`}
    </text>
  );
}

export function IncomeDistributionChart({
  slices,
  currency,
  selectedCategory,
  onSelectCategory,
}: IncomeDistributionChartProps) {
  return (
    <section
      aria-label="Distribución por Tipo"
      className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1D63DC] text-white">
            <DollarSign className="h-3.5 w-3.5 stroke-[2.75]" />
          </span>
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Distribución por Tipo
          </h2>
        </div>

        {selectedCategory !== 'ALL' && (
          <button
            type="button"
            onClick={() => onSelectCategory('ALL')}
            className="rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-bold text-[#1D63DC] hover:bg-blue-100 cursor-pointer"
          >
            Ver todos
          </button>
        )}
      </div>

      {slices.length === 0 ? (
        <div className="flex flex-1 min-h-[220px] flex-col items-center justify-center rounded-xl bg-slate-50/70 px-4 text-center">
          <DollarSign className="h-8 w-8 text-slate-300" />
          <p className="mt-2 text-xs font-semibold text-slate-600">
            Sin ingresos recibidos para distribuir
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Cambia el período o marca un ingreso como recibido.
          </p>
        </div>
      ) : (
        <div className="grid flex-1 grid-cols-1 items-center gap-4 sm:grid-cols-[1.05fr_1fr]">
          <div className="mx-auto h-[215px] w-full max-w-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="amountMajor"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  innerRadius={0}
                  outerRadius={94}
                  startAngle={90}
                  endAngle={-270}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  labelLine={false}
                  label={renderInsidePercentLabel}
                  isAnimationActive={false}
                  onClick={(_data, index) => {
                    const entry = slices[index];
                    if (!entry) return;
                    onSelectCategory(
                      selectedCategory === entry.category ? 'ALL' : entry.category,
                    );
                  }}
                >
                  {slices.map((s) => (
                    <Cell
                      key={s.category}
                      fill={s.color}
                      fillOpacity={
                        selectedCategory === 'ALL' || selectedCategory === s.category ? 1 : 0.35
                      }
                      style={{ cursor: 'pointer' }}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #DBEAFE',
                    boxShadow: '0 8px 24px rgba(15, 39, 73, 0.12)',
                    fontSize: '12px',
                    fontWeight: 600,
                  }}
                  formatter={(_value, _name, item) => {
                    const payload = item?.payload as IncomeCategorySlice | undefined;
                    return [
                      `${formatConsumoCompactMoney(payload?.amountMinor ?? 0, currency)} (${payload?.percent ?? 0}%)`,
                      payload?.category ?? '',
                    ];
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul className="space-y-3">
            {slices.map((slice) => {
              const active = selectedCategory === slice.category;
              return (
                <li key={slice.category}>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectCategory(active ? 'ALL' : slice.category)
                    }
                    className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                      active ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: slice.color }}
                    />
                    <div className="min-w-0 leading-tight">
                      <p className="truncate text-xs font-bold text-[#0F2749]">
                        {slice.category}
                      </p>
                      <p className="mt-0.5 font-mono text-[13px] font-extrabold text-[#0F2749] tabular-nums">
                        {formatConsumoCompactMoney(slice.amountMinor, currency)}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        ({slice.percent}%)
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
