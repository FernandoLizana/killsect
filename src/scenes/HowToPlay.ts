import { t } from '../i18n';
import { MenuScene } from './menu';
import { FONT_TITLE } from '../ui/theme';
import { createControlsHelp } from '../ui/ControlsHelp';

export class HowToPlay extends MenuScene {
  constructor() { super('HowToPlay'); }
  protected back(): void { this.startScene('MainMenu'); }
  protected render(): void {
    this.background(); this.text(960, 130, t('how'), 64, '#72e0cb', FONT_TITLE); this.panel(960, 540, 1300, 670);
    createControlsHelp(this, this.layer, { x: 960, y: 450, width: 1220, height: 410, rowHeight: 22, fontSize: 11 });
    this.text(960, 715, t('goal'), 18).setWordWrapWidth(1100);
    this.text(960, 765, t('howToModes'), 18);
    this.text(960, 804, t('weaponPanelHint'), 18);
    this.text(960, 841, t('touchControlsHint'), 14);
    this.button(960, 900, 300, 80, t('back'), () => this.back());
  }
}