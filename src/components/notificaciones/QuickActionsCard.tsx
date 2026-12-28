import { BarChart3, CalendarDays, SlidersHorizontal, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';

interface QuickActionsCardProps {
  onOpenPreferences: () => void;
}

export function QuickActionsCard({ onOpenPreferences }: QuickActionsCardProps) {
  return (
    <section
      aria-label="Acciones Rápidas"
      className="rounded-2xl border border-slate-200/80 bg-[#F4F7FC] p-4 shadow-xs sm:p-5"
    >
      <div className="mb-3.5 flex items-center gap-2">
        <Zap className="h-5 w-5 fill-[#1D63DC] text-[#1D63DC]" />
        <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
          Acciones Rápidas
        </h2>
      </div>

      <div className="space-y-2.5">
        <Link
          to="/calendario"
          className="flex h-10.5 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200/90 bg-white px-4 text-xs font-bold text-[#0F2749] shadow-2xs transition-all hover:border-blue-300 hover:bg-[#EBF2FE]/70"
        >
          <CalendarDays className="h-4 w-4 text-[#1D63DC]" />
          Ver Calendario
        </Link>

        <Link
          to="/reportes"
          className="flex h-10.5 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200/90 bg-white px-4 text-xs font-bold text-[#0F2749] shadow-2xs transition-all hover:border-blue-300 hover:bg-[#EBF2FE]/70"
        >
          <BarChart3 className="h-4 w-4 text-[#1D63DC]" />
          Ver Reportes
        </Link>

        <button
          type="button"
          onClick={onOpenPreferences}
          className="flex h-10.5 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200/90 bg-white px-4 text-xs font-bold text-[#0F2749] shadow-2xs transition-all hover:border-blue-300 hover:bg-[#EBF2FE]/70 cursor-pointer"
        >
          <SlidersHorizontal className="h-4 w-4 text-[#1D63DC]" />
          Gestionar Preferencias
        </button>
      </div>
    </section>
  );
}
