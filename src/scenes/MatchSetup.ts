import { saveMatch, state, type PlanetPreset } from '../config/matchConfig';
import { t } from '../i18n';
import { TerrainBitmap } from '../terrain/TerrainBitmap';
import { MenuScene } from './menu';

function next<T>(value: T, values: readonly T[]): T { return values[(values.indexOf(value) + 1) % values.length]; }
export class MatchSetup extends MenuScene {
  constructor() { super('MatchSetup'); }
  protected back(): void { saveMatch(); this.scene.start('MainMenu'); }
  protected render(): void {
    this.background(); this.text(960, 100, t('setup'), 64, '#72e0cb');
    this.panel(530, 445, 720, 570); this.panel(1390, 445, 720, 570); this.panel(960, 830, 1580, 150);
    this.text(530, 210, t('planet'), 40); this.text(1390, 210, t('teams'), 40);
    const planet = new TerrainBitmap(this, { x: 530, y: 375 }, state.match.planetSeed, state.match.planetPreset, 0.3); this.layer.add(planet.image);
    this.text(530, 530, `${t('seed')}: ${state.match.planetSeed}`, 23);
    this.button(390, 610, 230, 65, t('random'), () => { state.match.planetSeed = Math.floor(Math.random() * 1000000); this.changed(); });
    this.button(670, 610, 250, 65, t(state.match.planetPreset), () => { state.match.planetPreset = next<PlanetPreset>(state.match.planetPreset, ['small', 'medium', 'large']); this.changed(); });
    state.match.teams.forEach((team, i) => {
      const y = 350 + i * 210; this.text(1130, y - 75, `${t('team')} ${i + 1}`, 27);
      const swatch = this.add.graphics(); swatch.fillStyle(team.color).fillCircle(1140, y, 22); this.layer.add(swatch);
      this.button(1370, y, 340, 70, team.name, () => { team.name = next(team.name, ['Luna', 'Sol', 'Nova', 'Cometa']); this.changed(); });
      this.text(1260, y + 85, t('insects'), 25);
      this.button(1405, y + 85, 65, 60, '−', () => { team.insects = Math.max(1, team.insects - 1); this.changed(); });
      this.text(1475, y + 85, String(team.insects), 28);
      this.button(1545, y + 85, 65, 60, '+', () => { team.insects = Math.min(4, team.insects + 1); this.changed(); });
    });
    this.text(325, 830, t('quick'), 27);
    this.button(650, 830, 300, 75, `${t('hp')}: ${state.match.hp}`, () => { state.match.hp = next(state.match.hp, [50, 100, 150]); this.changed(); });
    this.button(1000, 830, 340, 75, `${t('time')}: ${state.match.turnTimeSec}s`, () => { state.match.turnTimeSec = next(state.match.turnTimeSec, [30, 45, 60]); this.changed(); });
    this.button(1375, 830, 320, 75, `${t('wins')}: ${state.match.winsRequired}`, () => { state.match.winsRequired = next(state.match.winsRequired, [1, 2, 3]); this.changed(); });
    const icons = this.add.graphics().lineStyle(3, 0x72e0cb);
    icons.lineBetween(520, 830, 540, 830).lineBetween(530, 820, 530, 840);
    icons.strokeCircle(855, 830, 12).lineBetween(855, 830, 855, 822).lineBetween(855, 830, 862, 834);
    icons.strokeCircle(1240, 830, 10).lineBetween(1235, 842, 1245, 842);
    this.layer.add(icons);
    this.button(300, 1000, 260, 75, t('back'), () => this.back());
    this.button(1570, 1000, 400, 90, t('start'), () => { saveMatch(); this.scene.start('Game', { match: structuredClone(state.match) }); });
  }
  private changed(): void { saveMatch(); this.refresh(); }
}