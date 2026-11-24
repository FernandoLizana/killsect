import Phaser from 'phaser';
import { saveSettings, state } from '../config/matchConfig';
import { t } from '../i18n';
import { MenuScene } from './menu';

export class Options extends MenuScene {
  private caller = 'MainMenu';
  constructor() { super('Options'); }
  init(data: { caller?: string }): void { this.caller = data.caller ?? 'MainMenu'; }
  protected back(): void {
    saveSettings();
    if (this.caller === 'Pause') { this.scene.stop(); this.scene.resume('Pause'); }
    else this.scene.start(this.caller);
  }
  protected render(): void {
    this.background(); this.text(960, 150, t('options'), 64, '#72e0cb'); this.panel(960, 520, 1100, 650);
    this.text(720, 350, t('volume'), 34);
    this.button(810, 435, 65, 60, '−', () => this.setVolume(state.settings.volume - 10));
    this.button(1110, 435, 65, 60, '+', () => this.setVolume(state.settings.volume + 10));
    const track = this.add.graphics(); this.layer.add(track);
    const zone = this.add.zone(960, 435, 200, 60).setInteractive(); this.layer.add(zone);
    const value = this.text(960, 385, '', 25);
    const draw = (): void => {
      track.clear().lineStyle(10, 0x52667c).lineBetween(860, 435, 1060, 435);
      track.fillStyle(0x72e0cb).fillCircle(860 + state.settings.volume * 2, 435, 13);
      value.setText(`${state.settings.volume}%`);
    };
    const drag = (pointer: Phaser.Input.Pointer): void => {
      state.settings.volume = Math.max(0, Math.min(100, Math.round((pointer.worldX - 860) / 2)));
      this.sound.volume = state.settings.volume / 100; draw();
    };
    draw(); zone.on('pointerdown', drag);
    zone.on('pointermove', (pointer: Phaser.Input.Pointer) => { if (pointer.isDown) drag(pointer); });
    this.button(710, 540, 380, 65, `${t('music')}: ${state.settings.musicVolume}%`, () => { state.settings.musicVolume = (state.settings.musicVolume + 10) % 110; this.refresh(); });
    this.button(1210, 540, 380, 65, `${t('sfx')}: ${state.settings.sfxVolume}%`, () => { state.settings.sfxVolume = (state.settings.sfxVolume + 10) % 110; this.refresh(); });
    this.button(960, 635, 500, 65, `${t('language')}: ${state.settings.language.toUpperCase()}`, () => { state.settings.language = state.settings.language === 'es' ? 'en' : 'es'; this.refresh(); });
    this.button(960, 720, 500, 65, `${t('hints')}: ${t(state.settings.showHints ? 'on' : 'off')}`, () => { state.settings.showHints = !state.settings.showHints; this.refresh(); });
    const qualityLabel = state.settings.quality === 'auto' ? 'qualityAuto' : state.settings.quality === 'high' ? 'qualityHigh' : 'qualityLow';
    this.button(710, 805, 380, 65, `${t('quality')}: ${t(qualityLabel)}`, () => {
      const choices = ['auto', 'high', 'low'] as const;
      state.settings.quality = choices[(choices.indexOf(state.settings.quality) + 1) % choices.length];
      this.refresh();
    });
    this.button(1210, 805, 380, 65, `${t('insects')}: ${t(state.settings.insectStyle === 'gang' ? 'gang' : 'classics')}`, () => {
      state.settings.insectStyle = state.settings.insectStyle === 'gang' ? 'classic' : 'gang';
      this.refresh();
    });
    this.button(960, 890, 500, 65, `${t('reducedMotion')}: ${t(state.settings.reducedMotion ? 'on' : 'off')}`, () => {
      state.settings.reducedMotion = !state.settings.reducedMotion;
      this.refresh();
    });
    this.button(960, 985, 300, 80, t('accept'), () => this.back());
  }
  private setVolume(value: number): void { state.settings.volume = Math.max(0, Math.min(100, value)); this.sound.volume = state.settings.volume / 100; this.refresh(); }
}