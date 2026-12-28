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
  formatPaymentAxisTick,
  type MonthlyPaymentBarItem,
} from '../../utils/pagosView';

interface MonthlyPaymentsBarCardProps {
  data: MonthlyPaymentBarItem[];
  currency: Currency;
  selectedPeriod: string;
  onSelectPeriod?: (period: string) => void;
}

export function MonthlyPaymentsBarCard({
  data,
  currency,
  selectedPeriod,
  onSelectPeriod,
}: MonthlyPaymentsBarCardProps) {
  const maxVal = Math.max(0, ...data.map((d) => d.amountMajor));
  const rawStep = (maxVal > 0 ? maxVal * 1.2 : currency === 'DOP' ? 10000 : 400) / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(1, rawStep))));
  const normalized = rawStep / magnitude;
  const niceFactor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  const tickStep = niceFactor * magnitude;
  const yDomainMax = tickStep * 4;
  const yTicks = [0, tickStep, tickStep * 2, tickStep * 3, yDomainMax];

  return (
    <section
      aria-label="Pagos Mensuales"
      className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Pagos Mensuales
          </h2>
        </div>

        <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8]">
          Últimos {data.length} meses · {currency}
        </span>
      </div>

      <div className="h-[228px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 26, right: 12, left: 0, bottom: 2 }}
            onClick={(state) => {
              const payload = (state as { activePayload?: { payload?: MonthlyPaymentBarItem }[] })
                ?.activePayload?.[0]?.payload;
              if (payload?.period && onSelectPeriod) {
                onSelectPeriod(payload.period);
              }
            }}
          >
            <defs>
              <linearGradient id="pagosBlueBar" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1D63DC" />
                <stop offset="100%" stopColor="#0D47C9" />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="monthLabel"
              tick={{ fontSize: 12, fill: '#0F2749', fontWeight: 600 }}
              axisLine={{ stroke: '#CBD5E1' }}
              tickLine={false}
            />
            <YAxis
              domain={[0, yDomainMax]}
              ticks={yTicks}
              tickFormatter={(val) => formatPaymentAxisTick(Number(val), currency)}
              tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
              width={68}
            />
            <Tooltip
              cursor={{ fill: 'rgba(29, 99, 220, 0.06)' }}
              contentStyle={{
                borderRadius: '12px',
                borderColor: '#E2E8F0',
                fontSize: '12px',
                boxShadow: '0 10px 25px -10px rgba(15, 39, 73, 0.18)',
              }}
              formatter={(value, _name, item) => {
                const minor = (item?.payload as MonthlyPaymentBarItem | undefined)?.amountMinor;
                if (typeof minor === 'number') {
                  return [formatConsumoCompactMoney(minor, currency), 'Pagado'];
                }
                return [
                  formatConsumoCompactMoney(Math.round(Number(value ?? 0) * 100), currency),
                  'Pagado',
                ];
              }}
              labelFormatter={(label, payload) => {
                const period = (payload?.[0]?.payload as MonthlyPaymentBarItem | undefined)?.period;
                return period === selectedPeriod ? `${label} (${period}) · Mes actual` : String(label);
              }}
            />
            <Bar
              dataKey="amountMajor"
              fill="url(#pagosBlueBar)"
              radius={[6, 6, 0, 0]}
              maxBarSize={72}
              isAnimationActive={false}
              className="cursor-pointer"
            >
              <LabelList
                dataKey="formattedValue"
                position="top"
                offset={6}
                formatter={(val: unknown) => {
                  const s = String(val ?? '');
                  if (s === 'RD$ 0' || s === 'US$ 0') return '';
                  return s;
                }}
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  fill: '#0F2749',
                }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
