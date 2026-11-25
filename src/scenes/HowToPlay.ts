import { t } from '../i18n';
import { MenuScene } from './menu';
import { FONT_TITLE } from '../ui/theme';

export class HowToPlay extends MenuScene {
  constructor() { super('HowToPlay'); }
  protected back(): void { this.startScene('MainMenu'); }
  protected render(): void {
    this.background(); this.text(960, 150, t('how'), 64, '#72e0cb', FONT_TITLE); this.panel(960, 540, 1300, 670);
    this.text(960, 390, t('controls'), 32).setLineSpacing(20);
    this.text(960, 690, t('goal'), 28).setWordWrapWidth(1100);
    this.button(960, 900, 300, 80, t('back'), () => this.back());
  }
}