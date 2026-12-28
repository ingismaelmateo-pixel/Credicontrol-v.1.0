import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Currency } from '../../types/finance';
import type { ReserveRecord } from '../../types/planning';
import {
  buildReserveCalendarDays,
  formatReserveMonthTitle,
} from '../../utils/reservasView';

interface ReserveCalendarCardProps {
  period: string;
  onShiftMonth: (delta: number) => void;
  reserves: ReserveRecord[];
  currency: Currency;
  onSelectReserve: (reserve: ReserveRecord) => void;
}

const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export function ReserveCalendarCard({
  period,
  onShiftMonth,
  reserves,
  currency,
  onSelectReserve,
}: ReserveCalendarCardProps) {
  const days = buildReserveCalendarDays({ period, reserves, currency });

  return (
    <section
      aria-label="Calendario de Reservas"
      className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Calendario de Reservas
          </h2>
        </div>

        <Link
          to="/calendario"
          className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63DC] transition-colors hover:text-[#0F2749] whitespace-nowrap"
        >
          <span>Ver Calendario</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Month Stepper */}
      <div className="mb-2.5 flex items-center justify-center gap-3">
        <button
          type="button"
          aria-label="Mes anterior"
          onClick={() => onShiftMonth(-1)}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#1D63DC] transition-colors hover:bg-blue-50 cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="min-w-[120px] text-center text-sm font-bold text-[#0F2749]">
          {formatReserveMonthTitle(period)}
        </span>
        <button
          type="button"
          aria-label="Mes siguiente"
          onClick={() => onShiftMonth(1)}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#1D63DC] transition-colors hover:bg-blue-50 cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Compact Grid */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80">
        <div className="grid grid-cols-7 bg-[#EBF2FE] text-center text-[11px] font-bold text-[#1D4ED8]">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1.5">
              {w}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 bg-white text-center text-xs">
          {days.map((cell, idx) => {
            const hasReserves = cell.reserves.length > 0;
            const titleText = hasReserves
              ? cell.reserves.map((r) => r.name).join(' · ')
              : undefined;

            return (
              <div
                key={`${cell.isCurrentMonth ? cell.isoDate : `pad-${idx}`}`}
                className="flex h-10 items-center justify-center"
              >
                {!cell.isCurrentMonth ? (
                  <span className="text-[11px] text-slate-300">{cell.day}</span>
                ) : hasReserves ? (
                  <button
                    type="button"
                    title={titleText}
                    onClick={() => onSelectReserve(cell.reserves[0])}
                    className="group flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                  >
                    <span
                      className={`flex h-6.5 w-6.5 items-center justify-center rounded-full text-xs font-bold transition-transform group-hover:scale-110 ${
                        cell.allCovered
                          ? 'bg-[#DCFCE7] text-[#14532D] ring-1 ring-emerald-300'
                          : 'bg-[#0D63F3] text-white shadow-xs'
                      }`}
                    >
                      {cell.day}
                    </span>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        cell.allCovered ? 'bg-[#16A34A]' : 'bg-[#0D63F3]'
                      }`}
                    />
                  </button>
                ) : (
                  <span className="font-semibold text-[#0F2749]">{cell.day}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
