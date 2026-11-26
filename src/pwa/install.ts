import { state } from '../config/matchConfig';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type InstallPresentation = 'prompt' | 'ios' | null;

let deferredPrompt: InstallPromptEvent | null = null;
let initialized = false;
const listeners = new Set<() => void>();

function isInstalled(): boolean {
  const displayMode = window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: fullscreen)').matches;
  return displayMode || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIosSafari(): boolean {
  const navigatorWithPlatform = navigator as Navigator & { standalone?: boolean; userAgentData?: { platform?: string } };
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return ios && !isInstalled() && !navigatorWithPlatform.standalone;
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function initializeInstallPrompt(): void {
  if (initialized) return;
  initialized = true;
  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
}

export function getInstallPresentation(): InstallPresentation {
  if (isInstalled()) return null;
  if (deferredPrompt) return 'prompt';
  return isIosSafari() && !state.settings.iosInstallHintDismissed ? 'ios' : null;
}

export function onInstallStateChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function promptInstall(): Promise<void> {
  const prompt = deferredPrompt;
  if (!prompt) return;
  deferredPrompt = null;
  notify();
  try {
    await prompt.prompt();
    await prompt.userChoice;
  } catch { /* The browser may reject an install prompt after navigation. */ }
  notify();
}