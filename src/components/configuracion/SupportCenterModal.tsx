import { useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Headphones,
  RefreshCw,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../../context/AppContext';
import { checkForPwaUpdate } from '../../main';
import { PWAInstallButton } from '../PWAInstallButton';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

export type SupportModalMode = 'help' | 'contact' | null;

interface SupportCenterModalProps {
  mode: SupportModalMode;
  onModeChange: (mode: SupportModalMode) => void;
  onOpenRestorePicker: () => void;
}

export function SupportCenterModal({
  mode,
  onModeChange,
  onOpenRestorePicker,
}: SupportCenterModalProps) {
  const { user, cards, preferences } = useApp();
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [copiedDiag, setCopiedDiag] = useState(false);
  const [topic, setTopic] = useState('Sincronización y respaldos');
  const [details, setDetails] = useState('');

  const handleCheckPwa = async () => {
    setCheckingUpdate(true);
    try {
      const status = await checkForPwaUpdate();
      if (status === 'updated') toast.success('Actualización aplicada.');
      else if (status === 'up_to_date')
        toast.info('Ya utilizas la versión más reciente de CrediControl.');
      else toast.info('El Service Worker solo está activo en compilaciones de producción.');
    } catch {
      toast.error('No se pudo verificar si hay actualizaciones.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const buildDiagnosticsText = () =>
    [
      'CrediControl — Diagnóstico de soporte',
      `Cuenta: ${user?.email || 'No autenticada'}`,
      `Moneda principal: ${preferences.primaryCurrency}`,
      `Tarjetas configuradas: ${cards.length}`,
      `Plataforma: ${typeof navigator !== 'undefined' ? navigator.userAgent : 'Web'}`,
      topic ? `Tema: ${topic}` : '',
      details.trim() ? `Detalle: ${details.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

  const handleCopyDiag = async () => {
    try {
      await navigator.clipboard.writeText(buildDiagnosticsText());
      setCopiedDiag(true);
      toast.success('Resumen de diagnóstico copiado al portapapeles.');
      setTimeout(() => setCopiedDiag(false), 2000);
    } catch {
      toast.error('No se pudo copiar al portapapeles.');
    }
  };

  return (
    <Dialog open={mode !== null} onOpenChange={(o) => !o && onModeChange(null)}>
      <DialogContent className="flex max-h-[90dvh] max-w-lg flex-col overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
        <div className="shrink-0 bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 text-white sm:px-6">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              {mode === 'help' ? (
                <BookOpen className="h-5 w-5" />
              ) : (
                <Headphones className="h-5 w-5" />
              )}
            </span>
            <div>
              <DialogTitle className="text-lg font-bold tracking-tight text-white">
                {mode === 'help' ? 'Centro de Ayuda y Diagnóstico' : 'Contactar Soporte'}
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100/90">
                {mode === 'help'
                  ? 'Guías rápidas, actualizaciones PWA y recuperación de datos'
                  : 'Comparte tu diagnóstico técnico sin exponer datos sensibles'}
              </DialogDescription>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#F8FAFC] p-5 sm:p-6">
          {mode === 'help' ? (
            <>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-2.5">
                <h3 className="text-xs font-bold text-[#0F2749]">
                  Guías de recuperación operativa
                </h3>
                <ul className="space-y-2 text-xs leading-relaxed text-slate-600">
                  <li>
                    <strong className="text-[#0F2749]">Actualización de caché PWA:</strong> si ves una pantalla desactualizada tras una mejora, pulsa <em>Buscar actualizaciones</em> abajo.
                  </li>
                  <li>
                    <strong className="text-[#0F2749]">Verificación de correo:</strong> Supabase Auth protege el acceso y las políticas RLS restringen tus datos a tu cuenta.
                  </li>
                  <li>
                    <strong className="text-[#0F2749]">Sin conexión e idempotencia:</strong> tus consumos, pagos e ingresos evitan duplicados al reconectar.
                  </li>
                  <li>
                    <strong className="text-[#0F2749]">Restauración segura JSON:</strong> al importar un respaldo solo se agregan documentos nuevos; los conciliados previos se mantienen intactos.
                  </li>
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-4">
                <PWAInstallButton variant="outline" showGuideFallback />
                <button
                  type="button"
                  disabled={checkingUpdate}
                  onClick={() => void handleCheckPwa()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0F2749] hover:bg-blue-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 text-[#1D63DC] ${checkingUpdate ? 'animate-spin' : ''}`} />
                  Buscar actualizaciones
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onModeChange(null);
                    onOpenRestorePicker();
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0F2749] hover:bg-blue-50 cursor-pointer"
                >
                  Restaurar JSON
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4">
                <div className="space-y-1">
                  <label htmlFor="sup-topic" className="block text-xs font-bold text-[#0F2749]">
                    Motivo de consulta
                  </label>
                  <select
                    id="sup-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="h-9.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-[#0F2749]"
                  >
                    <option value="Sincronización y respaldos">Sincronización y respaldos</option>
                    <option value="Estados de cuenta y conciliación">Estados de cuenta y conciliación</option>
                    <option value="Notificaciones y alertas">Notificaciones y alertas</option>
                    <option value="Reportes y exportaciones">Reportes y exportaciones</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="sup-desc" className="block text-xs font-bold text-[#0F2749]">
                    Describe tu situación (no incluyas números de tarjeta ni PIN)
                  </label>
                  <textarea
                    id="sup-desc"
                    rows={3}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Ej. Al intentar restaurar mi archivo JSON..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyDiag()}
                  className="inline-flex h-9.5 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#0F2749] hover:bg-blue-50 cursor-pointer"
                >
                  {copiedDiag ? (
                    <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-[#1D63DC]" />
                  )}
                  {copiedDiag ? 'Copiado' : 'Copiar diagnóstico'}
                </button>

                <a
                  href={`mailto:soporte@credicontrol.app?subject=${encodeURIComponent(`Soporte CrediControl: ${topic}`)}&body=${encodeURIComponent(buildDiagnosticsText())}`}
                  className="inline-flex h-9.5 items-center gap-1.5 rounded-xl bg-[#1465F1] px-4 text-xs font-bold text-white shadow-2xs hover:bg-[#0E54D0]"
                >
                  <Send className="h-3.5 w-3.5" />
                  Abrir correo de soporte
                </a>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
