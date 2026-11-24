import { saveMatch, state, type PlanetPreset } from '../config/matchConfig';
import { t } from '../i18n';
import { TerrainBitmap } from '../terrain/TerrainBitmap';
import { MenuScene } from './menu';
import { presets } from '../terrain/presets';
import { getSpeciesDef, SPECIES_IDS } from '../game/species';

function next<T>(value: T, values: readonly T[]): T { return values[(values.indexOf(value) + 1) % values.length]; }
export class MatchSetup extends MenuScene {
  private preview: { seed: number; preset: PlanetPreset; terrain: TerrainBitmap } | null = null;
  constructor() { super('MatchSetup'); }
  protected back(): void { saveMatch(); this.scene.start('MainMenu'); }
  protected initialSelection(): number { return 17; }
  protected render(): void {
    this.background(); this.text(960, 100, t('setup'), 64, '#72e0cb');
    this.panel(530, 445, 720, 570); this.panel(1390, 445, 840, 570); this.panel(960, 830, 1580, 150);
    this.text(530, 210, t('planet'), 40); this.text(1390, 210, t('teams'), 40);
    if (!this.preview || !this.preview.terrain.image.active || this.preview.seed !== state.match.planetSeed || this.preview.preset !== state.match.planetPreset) {
      this.preview?.terrain.image.destroy();
      this.preview = {
        seed: state.match.planetSeed, preset: state.match.planetPreset,
        terrain: new TerrainBitmap(this, { x: 530, y: 375 }, state.match.planetSeed, state.match.planetPreset, 0.3, 0.25),
      };
    }
    this.layer.add(this.preview.terrain.image);
    this.text(530, 530, `${t('seed')}: ${state.match.planetSeed}`, 23);
    this.button(390, 610, 230, 65, t('random'), () => { state.match.planetSeed = Math.floor(Math.random() * 1000000); this.changed(); });
    this.button(670, 610, 280, 65, presets[state.match.planetPreset].name, () => { state.match.planetPreset = next<PlanetPreset>(state.match.planetPreset, ['small', 'medium', 'large']); this.changed(); });
    this.text(530, 685, `g: ${presets[state.match.planetPreset].gravityStrength}`, 22);
    state.match.teams.forEach((team, i) => {
      const y = 350 + i * 210; this.text(1320, y - 75, `${t('team')} ${i + 1}`, 27);
      const swatch = this.add.graphics(); swatch.fillStyle(team.color).fillCircle(1100, y, 22); this.layer.add(swatch);
      this.button(1320, y, 320, 70, team.name, () => {
        const names = ['Luna', 'Sol', 'Nova', 'Cometa'].filter((name) => name !== state.match.teams[1 - i].name);
        team.name = next(team.name, names); this.changed();
      });
      this.text(1260, y + 85, t('insects'), 25);
      this.button(1405, y + 85, 65, 60, '−', () => { team.insects = Math.max(1, team.insects - 1); this.changed(); });
      this.text(1475, y + 85, String(team.insects), 28);
      this.button(1545, y + 85, 65, 60, '+', () => { team.insects = Math.min(4, team.insects + 1); this.changed(); });
      const def = getSpeciesDef(team.species);
      const select = (offset: number): void => { team.species = SPECIES_IDS[(SPECIES_IDS.indexOf(def.id) + offset + SPECIES_IDS.length) % SPECIES_IDS.length]; this.changed(); };
      this.button(1555, y, 70, 70, '◀', () => select(-1));
      const border = this.add.graphics().lineStyle(3, team.color).strokeRoundedRect(1605, y - 72, 150, 144, 12); this.layer.add(border);
      this.image(def.portraitKey, 1680, y, 140, 134);
      this.button(1805, y, 70, 70, '▶', () => select(1));
      this.text(1680, y + 88, t(def.nameKey), 22);
    });
    this.button(390, 830, 260, 75, `${t('hp')}: ${state.match.hp}`, () => { state.match.hp = next(state.match.hp, [50, 100, 150]); this.changed(); });
    this.button(740, 830, 300, 75, `${t('time')}: ${state.match.turnTimeSec}s`, () => { state.match.turnTimeSec = next(state.match.turnTimeSec, [30, 45, 60]); this.changed(); });
    this.button(1090, 830, 300, 75, `${t('wins')}: ${state.match.winsRequired}`, () => { state.match.winsRequired = next(state.match.winsRequired, [1, 2, 3]); this.changed(); });
    this.button(1450, 830, 350, 75, `${t('matchTime')}: ${state.match.matchTimeSec || t('off')}`, () => { state.match.matchTimeSec = next(state.match.matchTimeSec, [90, 150, 0]); this.changed(); });
    this.button(300, 1000, 260, 75, t('back'), () => this.back());
    this.button(1570, 1000, 400, 90, t('start'), () => { saveMatch(); this.scene.start('Game', { match: structuredClone(state.match) }); });
  }
  private changed(): void { this.preview?.terrain.image.removeFromDisplayList(); saveMatch(); this.refresh(); }
}