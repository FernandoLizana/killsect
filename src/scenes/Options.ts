import Phaser from 'phaser';
import { applyFpsLimit, saveSettings, state, type ColorPalette, type GraphicsPreset, type ScreenShake, type TextSize } from '../config/matchConfig';
import { t, type TextKey } from '../i18n';
import { sfx } from '../audio/Sfx';
import { MenuScene } from './menu';
import { FONT_TITLE } from '../ui/theme';

const tabs: TextKey[] = ['optionsTabGraphics', 'optionsTabAudio', 'optionsTabControls', 'optionsTabAccessibility', 'optionsTabGame'];

export class Options extends MenuScene {
  private caller = 'MainMenu';
  private activeTab = 0;
  private persistTimer: number | null = null;
  constructor() { super('Options'); }
  init(data: { caller?: string }): void { this.caller = data.caller ?? 'MainMenu'; this.activeTab = 0; }
  protected back(): void {
    this.fadeOut(() => {
      if (this.persistTimer !== null) window.clearTimeout(this.persistTimer);
      this.persistTimer = null;
      saveSettings();
      if (this.caller === 'Pause') { this.scene.stop(); this.scene.resume('Pause'); }
      else this.scene.start(this.caller);
    });
  }
  protected render(): void {
    this.background(); this.text(960, 65, t('options'), 64, '#72e0cb', FONT_TITLE); this.panel(960, 565, 1700, 850);
    this.tabs(tabs, this.activeTab, (index) => { this.activeTab = index; this.refresh(); });
    if (this.activeTab === 0) this.renderGraphics();
    else if (this.activeTab === 1) this.renderAudio();
    else if (this.activeTab === 2) this.renderControls();
    else if (this.activeTab === 3) this.renderAccessibility();
    else this.renderGame();
    this.button(960, 955, 360, 60, t('accept'), () => this.back());
  }
  private renderGraphics(): void {
    const presetLabels: Record<GraphicsPreset, TextKey> = {
      auto: 'qualityAuto', low: 'qualityLow', medium: 'presetMedium', high: 'qualityHigh', ultra: 'presetUltra', custom: 'presetCustom',
    };
    const presets: Exclude<GraphicsPreset, 'custom'>[] = ['auto', 'low', 'medium', 'high', 'ultra'];
    const shownPreset = state.settings.graphicsPreset;
    this.settingButton(960, 285, 1000, 80, 'quality', t(presetLabels[shownPreset]), () => {
      const current = presets.indexOf(shownPreset as Exclude<GraphicsPreset, 'custom'>);
      this.applyPreset(presets[(current + 1 + presets.length) % presets.length]!);
    });
    const toggles: [TextKey, boolean, (value: boolean) => void][] = [
      ['postProcessing', state.settings.postProcessing, (value) => { state.settings.postProcessing = value; }],
      ['dynamicLights', state.settings.dynamicLights, (value) => { state.settings.dynamicLights = value; }],
      ['shadows', state.settings.shadows, (value) => { state.settings.shadows = value; }],
      ['backgroundParallax', state.settings.backgroundParallax, (value) => { state.settings.backgroundParallax = value; }],
      ['impactFlashes', state.settings.impactFlashes, (value) => { state.settings.impactFlashes = value; }],
      ['heatEffects', state.settings.heatEffects, (value) => { state.settings.heatEffects = value; }],
    ];
    const leftX = 520; const rightX = 1400; const rows = [395, 510, 625];
    toggles.forEach(([key, enabled, set], index) => {
      const column = index < 3 ? 0 : 1; const row = index % 3;
      this.settingButton(column === 0 ? leftX : rightX, rows[row]!, 760, 80, key, t(enabled ? 'on' : 'off'), () => {
        set(!enabled); state.settings.graphicsPreset = 'custom'; this.persist(); this.applyGraphics(); this.refresh();
      });
    });
    const densityLabel: TextKey = state.settings.particleDensity === 25 ? 'percent25' : state.settings.particleDensity === 50 ? 'percent50' : 'percent100';
    this.settingButton(leftX, 740, 760, 80, 'particleDensity', t(densityLabel), () => {
      const choices = [25, 50, 100] as const;
      state.settings.particleDensity = choices[(choices.indexOf(state.settings.particleDensity) + 1) % choices.length]!;
      state.settings.graphicsPreset = 'custom'; this.persist(); this.applyGraphics(); this.refresh();
    });
    const fpsLabel: TextKey = state.settings.fpsLimit === '30' ? 'fps30' : state.settings.fpsLimit === '60' ? 'fps60' : 'fpsUnlimited';
    this.settingButton(rightX, 740, 760, 80, 'fpsLimit', t(fpsLabel), () => {
      const choices = ['30', '60', 'unlimited'] as const;
      state.settings.fpsLimit = choices[(choices.indexOf(state.settings.fpsLimit) + 1) % choices.length]!;
      state.settings.graphicsPreset = 'custom'; this.persist(); this.applyGraphics(); this.refresh();
    });
    this.text(960, 800, t('fpsLimitHint'), 18);
  }
  private applyPreset(preset: Exclude<GraphicsPreset, 'custom'>): void {
    const settings = state.settings;
    settings.graphicsPreset = preset;
    settings.quality = preset === 'auto' ? 'auto' : preset === 'low' ? 'low' : 'high';
    settings.postProcessing = true; settings.dynamicLights = true; settings.shadows = true;
    settings.particleDensity = 100; settings.backgroundParallax = true; settings.impactFlashes = true; settings.heatEffects = true;
    settings.fpsLimit = 'unlimited';
    if (preset === 'medium') {
      settings.dynamicLights = false; settings.particleDensity = 50; settings.impactFlashes = false; settings.heatEffects = false; settings.fpsLimit = '60';
    } else if (preset === 'ultra') settings.fpsLimit = '60';
    this.persist(); this.applyGraphics(true); this.refresh();
  }
  private applyGraphics(resetAutoQuality = false): void {
    applyFpsLimit(this.game);
    for (const key of ['Game', 'MainMenu', 'Title']) {
      try {
        const scene = this.scene.get(key) as Phaser.Scene & { applyGraphicsSettings?: (resetAutoQuality?: boolean) => void };
        scene.applyGraphicsSettings?.(resetAutoQuality);
      } catch { /* Scenes that have not been registered yet have no live graphics to update. */ }
    }
  }
  private renderAudio(): void {
    const rows = [285, 390, 495, 600, 705];
    const audioRows: [TextKey, number, (value: number) => void][] = [
      ['masterVolume', state.settings.volume, (value) => { state.settings.volume = value; }],
      ['music', state.settings.musicVolume, (value) => { state.settings.musicVolume = value; }],
      ['sfx', state.settings.sfxVolume, (value) => { state.settings.sfxVolume = value; }],
      ['voiceVolume', state.settings.voiceVolume, (value) => { state.settings.voiceVolume = value; }],
      ['ambientVolume', state.settings.ambientVolume, (value) => { state.settings.ambientVolume = value; }],
    ];
    audioRows.forEach(([key, value, set], index) => {
      this.slider(960, rows[index]!, 1180, 82, t(key), value, (next) => { set(next); this.applyAudio(); this.persist(); }, 5, true);
    });
    this.settingButton(960, 805, 900, 72, 'muteWhenHidden', t(state.settings.muteWhenHidden ? 'on' : 'off'), () => {
      state.settings.muteWhenHidden = !state.settings.muteWhenHidden; this.applyAudio(); this.persist(); this.refresh();
    });
    this.text(960, 861, t('muteWhenHiddenHint'), 18);
  }
  private renderControls(): void {
    const controlProfileKey: TextKey = state.settings.controls.profile === 'modern' ? 'controlsProfileModern'
      : state.settings.controls.profile === 'custom' ? 'controlsProfileCustom' : 'controlsProfileArtillery';
    this.settingButton(700, 330, 620, 80, 'controlsProfile', t(controlProfileKey), () => {
      const choices = ['artillery', 'modern'] as const;
      const index = choices.indexOf(state.settings.controls.profile as typeof choices[number]);
      state.settings.controls.profile = choices[(index + 1) % choices.length]!;
      this.persist(); this.refresh();
    });
    this.settingButton(1220, 330, 420, 80, 'vibration', t(state.settings.vibration ? 'on' : 'off'), () => {
      state.settings.vibration = !state.settings.vibration; this.persist(); this.refresh();
    });
    this.button(960, 460, 1000, 76, t('editControls'), () => {
      this.persist(); this.startScene('Controls', { caller: 'Options', optionsCaller: this.caller });
    });
    this.button(700, 590, 620, 76, t('joystickSetup'), () => {
      this.persist(); this.scene.launch('JoystickSetup', { caller: 'Options' }); this.scene.pause('Options');
    });
    const touchChoice: TextKey = state.settings.touchControls === 'auto' ? 'qualityAuto' : state.settings.touchControls === 'on' ? 'on' : 'off';
    this.settingButton(1220, 590, 620, 80, 'touchControls', t(touchChoice), () => {
      const choices = ['auto', 'on', 'off'] as const;
      state.settings.touchControls = choices[(choices.indexOf(state.settings.touchControls) + 1) % choices.length]!;
      this.persist(); this.refresh();
    });
  }
  private renderAccessibility(): void {
    const paletteLabels: Record<ColorPalette, TextKey> = {
      normal: 'paletteNormal', deuteranopia: 'paletteDeuteranopia', protanopia: 'paletteProtanopia', tritanopia: 'paletteTritanopia',
    };
    const palettes: ColorPalette[] = ['normal', 'deuteranopia', 'protanopia', 'tritanopia'];
    const shakeLabels: Record<ScreenShake, TextKey> = { 0: 'shake0', 50: 'shake50', 100: 'shake100' };
    const textLabels: Record<TextSize, TextKey> = { 100: 'text100', 125: 'text125', 150: 'text150' };
    const rows = [300, 420, 540, 660];
    this.settingButton(520, rows[0]!, 760, 80, 'reducedMotion', t(state.settings.reducedMotion ? 'on' : 'off'), () => this.updateAccessibility(() => { state.settings.reducedMotion = !state.settings.reducedMotion; }));
    this.settingButton(1400, rows[0]!, 760, 80, 'colourPalette', t(paletteLabels[state.settings.colorPalette]), () => this.updateAccessibility(() => {
      state.settings.colorPalette = palettes[(palettes.indexOf(state.settings.colorPalette) + 1) % palettes.length]!;
    }));
    this.settingButton(520, rows[1]!, 760, 80, 'screenShake', t(shakeLabels[state.settings.screenShake]), () => this.updateAccessibility(() => {
      const choices: ScreenShake[] = [0, 50, 100];
      state.settings.screenShake = choices[(choices.indexOf(state.settings.screenShake) + 1) % choices.length]!;
    }));
    this.settingButton(1400, rows[1]!, 760, 80, 'flashReduction', t(state.settings.flashReduction ? 'on' : 'off'), () => this.updateAccessibility(() => { state.settings.flashReduction = !state.settings.flashReduction; }));
    this.settingButton(520, rows[2]!, 760, 80, 'textSize', t(textLabels[state.settings.textSize]), () => this.updateAccessibility(() => {
      const choices: TextSize[] = [100, 125, 150];
      state.settings.textSize = choices[(choices.indexOf(state.settings.textSize) + 1) % choices.length]!;
    }));
    this.settingButton(1400, rows[2]!, 760, 80, 'highContrastHud', t(state.settings.highContrastHud ? 'on' : 'off'), () => this.updateAccessibility(() => { state.settings.highContrastHud = !state.settings.highContrastHud; }));
    this.settingButton(520, rows[3]!, 760, 80, 'toggleCharge', t(state.settings.toggleCharge ? 'on' : 'off'), () => this.updateAccessibility(() => { state.settings.toggleCharge = !state.settings.toggleCharge; }));
    this.text(960, 725, t('toggleChargeHint'), 18);
  }
  private updateAccessibility(change: () => void): void {
    change(); this.persist();
    try {
      const game = this.scene.get('Game') as Phaser.Scene & { applyAccessibilitySettings?: () => void };
      game.applyAccessibilitySettings?.();
    } catch { /* No active match scene needs these settings from the title screen. */ }
    this.refresh();
  }
  private renderGame(): void {
    this.settingButton(700, 330, 620, 80, 'language', state.settings.language.toUpperCase(), () => {
      state.settings.language = state.settings.language === 'es' ? 'en' : 'es'; this.persist(); this.refresh();
    });
    this.settingButton(1220, 330, 620, 80, 'hints', t(state.settings.showHints ? 'on' : 'off'), () => {
      state.settings.showHints = !state.settings.showHints; this.persist(); this.refresh();
    });
    this.settingButton(700, 460, 620, 80, 'insects', t(state.settings.insectStyle === 'gang' ? 'gang' : 'classics'), () => {
      state.settings.insectStyle = state.settings.insectStyle === 'gang' ? 'classic' : 'gang'; this.persist(); this.refresh();
    });
    this.settingButton(1220, 460, 620, 80, 'insectBarks', t(state.settings.insectBarks ? 'on' : 'off'), () => {
      state.settings.insectBarks = !state.settings.insectBarks; this.persist(); this.refresh();
    });
    const goo = state.settings.forcedGoo ?? state.settings.goo;
    const gooLabel: TextKey = goo === 'familiar' ? 'gooFamiliar' : goo === 'intense' ? 'gooIntense' : 'gooOff';
    this.settingButton(960, 580, 1100, 80, 'gooSetting', t(gooLabel), () => {
      if (state.settings.forcedGoo) return;
      const choices = ['familiar', 'intense', 'off'] as const;
      state.settings.goo = choices[(choices.indexOf(state.settings.goo) + 1) % choices.length]!;
      this.persist(); this.refresh();
    });
    this.text(960, 641, t('gooHint'), 18);
    this.text(960, 682, t('gooWarning'), 18);
  }
  private settingButton(x: number, y: number, width: number, height: number, key: TextKey, value: string, action: () => void): void {
    this.button(x, y, width, height, t(key), action, undefined, true, value);
  }
  private applyAudio(): void {
    this.sound.volume = state.settings.muteWhenHidden && document.hidden ? 0 : state.settings.volume / 100;
    sfx.applySettings();
  }
  private persist(): void {
    if (this.persistTimer !== null) window.clearTimeout(this.persistTimer);
    this.persistTimer = window.setTimeout(() => { saveSettings(); this.persistTimer = null; }, 120);
  }
}