/**
 * Fullscreen mode (Round 12, docs/MOBILE.md §2). The whole page goes full screen — the canvas with the DOM
 * bits around it (the pinch's 1× button, the soft keyboard's bar) — through the Fullscreen API where the
 * browser has one: desktops, Android, the iPad (WebKit's prefixed form), the desktop app.
 *
 * iPhone Safari has no Fullscreen API for a page at all. There the only full screen is the home-screen app
 * (Share → Add to Home Screen), which runs without Safari's bars; the game says so instead of failing
 * silently. Opened from the home screen, it is already full screen.
 */
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => Promise<void> | void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

/** Opened from the home screen (or installed): no browser bars to hide. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return !!nav.standalone || !!window.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches;
}

/** Can this browser put the page in full screen? (No on iPhone Safari.) */
export function canFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const d = document as FsDoc;
  const el = document.documentElement as FsEl;
  return !!(d.fullscreenEnabled || d.webkitFullscreenEnabled) && !!(el.requestFullscreen || el.webkitRequestFullscreen);
}

/** In full screen now: the page is, or it is running as the home-screen app. */
export function isFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const d = document as FsDoc;
  return !!(d.fullscreenElement || d.webkitFullscreenElement) || isStandalone();
}

/** An iPhone (or iPod) in Safari: full screen only by Add to Home Screen. */
export function needsHomeScreen(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPod/.test(navigator.userAgent) && !isStandalone() && !canFullscreen();
}

export type FullscreenResult = 'entered' | 'left' | 'home-screen' | 'unsupported' | 'standalone';

/**
 * Full screen on, or off again. Must be called from inside a tap or click (the browser refuses otherwise).
 * Resolves with what happened, so the caller can show the iPhone how instead.
 */
export async function toggleFullscreen(): Promise<FullscreenResult> {
  const d = document as FsDoc;
  if (isStandalone() && !(d.fullscreenElement || d.webkitFullscreenElement)) return 'standalone';
  if (d.fullscreenElement || d.webkitFullscreenElement) {
    try {
      await (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.());
    } catch {
      /* already out */
    }
    return 'left';
  }
  if (!canFullscreen()) return needsHomeScreen() ? 'home-screen' : 'unsupported';
  const el = document.documentElement as FsEl;
  try {
    await (el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.());
    // Sideways, where the browser allows it (Android; iOS ignores it).
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o.lock?.('landscape').catch(() => undefined);
    return 'entered';
  } catch {
    return needsHomeScreen() ? 'home-screen' : 'unsupported';
  }
}

/** Calls back whenever the page goes in or out of full screen. */
export function onFullscreenChange(fn: () => void): () => void {
  document.addEventListener('fullscreenchange', fn);
  document.addEventListener('webkitfullscreenchange', fn);
  return () => {
    document.removeEventListener('fullscreenchange', fn);
    document.removeEventListener('webkitfullscreenchange', fn);
  };
}
