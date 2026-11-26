import { t } from '../i18n';
import { MenuScene } from './menu';
import { FONT_TITLE } from '../ui/theme';
import { createControlsHelp } from '../ui/ControlsHelp';

export class Pause extends MenuScene {
  constructor() { super('Pause'); }
  create(): void {
    super.create();
    const resume = (): void => this.refresh();
    this.events.on('resume', resume);
    this.events.once('shutdown', () => this.events.off('resume', resume));
  }
  protected back(): void { this.fadeOut(() => { this.scene.stop(); this.scene.resume('Game'); }); }
  protected render(): void {
    const shade = this.add.graphics().fillStyle(0x080b14, 0.8).fillRect(0, 0, 1920, 1080); this.layer.add(shade);
    this.panel(960, 540, 1500, 900); this.text(960, 155, t('paused'), 64, '#72e0cb', FONT_TITLE);
    createControlsHelp(this, this.layer, { x: 620, y: 585, width: 800, height: 700, compact: true, rowHeight: 22, fontSize: 13 });
    this.button(1410, 400, 420, 80, t('resume'), () => this.back());
    this.button(1410, 535, 420, 80, t('options'), () => { this.scene.pause(); this.scene.launch('Options', { caller: 'Pause' }); });
    this.button(1410, 670, 420, 80, t('abandon'), () => this.fadeOut(() => { this.scene.stop('Game'); this.scene.start('MainMenu'); }));
  }
}