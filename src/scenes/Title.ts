import { t } from '../i18n';
import { state } from '../config/matchConfig';
import { MenuScene } from './menu';
import { FONT_TITLE } from '../ui/theme';
import { createMenuBackdrop, type MenuBackdrop } from './menuBackdrop';
import { hasGang } from '../assets/gangSprites';
import { isTouchDevice } from '../ui/device';
import { artKey } from '../assets/art';

export class Title extends MenuScene {
  private menuBackdrop: MenuBackdrop | null = null;
  constructor() { super('Title'); }
  protected back(): void { this.startScene('MainMenu'); }
  protected render(): void {
    this.menuBackdrop = createMenuBackdrop(this);
    const logoKey = artKey(this, 'logo-killsect');
    const source = logoKey ? this.textures.get(logoKey).getSourceImage() : null;
    const logo = source && logoKey
      ? this.image(logoKey, 960, -200, 1050, 1050 * source.height / source.width)
      : this.text(960, -200, 'KILLSECT', 96, '#72e0cb', FONT_TITLE);
    if (logo) {
      const baseScaleY = logo.scaleY;
      if (state.settings.reducedMotion) logo.setY(220);
      else this.tweens.add({ targets: logo, y: 220, duration: 650, ease: 'Back.Out', onComplete: () => {
        this.tweens.add({ targets: logo, scaleY: baseScaleY * 0.94, duration: 90, yoyo: true, ease: 'Sine.InOut', onComplete: () => {
          this.tweens.add({ targets: logo, y: 226, duration: 2300, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
        } });
      } });
    }
    this.addTitleInsect('beetle', 800, false);
    this.addTitleInsect('ant', 1120, true);
    const prompt = this.button(960, 790, 500, 90, t(isTouchDevice() ? 'tapStart' : 'press'), () => this.back());
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  }
  update(time: number, delta: number): void { this.menuBackdrop?.update(time, delta); }
  applyGraphicsSettings(): void { this.menuBackdrop?.applySettings(); }
  create(): void {
    this.menuBackdrop = null;
    super.create();
    const keyboard = this.input.keyboard!;
    const proceed = (): void => this.startScene('MainMenu');
    keyboard.once('keydown', proceed);
    this.input.once('pointerdown', proceed);
    this.events.once('shutdown', () => { keyboard.off('keydown', proceed); this.input.off('pointerdown', proceed); });
  }
  private addTitleInsect(species: 'beetle' | 'ant', x: number, flipped: boolean): void {
    if (!hasGang(this, species)) return;
    const texture = `hd2d2-${species}`;
    const idleFrame = `${species}_idle_0`;
    const insect = this.add.sprite(x, 1010, texture, idleFrame).setOrigin(0.5, 0.984375).setScale(1.7).setFlipX(flipped);
    this.menuBackdrop?.detailLayer.add(insect);
    if (!state.settings.reducedMotion) {
      insect.play(`${species}-idle`);
      this.time.addEvent({ delay: 4800, loop: true, callback: () => {
        if (!insect.active || !this.anims.exists(`${species}-taunt`)) return;
        insect.play(`${species}-taunt`);
        this.time.delayedCall(1000, () => { if (insect.active) insect.play(`${species}-idle`); });
      } });
    }
  }
}