export const DISMISSED_UPDATE_KEY = 'credicontrol_dismissed_update_build_v1';

export interface AppVersionManifest {
  version: string;
  buildId: string;
}

export interface UpdatePromptDecisionInput {
  isProd: boolean;
  hasController: boolean;
  currentBuildId: string;
  remoteBuildId: string | null | undefined;
  dismissedBuildId: string | null | undefined;
}

export function shouldShowUpdateToast({
  isProd,
  hasController,
  currentBuildId,
  remoteBuildId,
  dismissedBuildId,
}: UpdatePromptDecisionInput): boolean {
  if (!isProd) return false;
  if (!hasController) return false;
  const current = currentBuildId.trim();
  const remote = (remoteBuildId || '').trim();
  if (!current || !remote) return false;
  if (current === 'dev' || remote === 'dev') return false;
  if (current === remote) return false;
  if (dismissedBuildId && dismissedBuildId.trim() === remote) return false;
  return true;
}

export function readDismissedUpdateBuildId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(DISMISSED_UPDATE_KEY);
  } catch {
    return null;
  }
}

export function writeDismissedUpdateBuildId(buildId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (buildId && buildId.trim()) {
      window.localStorage.setItem(DISMISSED_UPDATE_KEY, buildId.trim());
    } else {
      window.localStorage.removeItem(DISMISSED_UPDATE_KEY);
    }
  } catch {
    // Ignore storage errors gracefully
  }
}

export async function fetchLatestBuildVersion(): Promise<AppVersionManifest | null> {
  if (typeof fetch === 'undefined') return null;
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<AppVersionManifest>;
    if (typeof data.buildId !== 'string' || !data.buildId.trim()) return null;
    return {
      version: typeof data.version === 'string' && data.version.trim() ? data.version.trim() : '1.0.0',
      buildId: data.buildId.trim(),
    };
  } catch {
    return null;
  }
}
