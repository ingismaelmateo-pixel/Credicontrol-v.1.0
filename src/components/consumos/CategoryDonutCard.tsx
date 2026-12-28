import { BarChart3 } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { Currency } from '../../types/finance';
import {
  formatConsumoCompactMoney,
  getShortCategoryLabel,
  type CategoryDistributionItem,
} from '../../utils/consumosView';
import { getCategoryIconMeta } from './CategoryVisuals';

interface CategoryDonutCardProps {
  items: CategoryDistributionItem[];
  totalMinor: number;
  currency: Currency;
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
}

export function CategoryDonutCard({
  items,
  totalMinor,
  currency,
  selectedCategory,
  onSelectCategory,
}: CategoryDonutCardProps) {
  return (
    <section
      aria-label="Gastos por Categoría"
      className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Gastos por Categoría
          </h2>
        </div>
        {selectedCategory !== 'ALL' && (
          <button
            type="button"
            onClick={() => onSelectCategory('ALL')}
            className="text-xs font-semibold text-[#1D63DC] hover:underline cursor-pointer"
          >
            Mostrar todas
          </button>
        )}
      </div>

      {items.length === 0 || totalMinor === 0 ? (
        <div className="flex h-[220px] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-xs text-slate-500">
          Aún no hay consumos registrados en {currency} para este mes.
        </div>
      ) : (
        <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[188px_minmax(0,1fr)]">
          {/* Donut Chart */}
          <div className="relative mx-auto h-[184px] w-[184px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={items}
                  dataKey="amountMinor"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={82}
                  paddingAngle={1.8}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                >
                  {items.map((entry) => {
                    const isDimmed =
                      selectedCategory !== 'ALL' && selectedCategory !== entry.category;
                    return (
                      <Cell
                        key={entry.category}
                        fill={entry.color}
                        fillOpacity={isDimmed ? 0.35 : 1}
                        className="cursor-pointer outline-none transition-opacity"
                        onClick={() =>
                          onSelectCategory(
                            selectedCategory === entry.category ? 'ALL' : entry.category,
                          )
                        }
                      />
                    );
                  })}
                </Pie>
                <Tooltip
                  formatter={(value: unknown) =>
                    formatConsumoCompactMoney(Number(value ?? 0), currency)
                  }
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                    boxShadow: '0 8px 20px -6px rgba(15, 39, 73, 0.18)',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Center Total Label */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              <span className="whitespace-nowrap font-mono text-[15px] font-extrabold text-[#0F2749] tabular-nums">
                {formatConsumoCompactMoney(totalMinor, currency)}
              </span>
              <span className="text-[11px] font-medium text-slate-500">Este Mes</span>
            </div>
          </div>

          {/* Clickable Category Legend */}
          <ul className="space-y-1" aria-label="Leyenda de categorías">
            {items.map((entry) => {
              const { Icon, colorClass } = getCategoryIconMeta(entry.category);
              const isSelected = selectedCategory === entry.category;
              return (
                <li key={entry.category}>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectCategory(isSelected ? 'ALL' : entry.category)
                    }
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: entry.color }}
                        aria-hidden="true"
                      />
                      <Icon className={`h-4 w-4 shrink-0 ${colorClass}`} />
                      <span className="truncate text-[13px] font-medium text-[#0F2749]">
                        {getShortCategoryLabel(entry.category)}
                      </span>
                    </span>
                    <span className="shrink-0 whitespace-nowrap font-mono text-[13px] font-semibold text-[#0F2749] tabular-nums">
                      {entry.sharePercent.toFixed(1)}%
                    </span>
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
