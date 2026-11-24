import { t } from '../i18n';
import type { MatchConfig } from '../config/matchConfig';
import { sfx } from '../audio/Sfx';
import { MenuScene } from './menu';

export class Score extends MenuScene {
  private match!: MatchConfig;
  private scores!: number[];
  private winner!: number;
  constructor() { super('Score'); }
  init(data: { match: MatchConfig; scores: number[]; winner: number }): void { this.match = data.match; this.scores = data.scores; this.winner = data.winner; }
  protected back(): void { this.scene.start('MainMenu'); }
  protected render(): void {
    this.background('bg-victory', 0);
    const team = this.match.teams[this.winner];
    if (team) sfx.playVoice(team.species, 'victory');
    this.text(960, 310, team ? `${t('winner')}: ${team.name}` : t('draw'), 64, team ? `#${team.color.toString(16).padStart(6, '0')}` : '#ffffff');
    this.text(960, 440, this.match.teams.map((item, i) => `${item.name}: ${this.scores[i]}`).join('   ·   '), 38);
    this.button(960, 610, 400, 80, t('rematch'), () => this.scene.start('Game', { match: structuredClone(this.match) }));
    this.button(960, 730, 400, 80, t('menu'), () => this.back());
  }
}