import Phaser from 'phaser';
import { t } from '../i18n';
import { isTouchDevice } from './device';

export function installDeviceShell(game: Phaser.Game): void {
  const app = document.getElementById('app');
  if (!app) return;
  const overlay = document.createElement('section');
  overlay.className = 'device-shell-overlay';
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-live', 'assertive');
  overlay.hidden = true;
  const phone = document.createElement('div');
  phone.className = 'device-shell-phone';
  phone.setAttribute('aria-hidden', 'true');
  const message = document.createElement('div');
  message.className = 'device-shell-message';
  const button = document.createElement('button');
  button.className = 'device-shell-button';
  button.type = 'button';
  overlay.append(phone, message, button);
  app.append(overlay);

  let visible = false;
  const refresh = (): void => {
    game.scale.refresh();
    const shouldShow = isTouchDevice() && window.innerHeight > window.innerWidth;
    message.textContent = t('rotatePhone');
    button.textContent = t('fullscreen');
    if (shouldShow !== visible) {
      visible = shouldShow;
      overlay.hidden = !visible;
      const scene = game.scene.getScene('Game') as Phaser.Scene | null;
      if (scene && game.scene.isActive('Game')) scene.events.emit('device-shell-portrait', visible);
    }
  };
  const fullscreen = async (): Promise<void> => {
    try {
      if (!document.fullscreenElement) await app.requestFullscreen();
    } catch { /* Fullscreen can be unavailable or declined by the browser. */ }
    try {
      const orientation = screen.orientation as ScreenOrientation & { lock?: (value: 'landscape') => Promise<void> };
      await orientation.lock?.('landscape');
    }
    catch { /* Some mobile browsers do not support orientation locking. */ }
    refresh();
  };
  const installed = window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: fullscreen)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (installed && isTouchDevice()) {
    document.addEventListener('pointerdown', () => { void fullscreen(); }, { once: true, capture: true });
  }
  const onResize = (): void => refresh();
  button.addEventListener('click', () => { void fullscreen(); });
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.visualViewport?.addEventListener('resize', onResize);
  refresh();
}