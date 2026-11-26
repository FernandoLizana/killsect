import type Phaser from 'phaser';
import { t } from '../i18n';

const MENU_SCENES = ['Title', 'MainMenu', 'MatchSetup', 'Options', 'Controls', 'JoystickSetup', 'HowToPlay', 'OnlineLobby', 'Leaderboard'];

function isLocalhost(): boolean {
  const hostname = window.location.hostname.toLowerCase();
  return hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '::1' || hostname === '[::1]' || /^127\./.test(hostname);
}

function isMenuVisible(game: Phaser.Game): boolean {
  if (game.scene.isActive('Game') || game.scene.isPaused('Game') || game.scene.isSleeping('Game')) return false;
  if (game.scene.isActive('Pause')) return false;
  for (let index = 0; index < MENU_SCENES.length; index++) if (game.scene.isActive(MENU_SCENES[index]!)) return true;
  return false;
}

function warmableAsset(value: string): boolean {
  try {
    const url = new URL(value, window.location.href);
    return url.origin === window.location.origin && (
      /^\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(?:js|css)$/.test(url.pathname)
      || /^\/assets\/(?:art|hd2d2|fonts|ui|sfx)\//.test(url.pathname)
      || url.pathname.startsWith('/icons/')
      || url.pathname === '/manifest.webmanifest'
    );
  } catch {
    return false;
  }
}

function warmVisitedAssets(worker: ServiceWorker | null): void {
  if (!worker) return;
  const urls = new Set<string>();
  for (const entry of performance.getEntriesByType('resource')) {
    if (warmableAsset(entry.name)) urls.add(entry.name);
    if (urls.size >= 300) break;
  }
  if (urls.size > 0) worker.postMessage({ type: 'CACHE_URLS', urls: [...urls] });
}

export function registerPwa(game: Phaser.Game): void {
  if (!import.meta.env.PROD || isLocalhost() || !('serviceWorker' in navigator)) return;

  const toast = document.createElement('button');
  toast.type = 'button';
  toast.hidden = true;
  toast.textContent = t('pwaUpdate');
  toast.setAttribute('aria-label', t('pwaUpdate'));
  Object.assign(toast.style, {
    position: 'fixed',
    zIndex: '100001',
    left: '50%',
    bottom: 'calc(20px + env(safe-area-inset-bottom))',
    transform: 'translateX(-50%)',
    maxWidth: 'calc(100vw - 32px)',
    padding: '12px 18px',
    border: '3px solid #72e0cb',
    borderRadius: '4px',
    background: '#142132',
    color: '#fff2c9',
    boxShadow: '0 4px 0 #080b14',
    font: '700 14px Silkscreen, monospace',
    cursor: 'pointer',
  });
  (document.getElementById('app') ?? document.body).append(toast);

  let registration: ServiceWorkerRegistration | null = null;
  let reloadOnControllerChange = false;
  let reloading = false;
  const refreshToast = (): void => {
    const waiting = registration?.waiting;
    toast.hidden = !waiting || !isMenuVisible(game);
    if (!toast.hidden) {
      const label = t('pwaUpdate');
      if (toast.textContent !== label) { toast.textContent = label; toast.setAttribute('aria-label', label); }
    }
  };

  toast.addEventListener('click', () => {
    if (!registration?.waiting || !isMenuVisible(game)) return;
    reloadOnControllerChange = true;
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    toast.hidden = true;
  });

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadOnControllerChange && !reloading) {
      reloading = true;
      window.location.reload();
      return;
    }
    warmVisitedAssets(navigator.serviceWorker.controller);
  });

  const currentScript = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
  const currentAsset = currentScript ? new URL(currentScript).pathname : '';
  const workerUrl = currentAsset ? `/sw.js?build=${encodeURIComponent(currentAsset)}` : '/sw.js';
  void navigator.serviceWorker.register(workerUrl, { updateViaCache: 'none' }).then((registered) => {
    registration = registered;
    const checkForWaitingWorker = (): void => refreshToast();
    registered.addEventListener('updatefound', () => {
      registered.installing?.addEventListener('statechange', checkForWaitingWorker);
    });
    registered.addEventListener('update', checkForWaitingWorker);
    checkForWaitingWorker();
    const checkForUpdate = async (): Promise<void> => {
      try {
        await registered.update();
        const current = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
        if (!current) return;
        const response = await fetch('/', { cache: 'no-store' });
        if (!response.ok || response.type === 'opaque') return;
        const html = await response.text();
        const asset = html.match(/(?:src|href)=["'](\/assets\/[^"']+-[A-Za-z0-9_-]{8,}\.js)["']/)?.[1];
        if (!asset || new URL(asset, window.location.origin).href === current) return;
        const updated = await navigator.serviceWorker.register(`/sw.js?build=${encodeURIComponent(asset)}`, { updateViaCache: 'none' });
        registration = updated;
        refreshToast();
      } catch { /* Offline update checks leave the current version untouched. */ }
    };
    void checkForUpdate();
    window.setInterval(() => { void checkForUpdate(); }, 30 * 60 * 1000);
    game.events.on('poststep', refreshToast);
    window.setTimeout(() => warmVisitedAssets(registered.active), 5000);
    window.setTimeout(() => warmVisitedAssets(registered.active), 20000);
  }).catch(() => undefined);
}