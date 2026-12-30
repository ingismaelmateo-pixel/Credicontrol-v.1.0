import {
  BarChart3,
  CalendarDays,
  ChevronRight,
  Filter,
  Handshake,
  PieChart,
  TrendingUp,
} from 'lucide-react';
import type { ReportPresetKey } from '../../utils/reportesView';

interface ReportAvailableListCardProps {
  onSelectPreset: (preset: ReportPresetKey) => void;
}

const PRESET_ITEMS: Array<{
  key: ReportPresetKey;
  title: string;
  subtitle: string;
  Icon: typeof BarChart3;
}> = [
  {
    key: 'general',
    title: 'Reporte General',
    subtitle: 'Resumen completo de tus finanzas',
    Icon: BarChart3,
  },
  {
    key: 'categoria',
    title: 'Gastos por Categoría',
    subtitle: 'Detalle de tus gastos por categoría',
    Icon: PieChart,
  },
  {
    key: 'ingresos_gastos',
    title: 'Ingresos y Gastos',
    subtitle: 'Comparativo de ingresos y gastos',
    Icon: TrendingUp,
  },
  {
    key: 'calendario',
    title: 'Calendario Financiero',
    subtitle: 'Tus vencimientos y pagos',
    Icon: CalendarDays,
  },
  {
    key: 'endeudamiento',
    title: 'Reporte de Endeudamiento',
    subtitle: 'Préstamos, deudas, tasas y tarjetas',
    Icon: Handshake,
  },
];

export function ReportAvailableListCard({ onSelectPreset }: ReportAvailableListCardProps) {
  return (
    <section
      aria-label="Reportes Disponibles"
      className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-3 flex items-center gap-2">
        <Filter className="h-5 w-5 text-[#1D63DC]" />
        <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
          Reportes Disponibles
        </h2>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-2.5">
        {PRESET_ITEMS.map(({ key, title, subtitle, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => onSelectPreset(key)}
            className="group flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/40 px-3.5 py-2.5 text-left transition-all hover:border-blue-300 hover:bg-[#EBF2FE]/55 cursor-pointer"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EBF2FE] text-[#1D63DC] transition-colors group-hover:bg-[#1D63DC] group-hover:text-white">
                <Icon className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-bold text-[#0F2749]">{title}</p>
                <p className="truncate text-xs text-slate-500">{subtitle}</p>
              </div>
            </div>
            <ChevronRight className="h-4.5 w-4.5 shrink-0 text-[#1D63DC] transition-transform group-hover:translate-x-0.5" />
          </button>
        ))}
      </div>
    </section>
  );
}
