import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  MailOpen,
  MoreVertical,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { NotificationRecord } from '../../types/notification';
import {
  formatNotificationTimestamp,
  getNotificationBadgeMeta,
  type NotificationBadgeMeta,
  type NotificationsFilterOption,
} from '../../utils/notificacionesView';

interface NotificationsListCardProps {
  items: NotificationRecord[];
  filter: NotificationsFilterOption;
  onFilterChange: (filter: NotificationsFilterOption) => void;
  evaluating: boolean;
  onEvaluateAlerts: () => void;
  onToggleRead: (item: NotificationRecord) => void;
  onDelete: (item: NotificationRecord) => void;
}

const PAGE_SIZE = 6;

const BADGE_CLASSES: Record<NotificationBadgeMeta['variant'], string> = {
  critical: 'border-rose-200 bg-rose-50 text-rose-700',
  reminder: 'border-sky-200 bg-sky-50 text-[#1D63DC]',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  info: 'border-blue-200 bg-[#EBF2FE] text-[#1D63DC]',
  read: 'border-emerald-200 bg-[#E6F9ED] text-[#15803D]',
};

function NotificationCircleIcon({ kind }: { kind: NotificationBadgeMeta['iconKind'] }) {
  if (kind === 'alert') {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EF4444] text-white shadow-2xs">
        <AlertCircle className="h-5 w-5" />
      </span>
    );
  }
  if (kind === 'check') {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#16A34A] text-white shadow-2xs">
        <Check className="h-5 w-5 stroke-[2.75]" />
      </span>
    );
  }
  if (kind === 'calendar') {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2FE] text-[#1D63DC]">
        <CalendarDays className="h-5 w-5" />
      </span>
    );
  }
  if (kind === 'info') {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F59E0B] text-white shadow-2xs">
        <Info className="h-5 w-5" />
      </span>
    );
  }
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2FE] text-[#1D63DC]">
      <BarChart3 className="h-5 w-5" />
    </span>
  );
}

export function NotificationsListCard({
  items,
  filter,
  onFilterChange,
  evaluating,
  onEvaluateAlerts,
  onToggleRead,
  onDelete,
}: NotificationsListCardProps) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const visibleItems = items.slice(startIndex, startIndex + PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [filter, items.length]);

  useEffect(() => {
    if (!openMenuId) return;
    function handleOutside(e: MouseEvent) {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpenMenuId(null);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openMenuId]);

  return (
    <section
      aria-label="Mis Notificaciones"
      className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      {/* Card Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Mis Notificaciones
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={evaluating}
            onClick={onEvaluateAlerts}
            title="Evaluar alertas ahora"
            aria-label="Evaluar alertas ahora"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/70 px-2.5 text-xs font-semibold text-[#0F2749] transition-colors hover:border-blue-300 hover:bg-[#EBF2FE] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#1D63DC] ${evaluating ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{evaluating ? 'Evaluando...' : 'Actualizar'}</span>
          </button>

          <div className="relative flex items-center">
            <select
              aria-label="Filtrar notificaciones"
              value={filter}
              onChange={(e) => onFilterChange(e.target.value as NotificationsFilterOption)}
              className="h-9 appearance-none rounded-xl border border-slate-200/90 bg-white pr-8 pl-3 text-xs font-semibold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              <option value="all">Todas</option>
              <option value="unread">Pendientes</option>
              <option value="read">Leídas</option>
              <option value="critical">Críticas</option>
              <option value="warning">Atención</option>
              <option value="info">Informativas</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-500" />
          </div>
        </div>
      </div>

      {/* Empty State */}
      {visibleItems.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E6F9ED] text-[#16A34A]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-bold text-[#0F2749]">
            No hay notificaciones para mostrar
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Cambia el filtro seleccionado o ejecuta una evaluación manual para verificar tus tarjetas, presupuestos y vencimientos.
          </p>
          <button
            type="button"
            disabled={evaluating}
            onClick={onEvaluateAlerts}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1465F1] px-4 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#0E54D0] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${evaluating ? 'animate-spin' : ''}`} />
            Evaluar alertas ahora
          </button>
        </div>
      ) : (
        <div ref={menuContainerRef} className="divide-y divide-slate-100">
          {visibleItems.map((item) => {
            const badge = getNotificationBadgeMeta(item);
            const menuOpen = openMenuId === item.id;

            return (
              <div
                key={item.id}
                className={`group flex flex-col gap-2.5 py-3.5 first:pt-1.5 last:pb-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${
                  item.read ? 'opacity-80' : ''
                }`}
              >
                {/* Left Icon + Message */}
                <button
                  type="button"
                  onClick={() => navigate(item.actionRoute)}
                  className="flex min-w-0 flex-1 items-start gap-3.5 text-left cursor-pointer"
                >
                  <NotificationCircleIcon kind={badge.iconKind} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-bold text-[#0F2749] transition-colors group-hover:text-[#1D63DC]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#475569]">
                      {item.message}
                    </p>
                  </div>
                </button>

                {/* Right Timestamp + Status Tag + Action Menu */}
                <div className="relative flex shrink-0 items-center justify-between gap-2.5 pl-[54px] sm:justify-end sm:pl-0">
                  <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
                    {formatNotificationTimestamp(item)}
                  </span>

                  <span
                    className={`inline-flex min-w-[78px] items-center justify-center rounded-lg border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${BADGE_CLASSES[badge.variant]}`}
                  >
                    {badge.label}
                  </span>

                  <button
                    type="button"
                    aria-label={`Opciones para ${item.title}`}
                    aria-expanded={menuOpen}
                    onClick={() => setOpenMenuId((prev) => (prev === item.id ? null : item.id))}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#1D63DC] transition-colors hover:bg-blue-50 cursor-pointer"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>

                  {menuOpen && (
                    <div
                      role="menu"
                      className="absolute top-9 right-0 z-30 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          navigate(item.actionRoute);
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-[#0F2749] hover:bg-blue-50/70 cursor-pointer"
                      >
                        <ArrowRight className="h-3.5 w-3.5 text-[#1D63DC]" />
                        Ir al módulo
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          onToggleRead(item);
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-[#0F2749] hover:bg-blue-50/70 cursor-pointer"
                      >
                        <MailOpen className="h-3.5 w-3.5 text-[#16A34A]" />
                        {item.read ? 'Marcar como pendiente' : 'Marcar como leída'}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          onDelete(item);
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Eliminar
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Footer when items > PAGE_SIZE */}
      {items.length > PAGE_SIZE && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            Mostrando {startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, items.length)} de{' '}
            {items.length} registros
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Página anterior"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0F2749] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="flex h-8 min-w-[32px] items-center justify-center rounded-lg bg-[#1465F1] px-2 text-xs font-bold text-white tabular-nums">
              {safePage}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Página siguiente"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0F2749] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
