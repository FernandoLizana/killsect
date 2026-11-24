import { saveMatch, state, type PlanetPreset } from '../config/matchConfig';
import { t } from '../i18n';
import { TerrainBitmap } from '../terrain/TerrainBitmap';
import { MenuScene } from './menu';
import { presets } from '../terrain/presets';
import { getSpeciesDef, SPECIES_IDS } from '../game/species';
import { profileState, saveProfile, trimHex } from '../profile/playerProfile';
import { profileEditorHtml, randomizeProfileTeam, updateProfileField } from '../profile/profileEditor';

function next<T>(value: T, values: readonly T[]): T { return values[(values.indexOf(value) + 1) % values.length]; }
export class MatchSetup extends MenuScene {
  private preview: { seed: number; preset: PlanetPreset; terrain: TerrainBitmap } | null = null;
  private showingProfile = false;
  constructor() { super('MatchSetup'); }
  create(): void { this.syncProfileToMatch(); super.create(); }
  protected back(): void {
    if (this.showingProfile) { this.showingProfile = false; this.refresh(); return; }
    saveProfile(); saveMatch(); this.scene.start('MainMenu');
  }
  protected initialSelection(): number { return 17; }
  protected render(): void {
    this.background(); this.text(960, 100, t('setup'), 64, '#72e0cb');
    if (this.showingProfile) { this.renderProfileEditor(); return; }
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
        team.name = next(team.name, names); profileState.teams[i].name = team.name; saveProfile(); this.changed();
      });
      this.text(1260, y + 85, t('insects'), 25);
      this.button(1405, y + 85, 65, 60, '−', () => { team.insects = Math.max(1, team.insects - 1); this.changed(); });
      this.text(1475, y + 85, String(team.insects), 28);
      this.button(1545, y + 85, 65, 60, '+', () => { team.insects = Math.min(4, team.insects + 1); this.changed(); });
      const def = getSpeciesDef(team.species);
      const select = (offset: number): void => { team.species = SPECIES_IDS[(SPECIES_IDS.indexOf(def.id) + offset + SPECIES_IDS.length) % SPECIES_IDS.length]; profileState.teams[i].species = team.species; saveProfile(); this.changed(); };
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
    this.button(930, 1000, 360, 75, t('profile'), () => { this.showingProfile = true; this.refresh(); });
    this.button(1570, 1000, 400, 90, t('start'), () => { saveMatch(); this.scene.start('Game', { match: structuredClone(state.match) }); });
  }
  private renderProfileEditor(): void {
    this.panel(960, 555, 1660, 950);
    const dom = this.add.dom(960, 540).createFromHTML(`<style>
      .profile-modal{box-sizing:border-box;width:1560px;height:870px;overflow:auto;background:#111c2c;color:#e5eaf2;font:24px sans-serif;padding:28px;border:2px solid #52667c;border-radius:20px}
      .profile-modal h2{text-align:center;color:#72e0cb;margin:0 0 16px}.profile-editor>label,.profile-team label{display:flex;flex-direction:column;gap:6px;font-size:19px;text-align:left}
      .profile-editor input,.profile-editor select{box-sizing:border-box;width:100%;height:54px;border:2px solid #52667c;border-radius:9px;background:#080f1c;color:white;font-size:21px;padding:8px 12px}
      .profile-teams{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:18px}.profile-team{display:grid;grid-template-columns:1fr 1fr;gap:12px;border:1px solid #52667c;border-radius:14px;padding:16px}.profile-team legend{font-size:23px;color:#72e0cb}
      .profile-insects{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:9px}.profile-insects strong{grid-column:1/-1}.profile-insects button,.profile-close{min-height:56px;border:2px solid #52667c;border-radius:12px;background:#20354b;color:white;font-size:21px}
      .profile-close{display:block;width:220px;margin:18px auto 0;background:#263e50;border-color:#72e0cb}
    </style><main class="profile-modal"><h2>${t('profile')}</h2>${profileEditorHtml(profileState)}<button class="profile-close" type="button" data-profile-close>${t('profileDone')}</button></main>`).setOrigin(0.5);
    this.layer.add(dom);
    const root = dom.node as HTMLElement;
    const edit = (event: Event): void => {
      const input = event.target as HTMLInputElement | HTMLSelectElement;
      if (!input.name?.startsWith('profile.')) return;
      updateProfileField(profileState, input.name, input.value); this.syncProfileToMatch(); saveProfile(); saveMatch();
    };
    root.addEventListener('input', edit); root.addEventListener('change', edit);
    root.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      const randomButton = target.closest<HTMLButtonElement>('[data-profile-random]');
      if (randomButton) {
        const index = Number(randomButton.dataset.profileRandom);
        randomizeProfileTeam(profileState, index, state.settings.language); saveProfile();
        profileState.teams[index]?.insectNames.forEach((name, slot) => {
          const input = root.querySelector<HTMLInputElement>(`[name="profile.team.${index}.insect.${slot}"]`);
          if (input) input.value = name;
        });
      } else if (target.closest('[data-profile-close]')) {
        this.showingProfile = false; this.syncProfileToMatch(); saveProfile(); saveMatch(); this.refresh();
      }
    });
  }
  private syncProfileToMatch(): void {
    state.match.teams.forEach((team, index) => {
      const profile = profileState.teams[index];
      if (!profile) return;
      team.name = profile.name; team.species = profile.species; team.color = trimHex(profile.color);
    });
  }
  private changed(): void { this.preview?.terrain.image.removeFromDisplayList(); saveMatch(); this.refresh(); }
}