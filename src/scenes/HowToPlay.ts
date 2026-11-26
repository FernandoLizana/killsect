import { t } from '../i18n';
import { MenuScene } from './menu';
import { FONT_TITLE } from '../ui/theme';
import { createControlsHelp } from '../ui/ControlsHelp';

export class HowToPlay extends MenuScene {
  constructor() { super('HowToPlay'); }
  protected back(): void { this.startScene('MainMenu'); }
  protected render(): void {
    this.background(); this.text(960, 150, t('how'), 64, '#72e0cb', FONT_TITLE); this.panel(960, 540, 1300, 670);
    createControlsHelp(this, this.layer, { x: 960, y: 450, width: 1220, height: 410, rowHeight: 26, fontSize: 15 });
    this.text(960, 715, t('goal'), 26).setWordWrapWidth(1100);
    this.button(960, 900, 300, 80, t('back'), () => this.back());
  }
}