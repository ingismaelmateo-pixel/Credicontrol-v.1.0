import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  CALENDAR_WEEKDAYS_SUN_FIRST,
  formatMonthTitle,
  type CalendarEventItem,
  type CalendarEventType,
  type CalendarGridCell,
} from '../../utils/calendarioView';
import { InlineCardBrandChip } from '../consumos/CategoryVisuals';

interface CalendarMonthGridProps {
  period: string;
  todayIso: string;
  selectedDate: string | null;
  cells: CalendarGridCell[];
  eventsByIso: Map<string, CalendarEventItem[]>;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onGoToday: () => void;
  onSelectDay: (iso: string) => void;
  onSelectEvent: (event: CalendarEventItem) => void;
}

function getChipStyle(type: CalendarEventType) {
  switch (type) {
    case 'cutoff':
      return 'bg-[#DCE8FD] text-[#0F2749] hover:bg-[#CBE0FC]';
    case 'due':
      return 'bg-[#FDE4E4] text-[#9F1239] hover:bg-[#FBD1D1]';
    case 'paid':
      return 'bg-[#DCFCE7] text-[#14532D] hover:bg-[#BBF7D0]';
    case 'other':
      return 'bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]';
  }
}

function getDotColor(type: CalendarEventType) {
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

export function CalendarMonthGrid({
  period,
  todayIso,
  selectedDate,
  cells,
  eventsByIso,
  onPrevMonth,
  onNextMonth,
  onGoToday,
  onSelectDay,
  onSelectEvent,
}: CalendarMonthGridProps) {
  return (
    <section
      aria-label={`Calendario de ${formatMonthTitle(period)}`}
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs"
    >
      {/* Top Toolbar matching reference mockup */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 sm:px-5">
        <div className="inline-flex overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
          <button
            type="button"
            aria-label="Mes anterior"
            onClick={onPrevMonth}
            className="flex h-9 w-9 items-center justify-center border-r border-slate-200 text-[#0F2749] transition-colors hover:bg-slate-50 cursor-pointer"
          >
            <ChevronLeft className="h-4.5 w-4.5 stroke-[2.25]" />
          </button>
          <button
            type="button"
            aria-label="Mes siguiente"
            onClick={onNextMonth}
            className="flex h-9 w-9 items-center justify-center text-[#0F2749] transition-colors hover:bg-slate-50 cursor-pointer"
          >
            <ChevronRight className="h-4.5 w-4.5 stroke-[2.25]" />
          </button>
        </div>

        <h2 className="text-center text-lg font-extrabold tracking-tight text-[#0F2749] sm:text-[22px]">
          {formatMonthTitle(period)}
        </h2>

        <button
          type="button"
          onClick={onGoToday}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-semibold text-[#0F2749] shadow-2xs transition-colors hover:bg-blue-50 hover:border-blue-200 cursor-pointer"
        >
          <CalendarDays className="h-4 w-4 text-[#0F2749]" />
          <span>Hoy</span>
        </button>
      </div>

      {/* Weekday Header Strip */}
      <div className="grid grid-cols-7 border-y border-slate-200/90 bg-[#E6EFFC] text-center">
        {CALENDAR_WEEKDAYS_SUN_FIRST.map((dayName) => (
          <div
            key={dayName}
            className="py-2 text-[11px] font-bold tracking-wide text-[#0F2749] sm:text-xs"
          >
            {dayName}
          </div>
        ))}
      </div>

      {/* Calendar Day Matrix */}
      <div className="grid flex-1 grid-cols-7 divide-x divide-y divide-slate-200/80 border-b border-slate-200/80">
        {cells.map((cell) => {
          const evs = eventsByIso.get(cell.iso) ?? [];
          const isToday = cell.iso === todayIso;
          const isSelected = cell.iso === selectedDate;
          const hasCutoff = evs.some((e) => e.type === 'cutoff');
          const visibleEvs = evs.slice(0, 2);
          const extraCount = evs.length - visibleEvs.length;

          return (
            <div
              key={cell.iso}
              role="button"
              tabIndex={0}
              data-date={cell.iso}
              aria-label={`${cell.iso}${evs.length > 0 ? `, ${evs.length} evento(s)` : ''}`}
              onClick={() => onSelectDay(cell.iso)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectDay(cell.iso);
                }
              }}
              className={`group relative flex min-h-[68px] flex-col p-1 text-left transition-colors sm:min-h-[96px] sm:p-1.5 cursor-pointer ${
                isSelected
                  ? 'bg-blue-50/75 ring-1 ring-inset ring-blue-400'
                  : isToday
                    ? 'bg-blue-50/45'
                    : cell.inCurrentMonth
                      ? 'bg-white hover:bg-slate-50/80'
                      : 'bg-slate-50/45 hover:bg-slate-100/50'
              }`}
            >
              <div className="flex items-center justify-between gap-1 px-0.5">
                <span
                  className={`font-mono text-[11px] font-bold tabular-nums sm:text-[13px] ${
                    !cell.inCurrentMonth
                      ? 'text-slate-400 font-medium'
                      : isToday
                        ? 'inline-flex h-5.5 min-w-[22px] items-center justify-center rounded-md bg-[#1D63DC] px-1 text-white'
                        : 'text-[#0F2749]'
                  }`}
                >
                  {cell.day}
                </span>

                {cell.inCurrentMonth && hasCutoff && !isToday && (
                  <span
                    className="hidden h-2 w-2 shrink-0 rounded-full bg-[#2563EB] sm:inline-block"
                    aria-hidden="true"
                  />
                )}
              </div>

              {/* Mobile Compact Dots */}
              {evs.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1 px-0.5 sm:hidden">
                  {evs.slice(0, 4).map((ev) => (
                    <span
                      key={ev.id}
                      className={`h-2 w-2 rounded-full ${getDotColor(ev.type)}`}
                    />
                  ))}
                  {evs.length > 4 && (
                    <span className="text-[9px] font-bold text-slate-500">+{evs.length - 4}</span>
                  )}
                </div>
              )}

              {/* Desktop / Tablet Event Pills matching reference mockup */}
              {evs.length > 0 && (
                <div className="mt-1 hidden flex-col gap-1 sm:flex">
                  {visibleEvs.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEvent(ev);
                      }}
                      title={`${ev.title} — ${ev.subtitle}`}
                      className={`flex w-full items-center gap-0.5 rounded-lg px-1 py-1 text-left transition-all cursor-pointer ${getChipStyle(
                        ev.type,
                      )}`}
                    >
                      {ev.cardBrand ? (
                        <span className="shrink-0 origin-left scale-[0.62] -mr-3">
                          <InlineCardBrandChip brand={ev.cardBrand} />
                        </span>
                      ) : (
                        <span
                          className={`mx-0.5 h-2 w-2 shrink-0 rounded-full ${getDotColor(ev.type)}`}
                        />
                      )}
                      <span className="min-w-0 flex-1 leading-[1.12]">
                        <span className="block truncate text-[10px] font-bold">
                          {ev.chipTitle}
                        </span>
                        <span className="block truncate text-[8.5px] font-semibold tracking-tight opacity-85">
                          {ev.chipSubtitle}
                        </span>
                      </span>
                    </button>
                  ))}

                  {extraCount > 0 && (
                    <span className="px-1 text-[10px] font-semibold text-[#1D4ED8]">
                      +{extraCount} más
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
