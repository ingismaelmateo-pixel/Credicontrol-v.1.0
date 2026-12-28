import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  applyDocumentTheme,
  loadLocalUiSettings,
  saveLocalUiSettings,
  type AppThemeMode,
} from '../utils/configuracionView';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthShellProps {
  title: string;
  subtitle: string;
  activeMode?: 'login' | 'register' | 'reset';
  children: React.ReactNode;
}

type ShowcaseTab = 'cards' | 'reconciliation' | 'security';
type PreviewCurrency = 'DOP' | 'USD';

const CURRENCY_MODULE_INFO: Record<
  PreviewCurrency,
  {
    badge: string;
    heading: string;
    description: string;
    items: Array<{ label: string; value: string }>;
  }
> = {
  DOP: {
    badge: 'Pesos Dominicanos · DOP (RD$)',
    heading: 'Control separado en moneda local',
    description:
      'Registra tus tarjetas, consumos, pagos y presupuestos en RD$ con cálculo exacto en unidades menores.',
    items: [
      { label: 'Cupo y deuda', value: 'Tiempo real' },
      { label: 'Ciclo de corte', value: 'Automático' },
      { label: 'Alertas', value: 'Personalizables' },
    ],
  },
  USD: {
    badge: 'Dólares Estadounidenses · USD (US$)',
    heading: 'Seguimiento independiente en divisas',
    description:
      'Administra balances y estados de cuenta en US$ sin mezclar conversiones ni afectar tus totales en pesos.',
    items: [
      { label: 'Conciliación', value: 'Por moneda' },
      { label: 'Reservas', value: 'Dedicadas' },
      { label: 'Reportes', value: 'Exportables' },
    ],
  },
};

function BrandCardEmblem() {
  return (
    <svg viewBox="0 0 64 52" className="h-10 w-12 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id="authCardBack" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id="authCardFront" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>
      <g transform="rotate(-14 32 26)">
        <rect x="10" y="6" width="42" height="27" rx="5" fill="url(#authCardBack)" opacity="0.92" />
        <rect x="15" y="13" width="8" height="6" rx="1.5" fill="#FBBF24" />
      </g>
      <g transform="rotate(6 32 28)">
        <rect
          x="12"
          y="17"
          width="42"
          height="27"
          rx="5"
          fill="url(#authCardFront)"
          stroke="#60A5FA"
          strokeWidth="1"
        />
        <rect x="12" y="23" width="42" height="5" fill="#0F172A" opacity="0.45" />
        <rect x="17" y="32" width="12" height="4" rx="1.5" fill="#93C5FD" opacity="0.85" />
        <circle cx="44" cy="35" r="3.5" fill="#F59E0B" />
        <circle cx="47.5" cy="35" r="3.5" fill="#EF4444" opacity="0.9" />
      </g>
    </svg>
  );
}

export function AuthShell({ title, subtitle, activeMode, children }: AuthShellProps) {
  const location = useLocation();
  const [showcaseTab, setShowcaseTab] = useState<ShowcaseTab>('cards');
  const [previewCurrency, setPreviewCurrency] = useState<PreviewCurrency>('DOP');
  const [theme, setTheme] = useState<AppThemeMode>(() => loadLocalUiSettings('anon').theme);

  useEffect(() => {
    applyDocumentTheme(theme);
  }, [theme]);

  const handleToggleTheme = () => {
    const next: AppThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    const current = loadLocalUiSettings('anon');
    saveLocalUiSettings('anon', { ...current, theme: next });
  };

  const currencyInfo = CURRENCY_MODULE_INFO[previewCurrency];

  return (
    <div className="flex min-h-screen flex-col bg-[#EEF3FB] text-slate-900 dark:bg-[#0B1528] dark:text-slate-100 lg:flex-row">
      {/* Mobile compact brand bar */}
      <div className="flex items-center justify-between bg-gradient-to-r from-[#091C3B] via-[#0B2349] to-[#081732] px-5 py-3.5 text-white lg:hidden">
        <div className="flex items-center gap-2.5">
          <BrandCardEmblem />
          <div>
            <span className="block text-sm font-bold tracking-tight text-white">
              Mi Control Financiero
            </span>
            <span className="block text-[11px] text-slate-300/85">
              CrediControl · Gestión de tarjetas
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={handleToggleTheme}
          aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      {/* Desktop Left Panel — Brand Identity & Interactive Financial Preview */}
      <aside className="hidden flex-col justify-between bg-gradient-to-b from-[#091C3B] via-[#0B2349] to-[#081732] px-12 py-11 text-white lg:flex lg:w-[48%] xl:px-16">
        <div className="flex items-center gap-3">
          <BrandCardEmblem />
          <div>
            <span className="block text-lg font-bold leading-tight tracking-tight text-white">
              Mi Control Financiero
            </span>
            <span className="block text-xs text-slate-300/85">
              CrediControl · Control integral de tarjetas
            </span>
          </div>
        </div>

        <div className="my-auto py-8">
          <h1
            className="max-w-lg text-3xl font-bold leading-tight tracking-tight text-white xl:text-[36px]"
            style={{ textWrap: 'balance' }}
          >
            Tus tarjetas, ciclos de corte y reservas bajo control total.
          </h1>
          <p className="mt-3.5 max-w-lg text-sm leading-relaxed text-slate-300">
            Visualiza balances en DOP y USD, concilia tus estados bancarios y protege cada
            vencimiento desde una arquitectura multiusuario aislada en la nube.
          </p>

          {/* Interactive Showcase Tabs */}
          <div className="mt-7 max-w-lg">
            <div
              role="tablist"
              aria-label="Vista previa de módulos"
              className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/5 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={showcaseTab === 'cards'}
                onClick={() => setShowcaseTab('cards')}
                className={`rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 cursor-pointer ${
                  showcaseTab === 'cards'
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                Tarjetas y Cupo
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={showcaseTab === 'reconciliation'}
                onClick={() => setShowcaseTab('reconciliation')}
                className={`rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 cursor-pointer ${
                  showcaseTab === 'reconciliation'
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                Conciliación
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={showcaseTab === 'security'}
                onClick={() => setShowcaseTab('security')}
                className={`rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 cursor-pointer ${
                  showcaseTab === 'security'
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                Seguridad
              </button>
            </div>

            {/* Dynamic Preview Panel */}
            <div className="mt-4 rounded-xl border border-white/15 bg-white/[0.06] p-5 backdrop-blur-xs">
              {showcaseTab === 'cards' && (
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-300">{currencyInfo.badge}</p>
                      <h3 className="mt-0.5 text-base font-semibold text-white">
                        {currencyInfo.heading}
                      </h3>
                    </div>
                    <div
                      role="group"
                      aria-label="Seleccionar moneda"
                      className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 p-0.5"
                    >
                      {(['DOP', 'USD'] as const).map((cur) => (
                        <button
                          key={cur}
                          type="button"
                          onClick={() => setPreviewCurrency(cur)}
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                            previewCurrency === cur
                              ? 'bg-white text-[#0B2349]'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {cur}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-300">
                    {currencyInfo.description}
                  </p>

                  <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/10 pt-4">
                    {currencyInfo.items.map((item) => (
                      <div key={item.label}>
                        <p className="text-[11px] text-slate-300">{item.label}</p>
                        <p className="mt-0.5 text-xs font-semibold text-sky-200">{item.value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {showcaseTab === 'reconciliation' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-slate-300">Ciclo de facturación real</p>
                      <h3 className="mt-0.5 text-base font-semibold text-white">
                        Conciliación bancaria y reservas
                      </h3>
                    </div>
                    <CalendarClock className="h-5 w-5 text-sky-300" />
                  </div>
                  <div className="grid grid-cols-3 gap-3 border-t border-white/10 pt-4">
                    <div>
                      <p className="text-[11px] text-slate-300">Consumos</p>
                      <p className="mt-0.5 text-xs font-semibold text-white">Con auditoría</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-300">Estados PDF</p>
                      <p className="mt-0.5 text-xs font-semibold text-emerald-300">Adjuntables</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-300">Reservas</p>
                      <p className="mt-0.5 text-xs font-semibold text-sky-300">Por tarjeta</p>
                    </div>
                  </div>
                  <p className="border-t border-white/10 pt-3 text-xs leading-relaxed text-slate-300">
                    Compara tus movimientos registrados contra el estado oficial del banco, aparta
                    fondos para tu fecha límite y evita cargos por mora o intereses.
                  </p>
                </div>
              )}

              {showcaseTab === 'security' && (
                <dl className="space-y-3.5 text-xs">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <div>
                      <dt className="font-semibold text-white">
                        Privacidad bancaria garantizada
                      </dt>
                      <dd className="mt-0.5 text-slate-300">
                        Solo trabajamos con alias y últimos 4 dígitos; nunca pedimos CVV, PIN ni
                        claves bancarias.
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                    <div>
                      <dt className="font-semibold text-white">
                        Aislamiento estricto por usuario en Supabase
                      </dt>
                      <dd className="mt-0.5 text-slate-300">
                        Políticas Row Level Security (RLS) en PostgreSQL para que cada cuenta
                        acceda únicamente a sus datos.
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-blue-300" />
                    <div>
                      <dt className="font-semibold text-white">
                        Sincronización continua y modo PWA
                      </dt>
                      <dd className="mt-0.5 text-slate-300">
                        Accede desde navegador o instálala en escritorio y móvil con respaldo seguro.
                      </dd>
                    </div>
                  </div>
                </dl>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-5 text-xs text-slate-300/90">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>Multi-moneda DOP / USD · Sincronizado con Supabase</span>
          </div>
          <span className="shrink-0 text-slate-400">Escritorio y móvil</span>
        </div>
      </aside>

      {/* Right Panel — Interactive Authentication Workspace */}
      <main className="flex flex-1 flex-col justify-between px-4 py-6 sm:px-8 sm:py-8 lg:px-12">
        <div className="hidden items-center justify-end gap-2 lg:flex">
          <PWAInstallButton variant="ghost" compact />
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200/90 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-slate-700 dark:bg-[#111E36] dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span>Modo claro</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-600" />
                <span>Modo oscuro</span>
              </>
            )}
          </button>
        </div>

        <div className="mx-auto my-auto w-full max-w-[460px] py-2">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-[#111E36]">
            {activeMode && activeMode !== 'reset' && (
              <div
                role="tablist"
                aria-label="Modo de acceso"
                className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900/70"
              >
                <Link
                  to="/login"
                  state={location.state}
                  role="tab"
                  aria-selected={activeMode === 'login'}
                  className={`flex h-10 items-center justify-center rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${
                    activeMode === 'login'
                      ? 'bg-white text-[#0F2749] shadow-xs dark:bg-[#1D63ED] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  Iniciar sesión
                </Link>
                <Link
                  to="/registro"
                  state={location.state}
                  role="tab"
                  aria-selected={activeMode === 'register'}
                  className={`flex h-10 items-center justify-center rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${
                    activeMode === 'register'
                      ? 'bg-white text-[#0F2749] shadow-xs dark:bg-[#1D63ED] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  Crear cuenta
                </Link>
              </div>
            )}

            <h2 className="text-2xl font-bold tracking-tight text-[#0F2749] dark:text-white">
              {title}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{subtitle}</p>

            <div className="mt-6">
              {!isSupabaseConfigured && (
                <div
                  role="status"
                  className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50 px-3.5 py-3 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="space-y-1 leading-relaxed">
                    <p className="font-semibold">Falta conectar tu proyecto de Supabase</p>
                    <p className="text-[11px] text-amber-900/90 dark:text-amber-200/90">
                      Configura las variables <code className="font-mono">VITE_SUPABASE_URL</code> y{' '}
                      <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>, y ejecuta{' '}
                      <code className="font-mono">supabase/schema.sql</code> en el SQL Editor de tu
                      panel de Supabase.
                    </p>
                  </div>
                </div>
              )}
              {children}
            </div>
          </div>

          <div className="mt-4 flex justify-center lg:hidden">
            <PWAInstallButton variant="ghost" compact />
          </div>
        </div>

        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          Acceso cifrado mediante Supabase Auth y políticas privadas RLS por usuario.
        </p>
      </main>
    </div>
  );
}
