import { saveMatch, state } from '../config/matchConfig';
import { applySchemeToMatch, saveScheme } from '../config/scheme';
import { cycleSchemeField, schemeEditorHtml, selectSchemePreset } from '../config/schemeEditor';
import { t, type TextKey } from '../i18n';
import { TerrainBitmap } from '../terrain/TerrainBitmap';
import { MenuScene } from './menu';
import { presets } from '../terrain/presets';
import { baseRadius } from '../planet';
import { boundsForShape } from '../terrain/shapes';
import { FEATURED_LEVEL_IDS, getLevelDef, levelDefs } from '../levels/registry';
import type { LevelDef } from '../levels/LevelDef';
import { matchRandom } from '../game/Random';
import { getSpeciesDef, SPECIES_IDS } from '../game/species';
import { profileState, saveProfile, trimHex } from '../profile/playerProfile';
import { profileEditorHtml, randomizeProfileTeam, updateProfileField } from '../profile/profileEditor';
import { FONT_TITLE, FONT_UI } from '../ui/theme';

function next<T>(value: T, values: readonly T[]): T { return values[(values.indexOf(value) + 1) % values.length]; }

export class MatchSetup extends MenuScene {
  private preview: { seed: number; levelId: string; terrain: TerrainBitmap[] } | null = null;
  private showingProfile = false;
  private showingOptions = false;
  private carouselDragX: number | null = null;
  constructor() { super('MatchSetup'); }
  create(): void {
    this.syncProfileToMatch();
    const pointerDown = (pointer: Phaser.Input.Pointer): void => {
      if (pointer.x >= 250 && pointer.x <= 810 && pointer.y >= 260 && pointer.y <= 475) this.carouselDragX = pointer.x;
    };
    const pointerUp = (pointer: Phaser.Input.Pointer): void => {
      if (this.carouselDragX === null) return;
      const delta = pointer.x - this.carouselDragX; this.carouselDragX = null;
      if (Math.abs(delta) > 40) this.changeLevel(delta < 0 ? 1 : -1);
    };
    this.input.on('pointerdown', pointerDown); this.input.on('pointerup', pointerUp);
    this.events.once('shutdown', () => { this.input.off('pointerdown', pointerDown); this.input.off('pointerup', pointerUp); });
    super.create();
  }
  protected back(): void {
    if (this.showingProfile) { this.showingProfile = false; this.refresh(); return; }
    if (this.showingOptions) { this.showingOptions = false; this.refresh(); return; }
    this.fadeOut(() => { saveProfile(); saveMatch(); this.scene.start('MainMenu'); });
  }
  protected initialSelection(): number { return 18; }
  protected render(): void {
    this.background(); this.text(960, 100, t('setup'), 64, '#72e0cb', FONT_TITLE);
    if (this.showingProfile) { this.renderProfileEditor(); return; }
    if (this.showingOptions) { this.renderSchemeEditor(); return; }
    this.panel(530, 445, 720, 570); this.panel(1390, 445, 840, 570); this.panel(960, 830, 1580, 150);
    this.text(530, 210, t('level'), 40); this.text(1390, 210, t('teams'), 40);
    const level = getLevelDef(state.match.levelId);
    if (!this.preview || !this.preview.terrain.every((terrain) => terrain.image.active) || this.preview.seed !== state.match.planetSeed || this.preview.levelId !== level.id) {
      this.preview?.terrain.forEach((terrain) => { if (terrain.image.active) terrain.image.destroy(); });
      this.preview = { seed: state.match.planetSeed, levelId: level.id, terrain: this.createPreview(level) };
    }
    const previewBackdrop = this.add.graphics();
    previewBackdrop.fillStyle(0x080f1c).fillRoundedRect(280, 270, 500, 205, 14);
    previewBackdrop.lineStyle(2, 0x34485c).strokeRoundedRect(280, 270, 500, 205, 14);
    this.layer.add(previewBackdrop);
    this.preview.terrain.forEach((terrain) => this.layer.add(terrain.image));
    this.button(200, 372, 78, 76, '◀', () => this.changeLevel(-1));
    this.button(860, 372, 78, 76, '▶', () => this.changeLevel(1));
    this.text(530, 250, t(level.nameKey as TextKey), 36, '#72e0cb');
    this.text(530, 512, t(level.descriptionKey as TextKey), 20);
    const gravity = Math.round(level.planets.reduce((sum, planet) => sum + (planet.gravityStrength ?? presets[planet.preset].gravityStrength), 0) / level.planets.length);
    this.text(530, 550, `${t('levelPlanetCount')}: ${level.planets.length}  ·  ${t('gravityHint')}: ${gravity}`, 21);
    this.text(530, 585, `${t('seed')}: ${state.match.planetSeed}  ·  ${levelDefs.findIndex((entry) => entry.id === level.id) + 1}/${levelDefs.length}`, 20);
    this.button(390, 655, 230, 65, t('random'), () => this.randomLevel());
    this.button(670, 655, 280, 65, `${t('playlist')}: ${t(state.match.playlist ? 'on' : 'off')}`, () => { state.match.playlist = !state.match.playlist; this.changed(); });
    state.match.teams.forEach((team, i) => {
      const y = 350 + i * 210; this.text(1320, y - 75, `${t('team')} ${i + 1}`, 27);
      const swatch = this.add.graphics(); swatch.fillStyle(team.color).fillCircle(1100, y, 22); this.layer.add(swatch);
      this.button(1320, y, 320, 70, team.name, () => {
        const names = ['Luna', 'Sol', 'Nova', 'Cometa'].filter((name) => name !== state.match.teams[1 - i].name);
        team.name = next(team.name, names); profileState.teams[i].name = team.name; saveProfile(); this.changed();
      });
      this.text(1260, y + 85, t('insects'), 25);
      this.button(1405, y + 85, 65, 60, '−', () => { state.scheme.insectsPerTeam = Math.max(1, state.scheme.insectsPerTeam - 1) as 1 | 2 | 3 | 4; this.changed(); });
      this.text(1475, y + 85, String(state.scheme.insectsPerTeam), 28);
      this.button(1545, y + 85, 65, 60, '+', () => { state.scheme.insectsPerTeam = Math.min(4, state.scheme.insectsPerTeam + 1) as 1 | 2 | 3 | 4; this.changed(); });
      const def = getSpeciesDef(team.species);
      const select = (offset: number): void => { team.species = SPECIES_IDS[(SPECIES_IDS.indexOf(def.id) + offset + SPECIES_IDS.length) % SPECIES_IDS.length]; profileState.teams[i].species = team.species; saveProfile(); this.changed(); };
      this.button(1555, y, 70, 70, '◀', () => select(-1));
      const border = this.add.graphics().lineStyle(3, team.color).strokeRoundedRect(1605, y - 72, 150, 144, 12); this.layer.add(border);
      this.image(def.portraitKey, 1680, y, 140, 134);
      this.button(1805, y, 70, 70, '▶', () => select(1));
      this.text(1680, y + 88, t(def.nameKey), 22);
    });
    this.text(960, 830, `${t('schemeHp')}: ${state.scheme.startingHp}  ·  ${t('schemeTurnTime')}: ${state.scheme.turnTimeSec}s  ·  ${t('schemeWins')}: ${state.scheme.winsRequired}  ·  ${t('schemeRoundTime')}: ${state.scheme.roundTimeSec || t('off')}`, 26);
    this.button(230, 1000, 220, 75, t('back'), () => this.back());
    this.button(650, 1000, 320, 75, t('profile'), () => { this.showingProfile = true; this.refresh(); });
    this.button(1130, 1000, 370, 75, t('schemeEditor'), () => { this.showingOptions = true; this.refresh(); });
    this.button(1660, 1000, 350, 90, t('start'), () => this.fadeOut(() => {
      saveScheme(state.scheme); saveMatch(); this.scene.start('Game', { match: structuredClone(state.match), scheme: structuredClone(state.scheme) });
    }));
  }
  private createPreview(level: LevelDef): TerrainBitmap[] {
    const extents = level.planets.map((planet) => {
      const shape = planet.shape ?? { kind: 'round' as const };
      const bounds = shape.kind === 'round' && level.worldHalf === undefined
        ? { halfWidth: baseRadius[planet.preset] * (planet.radiusScale ?? 1) + 35, halfHeight: baseRadius[planet.preset] * (planet.radiusScale ?? 1) + 35 }
        : boundsForShape(shape, baseRadius[planet.preset], planet.radiusScale ?? 1);
      return { left: planet.offset.x - bounds.halfWidth, right: planet.offset.x + bounds.halfWidth, top: planet.offset.y - bounds.halfHeight, bottom: planet.offset.y + bounds.halfHeight };
    });
    const left = Math.min(...extents.map((extent) => extent.left)); const right = Math.max(...extents.map((extent) => extent.right));
    const top = Math.min(...extents.map((extent) => extent.top)); const bottom = Math.max(...extents.map((extent) => extent.bottom));
    const scale = Math.min(0.3, 440 / (right - left), 175 / (bottom - top));
    const centerX = (left + right) / 2; const centerY = (top + bottom) / 2;
    return level.planets.map((planet) => new TerrainBitmap(this,
      { x: 530 + (planet.offset.x - centerX) * scale, y: 372 + (planet.offset.y - centerY) * scale },
      state.match.planetSeed + planet.seedOffset, planet.preset, scale, 0.3,
      { gravityStrength: planet.gravityStrength, caveDensity: planet.caveDensity, cavePocket: planet.cavePocket, radiusScale: planet.radiusScale, shape: planet.shape }));
  }
  private changeLevel(direction: number): void {
    const index = levelDefs.findIndex((level) => level.id === state.match.levelId);
    const nextIndex = (index + direction + levelDefs.length) % levelDefs.length;
    const level = levelDefs[nextIndex]!;
    state.match.levelId = level.id; state.match.planetPreset = level.planets[0]?.preset ?? 'medium';
    this.changed();
  }
  private randomLevel(): void {
    const seed = Math.floor(Math.random() * 0x7fffffff);
    const selected = FEATURED_LEVEL_IDS[Math.floor(matchRandom(seed, 0, 31)() * FEATURED_LEVEL_IDS.length)] ?? FEATURED_LEVEL_IDS[0];
    const level = getLevelDef(selected);
    state.match.planetSeed = seed; state.match.levelId = level.id; state.match.planetPreset = level.planets[0]?.preset ?? 'medium';
    this.changed();
  }
  private renderProfileEditor(): void {
    this.panel(960, 555, 1660, 950);
    const dom = this.add.dom(960, 540).createFromHTML(`<style>
      .profile-modal{box-sizing:border-box;width:1560px;height:870px;overflow:auto;background:#0b1220;color:#eef3e6;font:24px ${FONT_UI};padding:28px;border:3px solid #5a3d2b;border-radius:6px}
      .profile-modal h2{text-align:center;color:#72e0cb;font-family:${FONT_TITLE};margin:0 0 16px}.profile-editor>label,.profile-team label{display:flex;flex-direction:column;gap:6px;font-size:19px;text-align:left}
      .profile-editor input,.profile-editor select{box-sizing:border-box;width:100%;height:54px;border:2px solid #5a3d2b;border-radius:4px;background:#0b1220;color:#eef3e6;font-size:21px;padding:8px 12px}
      .profile-teams{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:18px}.profile-team{display:grid;grid-template-columns:1fr 1fr;gap:12px;border:2px solid #5a3d2b;border-radius:4px;padding:16px}.profile-team legend{font-size:23px;color:#72e0cb}
      .profile-insects{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:9px}.profile-insects strong{grid-column:1/-1}.profile-insects button,.profile-close{min-height:56px;border:2px solid #5a3d2b;border-radius:4px;background:#3f6b3a;color:#eef3e6;font-size:21px;cursor:pointer}
      .profile-insects button:hover,.profile-close:hover{border-color:#8fd16a}.profile-modal button:focus-visible,.profile-modal input:focus-visible,.profile-modal select:focus-visible{outline:3px solid #ffcf6b;outline-offset:2px}
      .profile-close{display:block;width:220px;margin:18px auto 0}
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
  private renderSchemeEditor(): void {
    this.panel(960, 555, 1660, 950);
    const dom = this.add.dom(960, 540).createFromHTML(`<style>
      .scheme-modal{box-sizing:border-box;width:1560px;height:870px;overflow:auto;background:#0b1220;color:#eef3e6;font:22px ${FONT_UI};padding:24px;border:3px solid #5a3d2b;border-radius:6px}
      .scheme-modal h2,.scheme-modal h3{text-align:center;color:#72e0cb;font-family:${FONT_TITLE};margin:0 0 16px}.scheme-modal h3{margin:20px 0 8px}
      .scheme-presets{display:flex;gap:12px;position:sticky;top:0;background:#0b1220;padding:8px;z-index:2}.scheme-presets button,.scheme-row button{min-height:54px;border:2px solid #5a3d2b;border-radius:4px;background:#3f6b3a;color:#eef3e6;font-size:19px;padding:8px 14px;cursor:pointer}
      .scheme-presets button{flex:1;min-height:62px;font-size:22px}.scheme-row{display:flex;align-items:center;justify-content:space-between;gap:18px;border-bottom:1px solid #34485c;padding:7px 4px}.scheme-row span{font-size:18px}.scheme-row button{min-width:220px}.scheme-weapon{border:1px solid #34485c;border-radius:4px;padding:8px 14px;margin:8px 0}.scheme-weapon strong{color:#ffcf6b}
      .scheme-modal button:hover{border-color:#8fd16a}.scheme-modal button:focus-visible{outline:3px solid #ffcf6b;outline-offset:2px}
      .scheme-close{display:block;margin:20px auto 0;min-width:230px;min-height:60px;border:2px solid #5a3d2b;border-radius:4px;background:#3f6b3a;color:#eef3e6;font-size:22px}
    </style><main class="scheme-modal"><h2>${t('schemeEditor')}</h2>${schemeEditorHtml(state.scheme)}<button class="scheme-close" type="button" data-scheme-close>${t('profileDone')}</button></main>`).setOrigin(0.5);
    this.layer.add(dom);
    const root = dom.node as HTMLElement;
    root.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      const preset = target.closest<HTMLButtonElement>('[data-scheme-preset]');
      if (preset) {
        const selected = selectSchemePreset(preset.dataset.schemePreset ?? '');
        if (selected) Object.assign(state.scheme, selected);
      } else {
        const field = target.closest<HTMLButtonElement>('[data-scheme-field]')?.dataset.schemeField;
        if (field) cycleSchemeField(state.scheme, field);
        else if (target.closest('[data-scheme-close]')) { this.showingOptions = false; this.changed(); return; }
        else return;
      }
      applySchemeToMatch(state.match, state.scheme); saveScheme(state.scheme); saveMatch();
      const modal = root.querySelector<HTMLElement>('.scheme-modal');
      const scrollTop = modal?.scrollTop ?? 0;
      const editor = root.querySelector<HTMLElement>('.scheme-editor');
      if (editor) editor.outerHTML = schemeEditorHtml(state.scheme);
      if (modal) modal.scrollTop = scrollTop;
    });
  }
  private syncProfileToMatch(): void {
    state.match.teams.forEach((team, index) => {
      const profile = profileState.teams[index];
      if (!profile) return;
      team.name = profile.name; team.species = profile.species; team.color = trimHex(profile.color);
    });
  }
  private changed(): void { this.preview = null; applySchemeToMatch(state.match, state.scheme); saveScheme(state.scheme); saveMatch(); this.refresh(); }
}