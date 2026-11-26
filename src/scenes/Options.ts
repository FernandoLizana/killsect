import Phaser from 'phaser';
import { saveSettings, state } from '../config/matchConfig';
import { t } from '../i18n';
import { MenuScene } from './menu';
import { FONT_TITLE } from '../ui/theme';
import { isTouchDevice } from '../ui/device';

export class Options extends MenuScene {
  private caller = 'MainMenu';
  constructor() { super('Options'); }
  init(data: { caller?: string }): void { this.caller = data.caller ?? 'MainMenu'; }
  protected back(): void {
    this.fadeOut(() => {
      saveSettings();
      if (this.caller === 'Pause') { this.scene.stop(); this.scene.resume('Pause'); }
      else this.scene.start(this.caller);
    });
  }
  protected render(): void {
    const touch = isTouchDevice();
    const volumeY = touch ? 220 : 290;
    const firstRow = touch ? 350 : 380;
    const rowGap = touch ? 120 : 75;
    const controlsY = touch ? 830 : 790;
    const finalRow = touch ? 950 : 930;
    this.background(); this.text(960, 80, t('options'), 64, '#72e0cb', FONT_TITLE); this.panel(960, 550, 1100, touch ? 1000 : 820);
    this.text(720, touch ? 150 : 210, t('volume'), 34);
    this.button(810, volumeY, 65, 60, '−', () => this.setVolume(state.settings.volume - 10));
    this.button(1110, volumeY, 65, 60, '+', () => this.setVolume(state.settings.volume + 10));
    const track = this.add.graphics(); this.layer.add(track);
    const zone = this.add.zone(960, volumeY, 200, touch ? 120 : 60).setInteractive(); this.layer.add(zone);
    const value = this.text(960, volumeY - 40, '', 25);
    const draw = (): void => {
      track.clear().lineStyle(10, 0x52667c).lineBetween(860, volumeY, 1060, volumeY);
      track.fillStyle(0x72e0cb).fillCircle(860 + state.settings.volume * 2, volumeY, 13);
      value.setText(`${state.settings.volume}%`);
    };
    const drag = (pointer: Phaser.Input.Pointer): void => {
      state.settings.volume = Math.max(0, Math.min(100, Math.round((pointer.worldX - 860) / 2)));
      this.sound.volume = state.settings.volume / 100; draw();
    };
    draw(); zone.on('pointerdown', drag);
    zone.on('pointermove', (pointer: Phaser.Input.Pointer) => { if (pointer.isDown) drag(pointer); });
    this.button(710, firstRow, 380, 65, `${t('music')}: ${state.settings.musicVolume}%`, () => { state.settings.musicVolume = (state.settings.musicVolume + 10) % 110; this.refresh(); });
    this.button(1210, firstRow, 380, 65, `${t('sfx')}: ${state.settings.sfxVolume}%`, () => { state.settings.sfxVolume = (state.settings.sfxVolume + 10) % 110; this.refresh(); });
    this.button(710, firstRow + rowGap, 500, 65, `${t('language')}: ${state.settings.language.toUpperCase()}`, () => { state.settings.language = state.settings.language === 'es' ? 'en' : 'es'; this.refresh(); });
    this.button(1210, firstRow + rowGap, 500, 65, `${t('hints')}: ${t(state.settings.showHints ? 'on' : 'off')}`, () => { state.settings.showHints = !state.settings.showHints; this.refresh(); });
    const qualityLabel = state.settings.quality === 'auto' ? 'qualityAuto' : state.settings.quality === 'high' ? 'qualityHigh' : 'qualityLow';
    this.button(710, firstRow + rowGap * 2, 500, 65, `${t('quality')}: ${t(qualityLabel)}`, () => {
      const choices = ['auto', 'high', 'low'] as const;
      state.settings.quality = choices[(choices.indexOf(state.settings.quality) + 1) % choices.length];
      this.refresh();
    });
    this.button(1210, firstRow + rowGap * 2, 500, 65, `${t('insects')}: ${t(state.settings.insectStyle === 'gang' ? 'gang' : 'classics')}`, () => {
      state.settings.insectStyle = state.settings.insectStyle === 'gang' ? 'classic' : 'gang';
      this.refresh();
    });
    this.button(710, firstRow + rowGap * 3, 500, 65, `${t('reducedMotion')}: ${t(state.settings.reducedMotion ? 'on' : 'off')}`, () => {
      state.settings.reducedMotion = !state.settings.reducedMotion;
      this.refresh();
    });
    const touchChoice = state.settings.touchControls === 'auto' ? 'qualityAuto' : state.settings.touchControls === 'on' ? 'on' : 'off';
    this.button(1210, firstRow + rowGap * 3, 500, 65, `${t('touchControls')}: ${t(touchChoice)}`, () => {
      const choices = ['auto', 'on', 'off'] as const;
      state.settings.touchControls = choices[(choices.indexOf(state.settings.touchControls) + 1) % choices.length];
      this.refresh();
    });
    const controlProfileKey = state.settings.controls.profile === 'modern' ? 'controlsProfileModern'
      : state.settings.controls.profile === 'custom' ? 'controlsProfileCustom' : 'controlsProfileArtillery';
    this.button(710, controlsY, 500, 60, `${t('controlsProfile')}: ${t(controlProfileKey)}`, () => {
      const choices = ['artillery', 'modern'] as const;
      const index = choices.indexOf(state.settings.controls.profile as typeof choices[number]);
      state.settings.controls.profile = choices[(index + 1) % choices.length]!;
      this.refresh();
    });
    this.button(1210, controlsY, 500, 60, t('editControls'), () => this.startScene('Controls', { caller: 'Options', optionsCaller: this.caller }));
    this.button(650, finalRow, 320, 55, t('joystickSetup'), () => {
      this.scene.launch('JoystickSetup', { caller: 'Options' });
      this.scene.pause('Options');
    });
    this.button(1030, finalRow, 420, 55, `${t('insectBarks')}: ${t(state.settings.insectBarks ? 'on' : 'off')}`, () => { state.settings.insectBarks = !state.settings.insectBarks; this.refresh(); });
    this.button(1370, finalRow, 200, 55, t('accept'), () => this.back());
  }
  private setVolume(value: number): void { state.settings.volume = Math.max(0, Math.min(100, value)); this.sound.volume = state.settings.volume / 100; this.refresh(); }
}