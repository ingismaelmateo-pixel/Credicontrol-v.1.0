import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalendarEventType, CalendarYearMonthSummary } from '../../utils/calendarioView';

interface CalendarYearGridProps {
  year: number;
  selectedPeriod: string;
  todayIso: string;
  months: CalendarYearMonthSummary[];
  onPrevYear: () => void;
  onNextYear: () => void;
  onGoToday: () => void;
  onSelectMonth: (period: string) => void;
}

function getDotBg(type: CalendarEventType) {
  switch (type) {
    case 'cutoff':
      return 'bg-[#2563EB]';
    case 'due':
      return 'bg-[#EF4444]';
    case 'paid':
      return 'bg-[#16A34A]';
    case 'other':
      return 'bg-[#F59E0B]';
  }
}

export function CalendarYearGrid({
  year,
  selectedPeriod,
  todayIso,
  months,
  onPrevYear,
  onNextYear,
  onGoToday,
  onSelectMonth,
}: CalendarYearGridProps) {
  const todayPeriod = todayIso.slice(0, 7);

  return (
    <section
      aria-label={`Resumen anual ${year}`}
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3 sm:px-5">
        <div className="inline-flex overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
          <button
            type="button"
            aria-label="Año anterior"
            onClick={onPrevYear}
            className="flex h-9 w-9 items-center justify-center border-r border-slate-200 text-[#0F2749] transition-colors hover:bg-slate-50 cursor-pointer"
          >
            <ChevronLeft className="h-4.5 w-4.5 stroke-[2.25]" />
          </button>
          <button
            type="button"
            aria-label="Año siguiente"
            onClick={onNextYear}
            className="flex h-9 w-9 items-center justify-center text-[#0F2749] transition-colors hover:bg-slate-50 cursor-pointer"
          >
            <ChevronRight className="h-4.5 w-4.5 stroke-[2.25]" />
          </button>
        </div>

        <h2 className="text-center text-lg font-extrabold tracking-tight text-[#0F2749] sm:text-[22px]">
          Año {year}
        </h2>

        <button
          type="button"
          onClick={onGoToday}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-semibold text-[#0F2749] shadow-2xs transition-colors hover:bg-blue-50 cursor-pointer"
        >
          <CalendarDays className="h-4 w-4 text-[#0F2749]" />
          <span>Hoy</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
        {months.map((m) => {
          const isSelected = m.period === selectedPeriod;
          const isCurrent = m.period === todayPeriod;
          const totalDaysArr = Array.from({ length: m.firstWeekdaySun + m.totalDays }, (_, i) =>
            i < m.firstWeekdaySun ? null : i - m.firstWeekdaySun + 1,
          );

          return (
            <button
              key={m.period}
              type="button"
              onClick={() => onSelectMonth(m.period)}
              className={`flex flex-col rounded-xl border p-3 text-left transition-all hover:border-blue-300 hover:shadow-xs cursor-pointer ${
                isSelected
                  ? 'border-[#1D63DC] bg-blue-50/40 ring-1 ring-blue-200'
                  : isCurrent
                    ? 'border-blue-200 bg-white'
                    : 'border-slate-200/80 bg-white'
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0F2749]">{m.label}</span>
                <div className="flex items-center gap-1.5 text-[10px] font-semibold tabular-nums">
                  {m.dueCount > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-rose-600">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
                      {m.dueCount}
                    </span>
                  )}
                  {m.cutoffCount > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-blue-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
                      {m.cutoffCount}
                    </span>
                  )}
                  {m.paidCount > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-emerald-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                      {m.paidCount}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-7 gap-y-0.5 text-center text-[9px] text-slate-400 font-semibold mb-1">
                {['D', 'L', 'M', 'M', 'J', 'V', 'S'].map((d, idx) => (
                  <span key={`${m.period}-${idx}`}>{d}</span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-1 text-center text-[10px]">
                {totalDaysArr.map((day, idx) => {
                  const types = day ? m.eventTypesByDay.get(day) : undefined;
                  const priority: CalendarEventType | null = types
                    ? types.has('due')
                      ? 'due'
                      : types.has('cutoff')
                        ? 'cutoff'
                        : types.has('paid')
                          ? 'paid'
                          : 'other'
                    : null;

                  return (
                    <div
                      key={`${m.period}-cell-${idx}`}
                      className="flex flex-col items-center justify-center"
                    >
                      <span
                        className={`font-mono leading-none tabular-nums ${
                          !day
                            ? 'text-transparent'
                            : priority
                              ? 'font-bold text-[#0F2749]'
                              : 'text-slate-500'
                        }`}
                      >
                        {day ?? '0'}
                      </span>
                      <span className="mt-0.5 h-1 w-1">
                        {priority && (
                          <span className={`block h-1 w-1 rounded-full ${getDotBg(priority)}`} />
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
