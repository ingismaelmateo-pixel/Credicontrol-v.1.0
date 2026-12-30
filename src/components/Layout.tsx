import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  CalendarDays,
  ChevronDown,
  CreditCard,
  FileText,
  Handshake,
  Home,
  LogOut,
  MailCheck,
  Menu,
  PieChart,
  PiggyBank,
  ReceiptText,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { filterGlobalSystemSearch } from '../utils/dashboardSummary';
import { applyDocumentTheme, loadLocalUiSettings } from '../utils/configuracionView';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';
import { Button } from './ui/button';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', navLabel: 'Dashboard', shortLabel: 'Inicio', icon: Home, end: true },
  { to: '/tarjetas', label: 'Mis Tarjetas', navLabel: 'Mis Tarjetas', shortLabel: 'Tarjetas', icon: CreditCard },
  { to: '/consumos', label: 'Consumos', navLabel: 'Consumos', shortLabel: 'Consumos', icon: ShoppingCart },
  { to: '/pagos', label: 'Pagos', navLabel: 'Pagos', shortLabel: 'Pagos', icon: Wallet },
  { to: '/prestamos', label: 'Préstamos y Deudas', navLabel: 'Préstamos y Deudas', shortLabel: 'Préstamos', icon: Handshake },
  { to: '/calendario', label: 'Calendario', navLabel: 'Calendario', shortLabel: 'Fechas', icon: CalendarDays },
  { to: '/estados-de-cuenta', label: 'Estados de Cuenta', navLabel: 'Estados de Cuenta', shortLabel: 'Estados', icon: FileText },
  { to: '/ingresos', label: 'Ingresos', navLabel: 'Ingresos', shortLabel: 'Ingresos', icon: TrendingUp },
  { to: '/reservas', label: 'Reserva de Pagos', navLabel: 'Reserva de Pagos', shortLabel: 'Reservas', icon: PiggyBank },
  { to: '/presupuestos', label: 'Presupuestos', navLabel: 'Presupuestos', shortLabel: 'Metas', icon: PieChart },
  { to: '/reportes', label: 'Reportes', navLabel: 'Reportes', shortLabel: 'Reportes', icon: BarChart3 },
  { to: '/notificaciones', label: 'Notificaciones', navLabel: 'Notificaciones', shortLabel: 'Alertas', icon: Bell },
  { to: '/configuracion', label: 'Configuración', navLabel: 'Configuración', shortLabel: 'Ajustes', icon: Settings },
  { to: '/gastos', label: 'Gastos', navLabel: 'Gastos', shortLabel: 'Gastos', icon: ReceiptText },
  { to: '/usuarios', label: 'Usuarios', navLabel: 'Usuarios', shortLabel: 'Usuarios', icon: Users },
];

const MOBILE_PRIMARY_TABS = NAV_ITEMS.slice(0, 4);

function BrandCardEmblem({ compact = false }: { compact?: boolean }) {
  return (
    <svg
      viewBox="0 0 64 52"
      className={compact ? 'h-8 w-8 shrink-0' : 'h-11 w-14 shrink-0'}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="brandCardBack" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id="brandCardFront" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>
      <g transform="rotate(-14 32 26)">
        <rect x="10" y="6" width="42" height="27" rx="5" fill="url(#brandCardBack)" opacity="0.92" />
        <rect x="15" y="13" width="8" height="6" rx="1.5" fill="#FBBF24" />
      </g>
      <g transform="rotate(6 32 28)">
        <rect x="12" y="17" width="42" height="27" rx="5" fill="url(#brandCardFront)" stroke="#60A5FA" strokeWidth="1" />
        <rect x="12" y="23" width="42" height="5" fill="#0F172A" opacity="0.45" />
        <rect x="17" y="32" width="12" height="4" rx="1.5" fill="#93C5FD" opacity="0.85" />
        <circle cx="44" cy="35" r="3.5" fill="#F59E0B" />
        <circle cx="47.5" cy="35" r="3.5" fill="#EF4444" opacity="0.9" />
      </g>
    </svg>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    user,
    preferences,
    unreadNotificationsCount,
    cards,
    transactions,
    ledgerPayments,
    incomes,
    generalExpenses,
    teamUsers,
    loans,
    logout,
  } = useApp();
  const { resendVerificationEmail, refreshUser } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [resending, setResending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const currentItem =
    NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
    ) || NAV_ITEMS[0];

  const userName =
    preferences.displayName || user?.displayName || user?.email?.split('@')[0] || 'Usuario';

  const userInitials =
    userName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'CF';

  const searchResults = useMemo(
    () =>
      filterGlobalSystemSearch({
        query: searchQuery,
        cards,
        transactions,
        payments: ledgerPayments,
        incomes,
        generalExpenses,
        teamUsers,
        loans,
      }),
    [cards, generalExpenses, incomes, ledgerPayments, loans, searchQuery, teamUsers, transactions],
  );

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const showVerifyBanner = Boolean(user && !user.emailVerified);

  const handleResendVerification = async () => {
    setResending(true);
    try {
      await resendVerificationEmail();
    } finally {
      setResending(false);
    }
  };

  const handleRefreshUser = async () => {
    setRefreshing(true);
    try {
      await refreshUser();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSearchSelect = (route: string) => {
    setSearchQuery('');
    setSearchFocused(false);
    navigate(route);
  };

  useEffect(() => {
    const uiKey = user?.uid || 'anon';
    const settings = loadLocalUiSettings(uiKey);
    applyDocumentTheme(settings.theme);
  }, [user?.uid]);

  return (
    <div className="min-h-screen bg-[#EEF3FB] text-slate-900 dark:bg-[#0B1528] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col bg-gradient-to-b from-[#091C3B] via-[#0B2349] to-[#081732] text-slate-200 transition-all duration-200 lg:flex print:hidden ${
          desktopCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div
          className={`flex flex-col items-center border-b border-white/10 ${
            desktopCollapsed ? 'px-2 py-4' : 'px-5 pt-5 pb-4'
          }`}
        >
          <Link to="/" className="flex flex-col items-center text-center">
            <BrandCardEmblem compact={desktopCollapsed} />
            {!desktopCollapsed && (
              <>
                <span className="mt-2 text-[17px] font-bold leading-tight tracking-tight text-white">
                  Mi Control Financiero
                </span>
                <span className="mt-0.5 text-[11px] font-medium text-slate-300/80">
                  Tus finanzas en control
                </span>
              </>
            )}
          </Link>
        </div>

        <nav aria-label="Navegación principal" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={desktopCollapsed ? item.navLabel : undefined}
                className={({ isActive }) =>
                  `flex items-center ${desktopCollapsed ? 'justify-center px-2' : 'gap-3 px-3.5'} rounded-xl py-2.5 text-[13px] font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-[#1D63DC] to-[#2563EB] text-white shadow-md shadow-blue-950/40'
                      : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!desktopCollapsed && <span className="truncate flex-1">{item.navLabel}</span>}
                {!desktopCollapsed && item.to === '/notificaciones' && unreadNotificationsCount > 0 && (
                  <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                    {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3 space-y-2.5">
          {!desktopCollapsed && (
            <div className="rounded-xl border border-white/15 bg-white/5 px-3 py-3 text-center">
              <div className="mx-auto mb-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <p className="text-xs font-semibold text-white">Seguro y confiable</p>
              <p className="mt-0.5 text-[11px] text-slate-300/80">Tus datos protegidos</p>
            </div>
          )}

          <button
            type="button"
            onClick={() => void logout()}
            title="Cerrar sesión"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!desktopCollapsed && <span>Cerrar sesión</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-slate-950/55"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-gradient-to-b from-[#091C3B] via-[#0B2349] to-[#081732] text-slate-200 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
              <div className="flex items-center gap-2.5">
                <BrandCardEmblem compact />
                <div>
                  <span className="block text-sm font-bold text-white">Mi Control Financiero</span>
                  <span className="block text-[11px] text-slate-300/80">Tus finanzas en control</span>
                </div>
              </div>
              <button
                type="button"
                aria-label="Cerrar menú"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-2 text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="Menú móvil" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setDrawerOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-gradient-to-r from-[#1D63DC] to-[#2563EB] text-white shadow-sm'
                          : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate flex-1">{item.navLabel}</span>
                    {item.to === '/notificaciones' && unreadNotificationsCount > 0 && (
                      <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                        {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
            <div className="border-t border-white/10 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-2.5">
              <PWAInstallButton variant="primary" />
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  void logout();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div
        className={`flex min-h-screen flex-col transition-all duration-200 print:pl-0 ${
          desktopCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95 sm:px-6 lg:px-8 print:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              aria-label="Alternar menú de navegación"
              onClick={() => {
                if (window.innerWidth >= 1024) {
                  setDesktopCollapsed((prev) => !prev);
                } else {
                  setDrawerOpen(true);
                }
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Functional Global Search Bar */}
            <div ref={searchBoxRef} className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchFocused(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchResults.length > 0) {
                    e.preventDefault();
                    handleSearchSelect(searchResults[0].route);
                  }
                  if (e.key === 'Escape') {
                    setSearchFocused(false);
                  }
                }}
                placeholder={
                  currentItem.to === '/tarjetas'
                    ? 'Buscar tarjetas...'
                    : currentItem.to === '/consumos'
                      ? 'Buscar consumos...'
                      : currentItem.to === '/pagos'
                        ? 'Buscar pagos...'
                        : currentItem.to === '/prestamos'
                          ? 'Buscar préstamos...'
                          : currentItem.to === '/calendario'
                            ? 'Buscar en el calendario...'
                            : currentItem.to === '/estados-de-cuenta'
                              ? 'Buscar estados de cuenta...'
                              : currentItem.to === '/ingresos'
                                ? 'Buscar ingresos...'
                                : currentItem.to === '/reservas'
                                  ? 'Buscar reservas...'
                                  : currentItem.to === '/presupuestos'
                                    ? 'Buscar presupuestos...'
                                    : currentItem.to === '/reportes'
                                      ? 'Buscar reportes...'
                                      : currentItem.to === '/notificaciones'
                                        ? 'Buscar notificaciones...'
                                        : currentItem.to === '/configuracion'
                                          ? 'Buscar configuraciones...'
                                          : currentItem.to === '/gastos'
                                            ? 'Buscar gastos...'
                                            : currentItem.to === '/usuarios'
                                              ? 'Buscar usuarios...'
                                              : 'Buscar en tu sistema...'
                }
                aria-label={
                  currentItem.to === '/tarjetas'
                    ? 'Buscar tarjetas'
                    : currentItem.to === '/consumos'
                      ? 'Buscar consumos'
                      : currentItem.to === '/pagos'
                        ? 'Buscar pagos'
                        : currentItem.to === '/prestamos'
                          ? 'Buscar préstamos'
                          : currentItem.to === '/calendario'
                            ? 'Buscar en el calendario'
                            : currentItem.to === '/estados-de-cuenta'
                              ? 'Buscar estados de cuenta'
                              : currentItem.to === '/ingresos'
                                ? 'Buscar ingresos'
                                : currentItem.to === '/reservas'
                                  ? 'Buscar reservas'
                                  : currentItem.to === '/presupuestos'
                                    ? 'Buscar presupuestos'
                                    : currentItem.to === '/reportes'
                                      ? 'Buscar reportes'
                                      : currentItem.to === '/notificaciones'
                                        ? 'Buscar notificaciones'
                                        : currentItem.to === '/configuracion'
                                          ? 'Buscar configuraciones'
                                          : currentItem.to === '/gastos'
                                            ? 'Buscar gastos'
                                            : currentItem.to === '/usuarios'
                                              ? 'Buscar usuarios'
                                              : 'Buscar en tu sistema'
                }
                className="h-10 w-full rounded-xl border border-slate-200/90 bg-slate-100/80 pr-3.5 pl-10 text-sm text-slate-800 placeholder:text-slate-400 transition-colors focus:border-blue-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-800"
              />

              {searchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute top-11 right-0 left-0 z-40 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  {searchResults.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      Sin coincidencias para "{searchQuery}".
                    </div>
                  ) : (
                    <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                      {searchResults.map((res) => (
                        <li key={res.id}>
                          <button
                            type="button"
                            onClick={() => handleSearchSelect(res.route)}
                            className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-blue-50/70 dark:hover:bg-slate-800/80 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {res.title}
                              </p>
                              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{res.subtitle}</p>
                            </div>
                            {res.amountLabel && (
                              <span className="shrink-0 font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                                {res.amountLabel}
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {currentItem.to !== '/' && (
              <span className="hidden text-xs font-semibold text-slate-500 dark:text-slate-400 xl:inline">
                {currentItem.label}
              </span>
            )}

            <div className="hidden md:block">
              <PWAInstallButton variant="outline" compact />
            </div>

            <Link
              to="/notificaciones"
              aria-label={`Notificaciones (${unreadNotificationsCount} sin leer)`}
              title="Notificaciones"
              className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Bell className="h-5 w-5" />
              {unreadNotificationsCount > 0 && (
                <span
                  data-testid="header-bell-badge"
                  className="absolute top-1 right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-none text-white tabular-nums"
                >
                  {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                </span>
              )}
            </Link>

            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-xl px-2 py-1 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={userName}
                    className="h-8 w-8 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0F2749] text-xs font-semibold text-white dark:bg-[#1D63DC]">
                    {userInitials}
                  </div>
                )}
                <span className="hidden max-w-[130px] truncate text-sm font-semibold text-slate-800 dark:text-slate-100 sm:inline">
                  {userName}
                </span>
                <ChevronDown className="hidden h-4 w-4 text-slate-400 sm:inline" />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                >
                  <div className="border-b border-slate-100 px-3.5 py-2 dark:border-slate-800">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">{userName}</p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {user?.email || 'Cuenta verificada'}
                    </p>
                  </div>
                  <Link
                    to="/configuracion"
                    role="menuitem"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Settings className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                    Configuración y respaldos
                  </Link>
                  <Link
                    to="/notificaciones"
                    role="menuitem"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Bell className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                    Centro de notificaciones
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      void logout();
                    }}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Cerrar sesión
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {showVerifyBanner && (
          <div
            role="status"
            className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-200 sm:px-6 lg:px-8 print:hidden"
          >
            <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MailCheck className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Verifica tu correo electrónico (<strong>{user?.email}</strong>) para habilitar el guardado seguro en Supabase.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={resending}
                  onClick={() => void handleResendVerification()}
                >
                  {resending ? 'Enviando...' : 'Reenviar correo'}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={refreshing}
                  onClick={() => void handleRefreshUser()}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  Ya verifiqué
                </Button>
              </div>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pb-6 print:p-0 print:max-w-none">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegación inferior móvil"
        className="fixed inset-x-0 bottom-0 z-20 flex h-[calc(4rem+env(safe-area-inset-bottom))] items-center justify-around border-t border-slate-200 bg-white px-2 pb-[env(safe-area-inset-bottom)] dark:border-slate-800 dark:bg-slate-900 lg:hidden print:hidden"
      >
        {MOBILE_PRIMARY_TABS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex min-w-[56px] flex-col items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'text-blue-700 dark:text-blue-400'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span className="truncate">{item.shortLabel}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Ver más módulos"
          className="flex min-w-[56px] flex-col items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
        >
          <Menu className="h-5 w-5" />
          <span>Más</span>
        </button>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
