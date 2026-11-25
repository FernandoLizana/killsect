import { t } from '../i18n';
import { MenuScene } from './menu';
import { FONT_TITLE } from '../ui/theme';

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
    this.panel(960, 540, 700, 650); this.text(960, 300, t('paused'), 64, '#72e0cb', FONT_TITLE);
    this.button(960, 440, 420, 80, t('resume'), () => this.back());
    this.button(960, 560, 420, 80, t('options'), () => { this.scene.pause(); this.scene.launch('Options', { caller: 'Pause' }); });
    this.button(960, 680, 420, 80, t('abandon'), () => this.fadeOut(() => { this.scene.stop('Game'); this.scene.start('MainMenu'); }));
  }
}