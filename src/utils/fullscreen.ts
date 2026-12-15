import { useEffect, useState } from 'react';

/** True while the browser is in real (Fullscreen API) full screen. */
export function useIsFullscreen() {
  const [fs, setFs] = useState(() => typeof document !== 'undefined' && !!document.fullscreenElement);
  useEffect(() => {
    const on = () => setFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  return fs;
}

/** Asks the browser for full screen. Resolves false when it is blocked (e.g. inside an embedded frame). */
export async function enterFullscreen(): Promise<boolean> {
  if (document.fullscreenElement) return true;
  const el = document.documentElement;
  if (!el.requestFullscreen || !document.fullscreenEnabled) return false;
  try {
    // Some embedded frames never settle the request, so give it a moment and then check.
    await Promise.race([el.requestFullscreen({ navigationUI: 'hide' }), new Promise((r) => setTimeout(r, 1200))]);
  } catch {
    return false;
  }
  return !!document.fullscreenElement;
}

export async function exitFullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
}
