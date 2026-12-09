import React from 'react';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaContextValue {
  installAvailable: boolean;
  isIos: boolean;
  isStandalone: boolean;
  offline: boolean;
  updateAvailable: boolean;
  install: () => Promise<void>;
  update: () => void;
}

const PwaContext = React.createContext<PwaContextValue | null>(null);

export const usePwa = () => {
  const value = React.useContext(PwaContext);
  if (!value) throw new Error('PwaProvider is missing');
  return value;
};

export const PwaProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [installPrompt, setInstallPrompt] = React.useState<InstallPromptEvent | null>(null);
  const [offline, setOffline] = React.useState(!navigator.onLine);
  const [waitingWorker, setWaitingWorker] = React.useState<ServiceWorker | null>(null);
  const [isStandalone, setIsStandalone] = React.useState(() => window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
  const reloadRequested = React.useRef(false);
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  React.useEffect(() => {
    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => { setInstallPrompt(null); setIsStandalone(true); };
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    const displayMode = window.matchMedia('(display-mode: standalone)');
    const onDisplayMode = () => setIsStandalone(displayMode.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    displayMode.addEventListener('change', onDisplayMode);
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      displayMode.removeEventListener('change', onDisplayMode);
    };
  }, []);

  React.useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let disposed = false;
    let registration: ServiceWorkerRegistration | undefined;
    let interval: ReturnType<typeof setInterval> | undefined;
    const checkWaiting = () => setWaitingWorker(registration?.waiting || null);
    const onControllerChange = () => { if (reloadRequested.current) window.location.reload(); };
    const onVisibilityChange = () => { if (document.visibilityState === 'visible') void registration?.update().catch(() => undefined); };
    const onLoad = () => {
      void navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then((ready) => {
        if (disposed) return;
        registration = ready;
        checkWaiting();
        ready.addEventListener('updatefound', () => {
          const worker = ready.installing;
          worker?.addEventListener('statechange', () => { if (worker.state === 'installed' && navigator.serviceWorker.controller) checkWaiting(); });
        });
        void ready.update().catch(() => undefined);
        interval = setInterval(() => void ready.update().catch(() => undefined), 60 * 60 * 1000);
        document.addEventListener('visibilitychange', onVisibilityChange);
      }).catch(() => undefined);
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    if (document.readyState === 'complete') onLoad();
    else window.addEventListener('load', onLoad, { once: true });
    return () => {
      disposed = true;
      window.removeEventListener('load', onLoad);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (interval) clearInterval(interval);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch {
      // Browser may revoke the prompt when its installability state changes.
    }
    setInstallPrompt(null);
  };
  const update = () => {
    if (!waitingWorker) return;
    reloadRequested.current = true;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  };
  return <PwaContext.Provider value={{ installAvailable: Boolean(installPrompt), isIos, isStandalone, offline, updateAvailable: Boolean(waitingWorker), install, update }}>{children}</PwaContext.Provider>;
};

export const PwaNotices: React.FC = () => {
  const { offline, updateAvailable, update } = usePwa();
  if (!offline && !updateAvailable) return null;
  return <div className="fixed top-2 left-1/2 z-[1000] w-[min(92vw,30rem)] -translate-x-1/2 space-y-2" role="status" aria-live="polite">
    {offline && <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950 shadow-lg dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">Koneksi internet terputus. Data sekolah memerlukan koneksi untuk diakses.</div>}
    {updateAvailable && <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-white px-4 py-3 text-sm text-slate-900 shadow-lg dark:border-blue-800 dark:bg-slate-900 dark:text-slate-100"><span>Versi baru Madrasaqu tersedia.</span><button type="button" onClick={update} className="min-h-11 shrink-0 rounded-lg bg-blue-600 px-3 font-semibold text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">Muat ulang</button></div>}
  </div>;
};
