import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  CreditCard as CreditCardIcon,
  FileText,
  Wallet,
} from 'lucide-react';
import {
  formatCountdownLabel,
  formatSpanishShortMonthBadge,
  type CalendarEventItem,
  type CalendarEventType,
} from '../../utils/calendarioView';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import { InlineCardBrandChip } from '../consumos/CategoryVisuals';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

interface CalendarEventModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  events: CalendarEventItem[];
  onClose: () => void;
  onQuickPayCard: (cardId: string) => void;
}

function getBadgeBg(type: CalendarEventType) {
  switch (type) {
    case 'cutoff':
      return 'bg-[#1D63DC] text-white';
    case 'due':
      return 'bg-[#F43F5E] text-white';
    case 'paid':
      return 'bg-[#16A34A] text-white';
    case 'other':
      return 'bg-[#F59E0B] text-white';
  }
}

function getCountdownPill(ev: CalendarEventItem) {
  if (ev.isSettled && ev.type === 'due') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (ev.isOverdue) {
    return 'bg-rose-100 text-rose-700 border-rose-200';
  }
  if (ev.type === 'due') {
    return 'bg-rose-50 text-rose-600 border-rose-100';
  }
  if (ev.type === 'cutoff') {
    return 'bg-blue-50 text-[#1D4ED8] border-blue-100';
  }
  if (ev.type === 'paid') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-100';
  }
  return 'bg-amber-50 text-amber-700 border-amber-100';
}

export function CalendarEventModal({
  open,
  title,
  subtitle,
  events,
  onClose,
  onQuickPayCard,
}: CalendarEventModalProps) {
  const navigate = useNavigate();

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[88dvh] max-w-lg flex-col overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15 [&>button]:hover:text-white">
        <div className="shrink-0 bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 text-white">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <CalendarDays className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="truncate text-lg font-bold text-white">
                {title}
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100/90">
                {subtitle || `${events.length} evento(s) programado(s)`}
              </DialogDescription>
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto bg-[#F8FAFC] p-4 space-y-3">
          {events.length === 0 ? (
            <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-8 text-center">
              <p className="text-sm font-semibold text-[#0F2749]">Sin eventos para esta fecha</p>
              <p className="mt-1 text-xs text-slate-500">
                Puedes registrar un pago a cualquiera de tus tarjetas desde aquí.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate('/pagos');
                }}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1D63DC] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5" />
                Ir a Pagos
              </button>
            </div>
          ) : (
            events.map((ev) => {
              const badge = formatSpanishShortMonthBadge(ev.date);
              return (
                <article
                  key={ev.id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl font-bold leading-none ${getBadgeBg(
                        ev.type,
                      )}`}
                    >
                      <span className="text-base tabular-nums">{badge.dayNum}</span>
                      <span className="mt-0.5 text-[10px] tracking-wider opacity-95">
                        {badge.monthShort}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#0F2749] leading-snug">
                          {ev.title}
                        </h3>
                        <span
                          className={`shrink-0 rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${getCountdownPill(
                            ev,
                          )}`}
                        >
                          {ev.isSettled && ev.type === 'due'
                            ? 'Al día'
                            : formatCountdownLabel(ev.daysFromToday)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{ev.subtitle}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {ev.cardBrand && <InlineCardBrandChip brand={ev.cardBrand} />}
                        {typeof ev.amountMinor === 'number' && ev.currency && (
                          <span className="font-mono text-xs font-bold text-[#0F2749] tabular-nums">
                            {formatConsumoCompactMoney(ev.amountMinor, ev.currency)}
                          </span>
                        )}
                        {ev.status && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            {ev.status}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quick connected actions */}
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                    {ev.cardId && (ev.type === 'due' || ev.type === 'cutoff') && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onQuickPayCard(ev.cardId!);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-3 text-xs font-semibold text-white transition-all hover:brightness-105 cursor-pointer"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        Registrar pago
                      </button>
                    )}
                    {ev.cardId && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate('/tarjetas');
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0F2749] hover:bg-slate-50 cursor-pointer"
                      >
                        <CreditCardIcon className="h-3.5 w-3.5 text-slate-500" />
                        Ver tarjeta
                      </button>
                    )}
                    {ev.type === 'cutoff' && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate('/estados-de-cuenta');
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0F2749] hover:bg-slate-50 cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5 text-slate-500" />
                        Estado de cuenta
                      </button>
                    )}
                    {ev.loanId && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate('/prestamos');
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-3 text-xs font-semibold text-white transition-all hover:brightness-105 cursor-pointer"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        Ver en Préstamos
                      </button>
                    )}
                    {(ev.type === 'paid' || ev.type === 'other') && !ev.loanId && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate(ev.id.startsWith('inc_') ? '/ingresos' : '/pagos');
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0F2749] hover:bg-slate-50 cursor-pointer"
                      >
                        Ir al módulo
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
