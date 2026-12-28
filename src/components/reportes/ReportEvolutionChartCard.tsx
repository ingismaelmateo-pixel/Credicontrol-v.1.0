import { TrendingUp } from 'lucide-react';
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
import { formatShortBarValue, type ReportEvolutionBarPoint } from '../../utils/reportesView';

interface ReportEvolutionChartCardProps {
  data: ReportEvolutionBarPoint[];
  currency: Currency;
  selectedPeriod: string;
  onSelectPeriod: (period: string) => void;
}

function renderGroupedBarLabel(props: {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  value?: unknown;
}) {
  const numVal = Number(props.value ?? 0);
  const label = formatShortBarValue(numVal);
  if (!label) return null;
  const x = Number(props.x ?? 0) + Number(props.width ?? 0) / 2;
  const y = Number(props.y ?? 0) - 6;
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      fill="#0F2749"
      fontSize={10}
      fontWeight={700}
      fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    >
      {label}
    </text>
  );
}

export function ReportEvolutionChartCard({
  data,
  currency,
  onSelectPeriod,
}: ReportEvolutionChartCardProps) {
  const maxVal = data.reduce(
    (m, d) => Math.max(m, d.ingresos, d.gastos),
    0,
  );
  const yDomainMax = maxVal > 0 ? Math.ceil((maxVal * 1.2) / 1000) * 1000 : 80000;

  return (
    <section
      aria-label="Evolución Financiera"
      className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Evolución Financiera
          </h2>
        </div>

        <div className="flex items-center gap-3.5 text-xs font-semibold text-[#0F2749]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0D63F3]" />
            Ingresos
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#10B954]" />
            Gastos
          </span>
        </div>
      </div>

      <div className="min-h-[215px] w-full flex-1">
        <ResponsiveContainer width="100%" height={225}>
          <BarChart
            data={data}
            margin={{ top: 20, right: 8, left: -12, bottom: 2 }}
            barGap={4}
            barCategoryGap="24%"
            onClick={(state) => {
              const idx = typeof state?.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1;
              const clicked = data[idx];
              if (clicked) onSelectPeriod(clicked.period);
            }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis
              dataKey="label"
              axisLine={{ stroke: '#CBD5E1' }}
              tickLine={false}
              tick={{ fill: '#0F2749', fontSize: 12, fontWeight: 600 }}
            />
            <YAxis
              domain={[0, yDomainMax]}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatShortBarValue(Number(v)) || '0'}
              tick={{ fill: '#0F2749', fontSize: 11, fontWeight: 600 }}
              width={48}
            />
            <Tooltip
              cursor={{ fill: 'rgba(29, 99, 220, 0.06)' }}
              formatter={(value: number | string | ReadonlyArray<number | string> | undefined, name: string | number | undefined) => [
                formatConsumoCompactMoney(Math.round(Number(value ?? 0) * 100), currency),
                name === 'ingresos' ? 'Ingresos' : 'Gastos',
              ]}
              contentStyle={{
                borderRadius: '12px',
                border: '1px solid #E2E8F0',
                boxShadow: '0 10px 25px rgba(15, 39, 73, 0.12)',
                fontSize: '12px',
              }}
            />
            <Bar
              dataKey="ingresos"
              name="ingresos"
              fill="#0D63F3"
              radius={[6, 6, 0, 0]}
              maxBarSize={28}
              className="cursor-pointer"
            >
              <LabelList dataKey="ingresos" content={renderGroupedBarLabel} />
            </Bar>
            <Bar
              dataKey="gastos"
              name="gastos"
              fill="#10B954"
              radius={[6, 6, 0, 0]}
              maxBarSize={28}
              className="cursor-pointer"
            >
              <LabelList dataKey="gastos" content={renderGroupedBarLabel} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
