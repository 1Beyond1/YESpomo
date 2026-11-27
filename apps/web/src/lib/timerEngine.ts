/**
 * Precision Web Worker ticker, Screen Wake Lock & Web Notification helpers.
 * Prevents background tab throttling from drifting the Pomodoro clock.
 */

export interface WorkerTicker {
  start: () => void;
  stop: () => void;
  dispose: () => void;
}

export function createWorkerTicker(onTick: () => void, intervalMs = 250): WorkerTicker {
  let worker: Worker | null = null;
  let fallbackTimer: number | null = null;
  let blobUrl: string | null = null;

  const startFallback = () => {
    if (fallbackTimer !== null) return;
    fallbackTimer = window.setInterval(onTick, intervalMs);
  };

  const stopFallback = () => {
    if (fallbackTimer !== null) {
      window.clearInterval(fallbackTimer);
      fallbackTimer = null;
    }
  };

  try {
    if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
      const code = `
        let timer = null;
        self.onmessage = function(e) {
          if (e.data === 'start') {
            if (timer !== null) clearInterval(timer);
            timer = setInterval(function() { self.postMessage('tick'); }, ${intervalMs});
          } else if (e.data === 'stop') {
            if (timer !== null) { clearInterval(timer); timer = null; }
          }
        };
      `;
      const blob = new Blob([code], { type: 'application/javascript' });
      blobUrl = URL.createObjectURL(blob);
      worker = new Worker(blobUrl);
      worker.onmessage = () => onTick();
    }
  } catch {
    worker = null;
  }

  return {
    start() {
      if (worker) {
        worker.postMessage('start');
      } else {
        startFallback();
      }
    },
    stop() {
      if (worker) {
        worker.postMessage('stop');
      } else {
        stopFallback();
      }
    },
    dispose() {
      this.stop();
      if (worker) {
        worker.terminate();
        worker = null;
      }
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
        blobUrl = null;
      }
    },
  };
}

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

let wakeLockSentinel: WakeLockSentinelLike | null = null;

export async function acquireWakeLock(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
  };
  if (!nav.wakeLock) return false;
  if (wakeLockSentinel && !wakeLockSentinel.released) return true;
  try {
    wakeLockSentinel = await nav.wakeLock.request('screen');
    return true;
  } catch {
    return false;
  }
}

export async function releaseWakeLock(): Promise<void> {
  if (!wakeLockSentinel) return;
  try {
    if (!wakeLockSentinel.released) {
      await wakeLockSentinel.release();
    }
  } catch {
    // ignore
  } finally {
    wakeLockSentinel = null;
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function sendBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/favicon.png',
      silent: true, // We play our own warm Web Audio chime
    });
  } catch {
    // ignore
  }
}
