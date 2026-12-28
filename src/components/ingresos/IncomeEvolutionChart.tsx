import { BarChart3 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Currency } from '../../types/finance';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import {
  computeIncomeAxisScale,
  formatIncomeCompactAxisTick,
  type MonthlyIncomeBarItem,
} from '../../utils/ingresosView';

interface IncomeEvolutionChartProps {
  data: MonthlyIncomeBarItem[];
  currency: Currency;
  monthCount: 3 | 6 | 12;
  onMonthCountChange: (count: 3 | 6 | 12) => void;
  showCurrencyToggle: boolean;
  onCurrencyChange: (currency: Currency) => void;
}

export function IncomeEvolutionChart({
  data,
  currency,
  monthCount,
  onMonthCountChange,
  showCurrencyToggle,
  onCurrencyChange,
}: IncomeEvolutionChartProps) {
  const maxMajor = data.reduce((max, item) => Math.max(max, item.amountMajor), 0);
  const { domainMax, ticks } = computeIncomeAxisScale(maxMajor);
  const hasAnyValue = data.some((d) => d.amountMinor > 0);

  return (
    <section
      aria-label="Evolución de Ingresos"
      className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Evolución de Ingresos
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
              aria-label="Rango de meses del gráfico"
              value={monthCount}
              onChange={(e) => onMonthCountChange(Number(e.target.value) as 3 | 6 | 12)}
              className="h-9 appearance-none rounded-xl border border-slate-200 bg-white pr-7 pl-3 text-xs font-semibold text-[#0F2749] shadow-2xs hover:border-blue-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              <option value={3}>Últimos 3 meses</option>
              <option value={6}>Últimos 6 meses</option>
              <option value={12}>Últimos 12 meses</option>
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-slate-500">
              ▾
            </span>
          </div>
        </div>
      </div>

      {!hasAnyValue ? (
        <div className="flex flex-1 min-h-[220px] flex-col items-center justify-center rounded-xl bg-slate-50/70 px-4 text-center">
          <BarChart3 className="h-8 w-8 text-slate-300" />
          <p className="mt-2 text-xs font-semibold text-slate-600">
            Sin ingresos recibidos en este período ({currency})
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Registra o confirma un ingreso como recibido para ver la evolución mensual.
          </p>
        </div>
      ) : (
        <div className="h-[245px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 26, right: 18, left: 0, bottom: 2 }}>
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="monthLabel"
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
                tick={{ fill: '#334155', fontSize: 12, fontWeight: 600 }}
              />
              <YAxis
                domain={[0, domainMax]}
                ticks={ticks}
                width={52}
                axisLine={false}
                tickLine={false}
                tickFormatter={formatIncomeCompactAxisTick}
                tick={{ fill: '#334155', fontSize: 11.5, fontWeight: 600 }}
              />
              <Tooltip
                cursor={{ fill: '#EFF6FF' }}
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #DBEAFE',
                  boxShadow: '0 8px 24px rgba(15, 39, 73, 0.12)',
                  fontSize: '12px',
                  fontWeight: 600,
                }}
                formatter={(_value, _name, item) => {
                  const payload = item?.payload as MonthlyIncomeBarItem | undefined;
                  return [
                    formatConsumoCompactMoney(payload?.amountMinor ?? 0, currency),
                    'Recibido',
                  ];
                }}
              />
              <Bar
                dataKey="amountMajor"
                fill="#0D63F3"
                radius={[6, 6, 0, 0]}
                maxBarSize={monthCount >= 12 ? 32 : 58}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="formattedValue"
                  position="top"
                  content={(props) => {
                    const x = Number(props.x ?? 0);
                    const y = Number(props.y ?? 0);
                    const width = Number(props.width ?? 0);
                    const value = String(props.value ?? '');
                    if (!value || value.endsWith(' 0')) return null;
                    return (
                      <text
                        x={x + width / 2}
                        y={y - 7}
                        textAnchor="middle"
                        fill="#0F2749"
                        fontSize={monthCount >= 12 ? 9.5 : 11}
                        fontWeight={700}
                      >
                        {value}
                      </text>
                    );
                  }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
