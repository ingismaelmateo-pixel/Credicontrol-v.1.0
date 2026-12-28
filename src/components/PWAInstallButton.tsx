import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Laptop, Smartphone, WifiOff } from 'lucide-react';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type BrowserFamily = 'chrome' | 'edge' | 'safari' | 'firefox' | 'other';

function detectBrowserFamily(): BrowserFamily {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent || '';
  if (/Edg\//i.test(ua)) return 'edge';
  if (/Firefox\//i.test(ua)) return 'firefox';
  if (/Chrome\//i.test(ua) || /CriOS/i.test(ua)) return 'chrome';
  if (/Safari\//i.test(ua)) return 'safari';
  return 'other';
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [browser, setBrowser] = useState<BrowserFamily>('other');

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent || '';
    const iosDevice =
      /iPad|iPhone|iPod/i.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIsIOS(iosDevice);
    setIsAndroid(/Android/i.test(ua));
    setBrowser(detectBrowserFamily());

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    browser,
    install,
  };
}

export function PWAInstallButton({
  variant = 'outline',
  compact = false,
  showGuideFallback = false,
}: {
  variant?: 'outline' | 'primary' | 'default' | 'ghost';
  compact?: boolean;
  showGuideFallback?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, isAndroid, browser, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (!showGuideFallback) return null;
    return (
      <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>Aplicación instalada en este dispositivo</span>
      </div>
    );
  }

  if (isInstallable) {
    return (
      <Button
        type="button"
        variant={variant}
        size={compact ? 'sm' : 'default'}
        onClick={() => void install()}
        aria-label="Instalar CrediControl como aplicación"
      >
        <Download className="h-4 w-4" />
        <span>Instalar app</span>
      </Button>
    );
  }

  if (!isIOS && !showGuideFallback) {
    return null;
  }

  const buttonLabel = isIOS ? 'Instalar en iOS' : 'Cómo instalar app';

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={compact ? 'sm' : 'default'}
        onClick={() => setShowGuide(true)}
        aria-label="Ver instrucciones para instalar CrediControl en tu dispositivo"
      >
        {isIOS || isAndroid ? <Smartphone className="h-4 w-4" /> : <Laptop className="h-4 w-4" />}
        <span>{buttonLabel}</span>
      </Button>

      <Dialog open={showGuide} onOpenChange={setShowGuide}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {isIOS ? 'Instalar en iPhone o iPad' : 'Instalar CrediControl como aplicación'}
            </DialogTitle>
            <DialogDescription>
              Usa CrediControl desde tu pantalla de inicio o escritorio con acceso directo y soporte sin conexión.
            </DialogDescription>
          </DialogHeader>

          {isIOS ? (
            <ol className="space-y-3 text-sm text-slate-700">
              <li>1. Abre CrediControl en <strong>Safari</strong>.</li>
              <li>2. Toca el botón <strong>Compartir</strong> en la barra del navegador.</li>
              <li>3. Desliza y selecciona <strong>Agregar a pantalla de inicio</strong>.</li>
              <li>4. Toca <strong>Agregar</strong> para completar la instalación.</li>
            </ol>
          ) : (
            <div className="space-y-3 text-xs text-slate-700">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-slate-900">
                  Windows / Android ({browser === 'edge' ? 'Microsoft Edge' : 'Google Chrome / Edge'})
                </p>
                <p className="mt-1">
                  Toca el ícono de <strong>Instalar aplicación</strong> en la barra de direcciones o abre el menú del navegador y elige{' '}
                  <strong>Instalar CrediControl</strong>.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-slate-900">Safari (macOS / iPhone / iPad)</p>
                <p className="mt-1">
                  En iPhone o iPad usa <strong>Compartir → Agregar a pantalla de inicio</strong>. En Mac usa{' '}
                  <strong>Archivo → Agregar al Dock</strong>.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-slate-900">Firefox</p>
                <p className="mt-1">
                  En Android usa el menú <strong>⋮ → Instalar</strong>. En escritorio puedes anclar la pestaña o usar Chrome/Edge/Safari para modo ventana independiente.
                </p>
              </div>
            </div>
          )}

          <Button onClick={() => setShowGuide(false)} className="mt-6 w-full">
            Entendido
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 shadow-sm lg:bottom-4"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>Sin conexión — Mostrando datos en caché</span>
    </div>
  );
}
