import { createRoot } from 'react-dom/client';
import { toast } from 'sonner';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {
  fetchLatestBuildVersion,
  readDismissedUpdateBuildId,
  shouldShowUpdateToast,
  writeDismissedUpdateBuildId,
} from './utils/appVersion';

let swRegistration: ServiceWorkerRegistration | undefined;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | undefined;
let latestRemoteBuildId: string | null = null;

async function promptIfNewVersionAvailable(): Promise<boolean> {
  const remote = await fetchLatestBuildVersion();
  const canPrompt = shouldShowUpdateToast({
    isProd: import.meta.env.PROD,
    hasController: Boolean(navigator.serviceWorker?.controller),
    currentBuildId: __APP_BUILD_ID__,
    remoteBuildId: remote?.buildId,
    dismissedBuildId: readDismissedUpdateBuildId(),
  });

  if (!canPrompt || !remote) return false;
  latestRemoteBuildId = remote.buildId;

  toast.info('Hay una nueva versión de CrediControl disponible.', {
    id: 'pwa-update-available',
    duration: Infinity,
    onDismiss: () => {
      if (latestRemoteBuildId) writeDismissedUpdateBuildId(latestRemoteBuildId);
    },
    action: {
      label: 'Actualizar',
      onClick: () => {
        writeDismissedUpdateBuildId(null);
        void (updateSWFn ? updateSWFn(true) : Promise.resolve().then(() => window.location.reload()));
      },
    },
  });
  return true;
}

if (typeof window !== 'undefined' && import.meta.env.PROD && 'serviceWorker' in navigator) {
  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      void promptIfNewVersionAvailable();
    },
    onRegisteredSW(_swUrl, registration) {
      swRegistration = registration;
      if (registration) {
        window.setInterval(() => {
          void registration.update();
        }, 60 * 60 * 1000);
      }
    },
  });
}

export async function checkForPwaUpdate(): Promise<'updated' | 'up_to_date' | 'unsupported'> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !import.meta.env.PROD) {
    return 'unsupported';
  }
  const reg = swRegistration ?? (await navigator.serviceWorker.getRegistration());
  if (!reg) return 'unsupported';

  await reg.update();
  const remote = await fetchLatestBuildVersion();
  const hasNewBuild = shouldShowUpdateToast({
    isProd: import.meta.env.PROD,
    hasController: true,
    currentBuildId: __APP_BUILD_ID__,
    remoteBuildId: remote?.buildId,
    dismissedBuildId: null,
  });

  if (hasNewBuild && reg.waiting) {
    writeDismissedUpdateBuildId(null);
    await updateSWFn?.(true);
    return 'updated';
  }
  if (hasNewBuild) {
    window.location.reload();
    return 'updated';
  }
  return 'up_to_date';
}

createRoot(document.getElementById('root')!).render(<App />);
