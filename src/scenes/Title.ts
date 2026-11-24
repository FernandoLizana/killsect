import { t } from '../i18n';
import { drawPlanet } from '../planet';
import { artKey } from '../assets/art';
import { MenuScene } from './menu';

export class Title extends MenuScene {
  constructor() { super('Title'); }
  protected back(): void { this.scene.start('MainMenu'); }
  protected render(): void {
    const hasBackground = this.background('bg-title', 0);
    if (!hasBackground) {
      const planet = this.add.graphics(); drawPlanet(planet, 0, 0, 173, 'medium', 1.1); planet.setPosition(960, 600); this.layer.add(planet);
      this.tweens.add({ targets: planet, angle: 360, duration: 120000, repeat: -1 });
    }
    const logo = artKey(this, 'logo-killsect');
    if (logo) {
      const source = this.textures.get(logo).getSourceImage();
      this.image(logo, 960, 220, 1050, 1050 * source.height / source.width);
    } else this.text(960, 360, 'KILLSECT', 150, '#72e0cb');
    this.button(960, 790, 500, 90, t('press'), () => this.back());
  }
  create(): void {
    super.create();
    const keyboard = this.input.keyboard!;
    const proceed = (): void => { this.scene.start('MainMenu'); };
    keyboard.once('keydown', proceed);
    this.events.once('shutdown', () => keyboard.off('keydown', proceed));
  }
}