import type { MatchConfig } from '../config/matchConfig';
import { loadNemesisMemory, nemesisDefinitions } from './nemesis';
import { selectNemesisTaunt } from './taunts';
import { t } from '../i18n';
import { MenuScene } from '../scenes/menu';

interface NemesisIntroData { match: MatchConfig; scheme: MatchConfig['scheme'] }

export class NemesisIntro extends MenuScene {
  private match!: MatchConfig;
  private scheme!: MatchConfig['scheme'];

  constructor() { super('NemesisIntro'); }

  init(data: NemesisIntroData): void {
    this.match = data.match;
    this.scheme = data.scheme;
  }

  create(): void {
    super.create();
    const continueOnKey = (event: KeyboardEvent): void => {
      if (event.repeat) return;
      event.preventDefault();
      this.continueToMatch();
    };
    this.input.keyboard?.on('keydown', continueOnKey);
    this.input.once('pointerdown', this.continueToMatch, this);
    this.events.once('shutdown', () => {
      this.input.keyboard?.off('keydown', continueOnKey);
      this.input.off('pointerdown', this.continueToMatch, this);
    });
  }

  protected back(): void { this.continueToMatch(); }

  protected render(): void {
    const id = this.match.nemesis?.id ?? 'carnicero';
    const definition = nemesisDefinitions[id];
    const memory = loadNemesisMemory().rivals[id];
    const revenge = memory.lastOutcome === 'playerWon';
    const adaptation = this.match.nemesis?.adaptation;
    const adaptationKey = adaptation === 'grenades' ? 'nemesisAdaptGrenades'
      : adaptation === 'launchers' ? 'nemesisAdaptLaunchers'
        : adaptation === 'melee' ? 'nemesisAdaptMelee' : 'nemesisAdaptNone';

    this.background('bg-title', 0.62);
    this.panel(960, 545, 1100, 680);
    this.text(960, 265, t('nemesisDetected'), 58, '#ffcf6b');
    this.drawPortrait(definition.color);
    this.text(960, 370, t(definition.nameKey), 48, '#e5eaf2');
    this.text(960, 430, `${t('nemesisEncounters')}: ${memory.encounters}`, 27, '#b8c5ce');
    this.text(960, 475, t(revenge ? 'nemesisRevenge' : 'nemesisJeers'), 31, revenge ? '#ffcf6b' : '#9ce17b');

    const bubble = this.add.graphics().fillStyle(0x101a24, 0.96).lineStyle(2, 0x9cae8c, 0.85)
      .fillRoundedRect(840, 515, 660, 100, 14).strokeRoundedRect(840, 515, 660, 100, 14)
      .fillTriangle(990, 615, 1018, 615, 1004, 633);
    this.layer.add(bubble);
    this.text(1170, 565, selectNemesisTaunt('start'), 28).setWordWrapWidth(590);
    this.text(960, 700, t(adaptationKey), 27, '#d8e6cc').setWordWrapWidth(920);
    this.button(960, 890, 360, 82, t('nemesisContinue'), () => this.continueToMatch(), undefined, true);
    this.text(960, 970, t('press'), 21, '#aab7bf');
  }

  private drawPortrait(color: number): void {
    const portrait = this.add.graphics();
    portrait.fillStyle(0x132319, 0.95).fillCircle(570, 565, 124);
    portrait.lineStyle(5, 0x8caa71, 0.9).strokeCircle(570, 565, 124);
    portrait.lineStyle(9, color, 1).lineBetween(535, 505, 504, 454).lineBetween(605, 505, 636, 454);
    portrait.fillStyle(color, 1).fillEllipse(570, 575, 78, 105).fillEllipse(570, 516, 92, 63);
    portrait.fillTriangle(534, 544, 475, 500, 530, 570).fillTriangle(606, 544, 665, 500, 610, 570);
    portrait.fillStyle(0xf4f0d7, 1).fillCircle(549, 514, 8).fillCircle(591, 514, 8);
    portrait.fillStyle(0x132319, 1).fillCircle(551, 515, 3).fillCircle(593, 515, 3);
    portrait.lineStyle(6, 0x132319, 0.95).lineBetween(549, 601, 591, 601);
    this.layer.add(portrait);
  }

  private continueToMatch(): void {
    this.startScene('Game', { match: this.match, scheme: this.scheme });
  }
}