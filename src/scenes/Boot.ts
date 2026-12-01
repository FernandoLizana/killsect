import Phaser from 'phaser';
import { applyFpsLimit, state } from '../config/matchConfig';
import { artFileCount, preloadArt } from '../assets/art';
import { prepareGangAssets, queueGangAssets } from '../assets/gangSprites';
import { createSchemeIconTextures } from '../ui/schemeIcons';
import { textStyle } from '../ui/theme';
import { t } from '../i18n';
import { sfx } from '../audio/Sfx';
import { loadScenes } from './loadScenes';

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload(): void { queueGangAssets(this, ['beetle', 'ant']); }
  create(): void {
    prepareGangAssets(this);
    createSchemeIconTextures(this);
    applyFpsLimit(this.game);
    const syncAudioVisibility = (): void => {
      const muted = state.settings.muteWhenHidden && document.hidden;
      this.sound.volume = muted ? 0 : state.settings.volume / 100;
      sfx.setPageMuted(muted);
    };
    syncAudioVisibility();
    document.addEventListener('visibilitychange', syncAudioVisibility);
    this.game.events.once(Phaser.Core.Events.DESTROY, () => document.removeEventListener('visibilitychange', syncAudioVisibility));
    const firstScene = new URLSearchParams(window.location.search).has('room') ? 'OnlineLobby' : 'Title';
    this.add.rectangle(960, 540, 1920, 1080, 0x080b14);
    this.add.text(960, 420, 'KILLSECT', { ...textStyle(64, { title: true, shadow: true }), letterSpacing: 8 }).setOrigin(0.5);
    this.add.text(960, 510, t('loading'), textStyle(30, { shadow: true })).setOrigin(0.5);
    const percentage = this.add.text(960, 610, '0%', textStyle(22)).setOrigin(0.5);
    const bar = this.add.graphics();
    let completed = 0;
    const update = (): void => {
      const progress = ++completed / artFileCount();
      percentage.setText(`${Math.round(progress * 100)}%`);
      bar.clear().fillStyle(0x263449).fillRoundedRect(760, 560, 400, 12, 6)
        .fillStyle(0x83d8c0).fillRoundedRect(760, 560, 400 * progress, 12, 6);
    };
    const fonts = document.fonts ? Promise.race([
      Promise.all([document.fonts.load('700 64px "Silkscreen"'), document.fonts.load('400 32px "Pixelify Sans"'), document.fonts.load('700 32px "Pixelify Sans"')]).catch(() => undefined),
      new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
    ]) : Promise.resolve();
    void Promise.all([preloadArt(this, update), fonts, firstScene === 'OnlineLobby' ? loadScenes(this.game) : Promise.resolve()])
      .then(() => this.scene.start(firstScene));
  }
}