import { t, type TextKey } from '../i18n';
import { MenuScene } from './menu';

export class MainMenu extends MenuScene {
  private showingCredits = false;
  constructor() { super('MainMenu'); }
  create(): void { this.showingCredits = false; super.create(); }
  protected back(): void {
    if (this.showingCredits) { this.showingCredits = false; this.refresh(); }
    else this.scene.start('Title');
  }
  protected render(): void {
    this.background(); this.text(960, 130, 'KILLSECT', 86, '#72e0cb');
    if (this.showingCredits) {
      this.panel(960, 530, 900, 400); this.text(960, 450, t('credits'), 50); this.text(960, 540, t('creditsText'), 32);
      this.button(960, 650, 260, 70, t('close'), () => this.back()); return;
    }
    const description = this.text(960, 890, t('localDesc'), 28);
    const cards: { key: TextKey; desc: TextKey; action: () => void }[] = [
      { key: 'local', desc: 'localDesc', action: () => this.scene.start('MatchSetup') },
      { key: 'online', desc: 'onlineDesc', action: () => this.scene.start('OnlineLobby') },
      { key: 'ranking', desc: 'rankingDesc', action: () => this.scene.start('Leaderboard') },
      { key: 'how', desc: 'howDesc', action: () => this.scene.start('HowToPlay') },
      { key: 'options', desc: 'optionsDesc', action: () => this.scene.start('Options', { caller: 'MainMenu' }) },
      { key: 'credits', desc: 'creditsDesc', action: () => { this.showingCredits = true; this.refresh(); } },
    ];
    cards.forEach((card, i) => {
      const x = 550 + i % 3 * 410; const y = 365 + Math.floor(i / 3) * 260;
      this.button(x, y, 370, 200, t(card.key), card.action, () => description.setText(t(card.desc)));
      const icon = this.add.graphics(); icon.lineStyle(4, 0x72e0cb);
      if (card.key === 'local') { icon.strokeCircle(x, y - 58, 18); icon.lineBetween(x - 25, y - 58, x + 25, y - 58); }
      if (card.key === 'online') { icon.strokeCircle(x - 10, y - 58, 14); icon.strokeCircle(x + 13, y - 58, 14); icon.lineBetween(x - 10, y - 40, x + 13, y - 40); }
      if (card.key === 'ranking') { icon.lineBetween(x - 24, y - 39, x + 24, y - 39).lineBetween(x - 24, y - 39, x - 24, y - 58).lineBetween(x - 8, y - 39, x - 8, y - 72).lineBetween(x + 8, y - 39, x + 8, y - 50).lineBetween(x + 24, y - 39, x + 24, y - 65); }
      if (card.key === 'how') { icon.strokeRoundedRect(x - 20, y - 77, 40, 35, 5); icon.lineBetween(x, y - 77, x, y - 42); }
      if (card.key === 'options') { icon.strokeCircle(x, y - 58, 18); icon.strokeCircle(x, y - 58, 6); }
      if (card.key === 'credits') { icon.strokeCircle(x, y - 58, 18); icon.lineBetween(x, y - 62, x, y - 47); }
      this.layer.add(icon);
    });
    this.button(1710, 985, 270, 75, t('exit'), () => this.back());
  }
}