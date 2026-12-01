import { saveMatch, state, teamDefaults, type CpuLevel, type MatchMode } from '../config/matchConfig';
import { applySchemeToMatch, saveScheme } from '../config/scheme';
import { cycleSchemeField, schemeEditorHtml, schemePresetCardsHtml, schemePresetName, schemeSummaryHtml, selectSchemePreset } from '../config/schemeEditor';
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
import { insectPreviewTexture } from '../game/Insect';
import { profileState, saveProfile, TEAM_TRIMS, trimHex } from '../profile/playerProfile';
import { FACTION_IDS, factionName } from '../profile/factions';
import { profileEditorHtml, randomizeProfileTeam, refreshProfilePreview, updateProfileField } from '../profile/profileEditor';
import { FONT_TITLE, FONT_UI } from '../ui/theme';
import { schemeIconSources } from '../ui/schemeIcons';
import { biomeForLevel, biomes } from '../fx/biomes';
import { BIOME_IDS, type BiomeChoice, type BiomeId } from '../fx/biomeIds';
import { accessibleTextSize, teamDisplayColor, teamPatternMark } from '../ui/accessibility';

function next<T>(value: T, values: readonly T[]): T { return values[(values.indexOf(value) + 1) % values.length]; }
const setupModes: MatchMode[] = ['classic', 'deathmatch', 'ffa'];
const featuredLevelOrder = new Map<string, number>(FEATURED_LEVEL_IDS.map((id, index) => [id, index]));
const modeText: Record<MatchMode, { name: TextKey; description: TextKey }> = {
  classic: { name: 'modeClassic', description: 'modeClassicDesc' },
  deathmatch: { name: 'modeDeathmatch', description: 'modeDeathmatchDesc' },
  ffa: { name: 'modeFfa', description: 'modeFfaDesc' },
};
const modeIconPixels: Record<MatchMode, [number, number, number, number, number][]> = {
  classic: [[4, 8, 8, 12, 0x8fd16a], [20, 8, 8, 12, 0xffcf6b], [7, 5, 5, 4, 0x72e0cb], [20, 5, 5, 4, 0xffa45b], [13, 12, 6, 3, 0xe7dcb6]],
  deathmatch: [[13, 3, 8, 5, 0xe7dcb6], [8, 8, 18, 12, 0xe7dcb6], [5, 13, 3, 7, 0xe7dcb6], [26, 13, 3, 7, 0xe7dcb6], [12, 12, 3, 4, 0x18251e], [20, 12, 3, 4, 0x18251e], [15, 18, 5, 2, 0x18251e], [15, 23, 4, 6, 0xe4514b]],
  ffa: [[14, 2, 6, 8, 0xffcf6b], [4, 13, 6, 8, 0x8fd16a], [24, 13, 6, 8, 0x72e0cb], [14, 23, 6, 8, 0xd98cff], [14, 12, 6, 6, 0xe7dcb6]],
};

export class MatchSetup extends MenuScene {
  private preview: { seed: number; levelId: string; terrain: TerrainBitmap[] } | null = null;
  private showingProfile = false;
  private showingOptions = false;
  private levelFilter: 'planets' | 'flat' = 'planets';
  private biomeFilter: BiomeId | 'all' = 'all';
  private livingOnly = false;
  private carouselDragX: number | null = null;
  constructor() { super('MatchSetup'); }
  create(): void {
    this.levelFilter = getLevelDef(state.match.levelId).gravity?.kind === 'flat' ? 'flat' : 'planets';
    this.createModeIcons();
    this.syncProfileToMatch();
    const pointerDown = (pointer: Phaser.Input.Pointer): void => {
      if (pointer.x >= 250 && pointer.x <= 810 && pointer.y >= 405 && pointer.y <= 595) this.carouselDragX = pointer.x;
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
  protected initialSelection(): number { return 100; }
  protected render(): void {
    this.background(); this.text(960, 65, t('setup'), 52, '#72e0cb', FONT_TITLE);
    if (this.showingProfile) { this.renderProfileEditor(); return; }
    if (this.showingOptions) { this.renderSchemeEditor(); return; }
    this.renderModeSelector(); this.renderModeOptions();
    this.panel(530, 610, 720, 560); this.panel(1390, 610, 840, 560); this.panel(960, 955, 1580, 150);
    this.text(530, 344, t('level'), 18);
    const level = getLevelDef(state.match.levelId);
    if (!this.preview || !this.preview.terrain.every((terrain) => terrain.image.active) || this.preview.seed !== state.match.planetSeed || this.preview.levelId !== level.id) {
      this.preview?.terrain.forEach((terrain) => { if (terrain.image.active) terrain.image.destroy(); });
      this.preview = { seed: state.match.planetSeed, levelId: level.id, terrain: this.createPreview(level) };
    }
    const previewBackdrop = this.add.graphics();
    const biome = biomeForLevel(level);
    const sky = biome.recolor?.sky;
    previewBackdrop.fillStyle(sky?.top ?? 0x080f1c).fillRoundedRect(280, 405, 500, 190, 14);
    if (sky) previewBackdrop.fillGradientStyle(sky.top, sky.top, sky.bottom, sky.bottom).fillRect(282, 415, 496, 170);
    previewBackdrop.lineStyle(2, 0x34485c).strokeRoundedRect(280, 405, 500, 190, 14);
    this.layer.add(previewBackdrop);
    this.preview.terrain.forEach((terrain) => this.layer.add(terrain.image));
    if (level.gravity?.kind === 'flat' && level.bounds) {
      const scale = Math.min(0.3, 440 / level.bounds.width, 175 / level.bounds.height);
      const waterY = 500 - level.bounds.height * scale / 2 + (level.waterLevel ?? level.bounds.height) * scale;
      const water = this.add.graphics().fillStyle(biome.liquid?.color ?? 0x167da2, 0.6).fillRect(530 - level.bounds.width * scale / 2, waterY, level.bounds.width * scale, (level.bounds.height - (level.waterLevel ?? level.bounds.height)) * scale)
        .lineStyle(2, biome.liquid?.foam ?? 0x7cecff).lineBetween(530 - level.bounds.width * scale / 2, waterY, 530 + level.bounds.width * scale / 2, waterY);
      this.layer.add(water);
    }
    this.button(200, 500, 78, 76, '◀', () => this.changeLevel(-1));
    this.button(860, 500, 78, 76, '▶', () => this.changeLevel(1));
    const biomeLabel = this.text(530, 580, t(biome.nameKey as TextKey), 16, '#ffffff').setBackgroundColor('#182736').setPadding(8, 3, 8, 3);
    this.text(530, 382, t(level.nameKey as TextKey), 21, '#72e0cb');
    this.text(530, 615, this.pickerLevels().length ? t(level.descriptionKey as TextKey) : t('noMatchingLevels'), 13).setWordWrapWidth(680);
    const details: string[] = [];
    if (level.motion?.length) {
      const icons = [...new Set(level.motion.map((motion) => motion.kind === 'rising-liquid' ? '≈' : motion.kind === 'drift' ? '☾' : '∿'))].join(' ');
      details.push(`${icons} ${t('levelLiving')}`);
    }
    if (['grand-moss', 'long-island', 'peanut', 'clover', 'crescent', 'egg-pair', 'archipelago', 'islas-flotantes'].includes(level.id)) {
      details.push(t('largeLevelHint'));
    }
    if (details.length) this.text(530, 650, details.join(' · '), 12, details.some((detail) => detail === t('largeLevelHint')) ? '#ffcf6b' : '#72e0cb');
    const gravity = level.gravity?.kind === 'flat' ? level.gravity.strength : Math.round(level.planets.reduce((sum, planet) => sum + (planet.gravityStrength ?? presets[planet.preset].gravityStrength), 0) / level.planets.length);
    this.text(530, 690, level.gravity?.kind === 'flat' ? `${t('gravityHint')}: ${gravity}` : `${t('levelPlanetCount')}: ${level.planets.length}  ·  ${t('gravityHint')}: ${gravity}`, 12);
    this.text(530, 716, `${t('seed')}: ${state.match.planetSeed}  ·  ${levelDefs.findIndex((entry) => entry.id === level.id) + 1}/${levelDefs.length}`, 12);
    this.renderPickerFilters(biomeLabel);
    this.renderWorldPicker(level);
    this.renderTeamEditor();
    this.text(960, 907, `${t('schemeHp')}: ${state.scheme.startingHp}  ·  ${t('schemeTurnTime')}: ${state.scheme.turnTimeSec}s  ·  ${t('schemeWins')}: ${state.match.winsRequired}  ·  ${t('schemeRoundTime')}: ${state.match.matchTimeSec || t('off')}`, 16);
    this.button(230, 1010, 220, 75, t('back'), () => this.back(), undefined, true);
    this.button(650, 1010, 320, 75, t('profile'), () => { this.showingProfile = true; this.refresh(); }, undefined, true);
    this.button(1130, 1010, 370, 75, t('schemeEditor'), () => { this.showingOptions = true; this.refresh(); }, undefined, true);
    this.button(1660, 1010, 350, 90, t('start'), () => this.fadeOut(() => {
      const scheme = structuredClone(state.scheme);
      const match = structuredClone(state.match);
      delete match.nemesis;
      match.scheme = scheme;
      saveScheme(state.scheme); saveMatch(); this.scene.start('MatchLoading', { match, scheme });
    }), undefined, true);
  }
  private renderModeSelector(): void {
    setupModes.forEach((mode, index) => {
      const x = 380 + index * 580;
      const card = this.button(x, 180, 540, 124, t(modeText[mode].name), () => this.setMode(mode));
      card.add(this.add.image(-224, 0, `setup-mode-${mode}`).setDisplaySize(52, 52));
      card.add(this.add.text(0, 45, t(modeText[mode].description), { fontFamily: FONT_UI, fontSize: `${accessibleTextSize(11)}px`, color: '#e5eaf2', align: 'center', wordWrap: { width: 485 } }).setOrigin(0.5));
      const border = this.add.graphics().lineStyle(state.match.mode === mode ? 4 : 1, state.match.mode === mode ? 0xffcf6b : 0x527a48, state.match.mode === mode ? 1 : 0.8).strokeRect(-269, -61, 538, 122);
      card.add(border);
    });
  }
  private renderModeOptions(): void {
    if (state.match.mode === 'deathmatch') {
      this.text(410, 256, t('killTarget'), 15); this.text(915, 256, t('matchClock'), 15); this.text(1510, 256, t('teamCount'), 15);
      ([5, 10, 15] as const).forEach((value, index) => this.button(295 + index * 155, 296, 140, 50, String(value), () => { state.match.killTarget = value; this.changed(); }, undefined, true));
      ([150, 300] as const).forEach((value, index) => this.button(830 + index * 170, 296, 150, 50, `${value}s`, () => { state.scheme.roundTimeSec = value; this.changed(); }, undefined, true));
      [2, 3, 4].forEach((value, index) => this.button(1360 + index * 165, 296, 155, 50, `${t('teamCount')}: ${value}`, () => this.setTeamCount(value), undefined, true));
      return;
    }
    this.text(815, 256, t('rounds'), 15);
    ([1, 2, 3] as const).forEach((value, index) => this.button(685 + index * 155, 296, 140, 50, String(value), () => { state.scheme.winsRequired = value; this.changed(); }, undefined, true));
    if (state.match.mode === 'ffa') {
      this.text(1510, 256, t('teamCount'), 15);
      [3, 4].forEach((value, index) => this.button(1360 + index * 165, 296, 155, 50, `${t('teamCount')}: ${value}`, () => this.setTeamCount(value), undefined, true));
    }
  }
  private renderTeamEditor(): void {
    const compact = state.match.teams.length > 2;
    state.match.teams.forEach((team, index) => {
      const x = compact ? 1190 + index % 2 * 400 : 1390;
      const y = compact ? 450 + Math.floor(index / 2) * 275 : 443 + index * 280;
      const card = this.add.graphics().lineStyle(2, 0x34485c).strokeRoundedRect(x - (compact ? 190 : 385), y - 122, compact ? 380 : 770, 244, 10);
      this.layer.add(card);
      const profile = profileState.teams[index];
      if (profile) this.button(x, y - 102, 350, 34, `${t('team')} ${index + 1} · ${profile.faction ? factionName(profile.faction) : t('factionNone')}`, () => {
        const factions = [undefined, ...FACTION_IDS];
        profile.faction = factions[(factions.indexOf(profile.faction) + 1) % factions.length];
        saveProfile(); this.changed();
      }, undefined, true);
      else this.text(x, y - 102, `${t('team')} ${index + 1}`, 20);
      this.button(x - 155, y - 62, 48, 48, '', () => {
        const profile = profileState.teams[index];
        if (profile) { profile.color = next(profile.color, TEAM_TRIMS); team.color = trimHex(profile.color); saveProfile(); }
        else team.color = next(team.color, teamDefaults.map((item) => item.color));
        this.changed();
      }, undefined, true);
      const displayColor = teamDisplayColor(team.color, index);
      const swatch = this.add.graphics(); swatch.fillStyle(displayColor).fillCircle(x - 155, y - 62, 13); this.layer.add(swatch);
      this.button(x + 10, y - 62, 250, 50, `${teamPatternMark(index)} ${team.name}`, () => {
        const names = teamDefaults.map((entry) => entry.name).filter((name) => !state.match.teams.some((other, otherIndex) => otherIndex !== index && other.name === name));
        team.name = next(team.name, names.length ? names : teamDefaults.map((entry) => entry.name));
        const profile = profileState.teams[index]; if (profile) profile.name = team.name;
        saveProfile(); this.changed();
      }, undefined, true);
      const def = getSpeciesDef(team.species);
      const select = (offset: number): void => {
        team.species = SPECIES_IDS[(SPECIES_IDS.indexOf(def.id) + offset + SPECIES_IDS.length) % SPECIES_IDS.length]!;
        const profile = profileState.teams[index]; if (profile) profile.species = team.species;
        saveProfile(); this.changed();
      };
      this.button(x - 145, y + 8, 48, 48, '◀', () => select(-1), undefined, true);
      const border = this.add.graphics().lineStyle(2, displayColor).strokeRoundedRect(x - 48, y - 36, 96, 90, 8); this.layer.add(border);
      this.image(def.portraitKey, x, y + 8, 84, 80);
      this.button(x + 145, y + 8, 48, 48, '▶', () => select(1), undefined, true);
      this.text(x, y + 53, t(def.nameKey), 15);
      this.text(x, y + 68, t(def.passive.traitTextKey), 11, '#b9d8e5');
      this.text(x - 95, y + 96, t('insects'), 17);
      this.button(x + 12, y + 96, 48, 42, '−', () => { state.scheme.insectsPerTeam = Math.max(1, state.scheme.insectsPerTeam - 1) as 1 | 2 | 3 | 4; this.changed(); }, undefined, true);
      this.text(x + 60, y + 96, String(state.scheme.insectsPerTeam), 21);
      this.button(x + 108, y + 96, 48, 42, '+', () => { state.scheme.insectsPerTeam = Math.min(4, state.scheme.insectsPerTeam + 1) as 1 | 2 | 3 | 4; this.changed(); }, undefined, true);
      this.button(x - (compact ? 90 : 200), y + 130, 170, 38,
        `${t('team')}: ${t(team.controller === 'cpu' ? 'controllerCpu' : 'controllerHuman')}`,
        () => { team.controller = team.controller === 'cpu' ? 'human' : 'cpu'; this.changed(); }, undefined, true);
      if (team.controller === 'cpu') {
        const levels: CpuLevel[] = ['larva', 'soldado', 'reina'];
        const levelKey = team.cpuLevel === 'reina' ? 'cpuReina' : team.cpuLevel === 'larva' ? 'cpuLarva' : 'cpuSoldado';
        this.button(x + (compact ? 90 : 200), y + 130, 170, 38, t(levelKey), () => {
          team.cpuLevel = levels[(levels.indexOf(team.cpuLevel ?? 'soldado') + 1) % levels.length]; this.changed();
        }, undefined, true);
      }
    });
  }
  private createModeIcons(): void {
    for (const mode of setupModes) {
      const key = `setup-mode-${mode}`;
      if (this.textures.exists(key)) continue;
      const graphics = this.add.graphics();
      modeIconPixels[mode].forEach(([x, y, width, height, color]) => graphics.fillStyle(color).fillRect(x, y, width, height));
      graphics.generateTexture(key, 36, 36); graphics.destroy();
      this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
  }
  private setMode(mode: MatchMode): void {
    state.match.mode = mode;
    if (mode === 'classic') this.setTeamCount(2, false);
    else if (mode === 'ffa' && state.match.teams.length < 3) this.setTeamCount(3, false);
    if (mode === 'deathmatch' && state.match.matchTimeSec < 150) state.match.matchTimeSec = 150;
    this.changed();
  }
  private setTeamCount(count: number, refresh = true): void {
    if (state.match.mode === 'classic') count = 2;
    const minTeams = state.match.mode === 'ffa' ? 3 : 2;
    const teams = Array.from({ length: Math.max(minTeams, Math.min(4, count)) }, (_, index) => {
      const existing = state.match.teams[index];
      return existing ? { ...existing } : { ...teamDefaults[index]!, insects: state.scheme.insectsPerTeam };
    });
    state.match.teams = teams;
    if (refresh) this.changed();
  }
  private createPreview(level: LevelDef): TerrainBitmap[] {
    if (level.gravity?.kind === 'flat' && level.bounds) {
      const scale = Math.min(0.3, 440 / level.bounds.width, 175 / level.bounds.height);
      return [new TerrainBitmap(this, { x: 530, y: 500 }, state.match.planetSeed, 'medium', scale, 0.3,
        { flat: { bounds: level.bounds, pieces: level.terrain ?? [] }, biome: biomeForLevel(level) })];
    }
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
      { x: 530 + (planet.offset.x - centerX) * scale, y: 500 + (planet.offset.y - centerY) * scale },
      state.match.planetSeed + planet.seedOffset, planet.preset, scale, 0.3,
      { gravityStrength: planet.gravityStrength, caveDensity: planet.caveDensity, cavePocket: planet.cavePocket, radiusScale: planet.radiusScale, shape: planet.shape, biome: level.biome ? biomeForLevel(level) : undefined }));
  }
  private renderPickerFilters(biomeLabel: Phaser.GameObjects.Text): void {
    this.button(355, 750, 180, 34, `${this.levelFilter === 'planets' ? '◆ ' : ''}${t('levelPlanets')}`, () => this.setLevelFilter('planets'), undefined, true);
    this.button(555, 750, 180, 34, `${this.levelFilter === 'flat' ? '◆ ' : ''}${t('levelFlatFilter')}`, () => this.setLevelFilter('flat'), undefined, true);
    this.button(770, 750, 170, 34, `${this.livingOnly ? '◆ ' : ''}${t('levelLiving')}`, () => { this.livingOnly = !this.livingOnly; this.applyPickerFilters(); }, undefined, true);
    this.button(390, 786, 230, 34, t('random'), () => this.randomLevel(), undefined, true);
    this.button(670, 786, 280, 34, `${t('playlist')}: ${t(state.match.playlist ? 'on' : 'off')}`, () => { state.match.playlist = !state.match.playlist; this.changed(); }, undefined, true);
    const choices: (BiomeId | 'all')[] = ['all', ...BIOME_IDS];
    choices.forEach((choice, index) => {
      const row = Math.floor(index / 6); const column = index % 6;
      const x = 242 + column * 115;
      const y = 818 + row * 28;
      const name = choice === 'all' ? t('allBiomes') : t(biomes[choice].nameKey as TextKey);
      const selected = this.biomeFilter === choice;
      const chip = this.button(x, y, 109, 28, '', () => {
        this.biomeFilter = choice;
        this.applyPickerFilters();
      }, () => biomeLabel.setText(name), true);
      const label = this.add.text(0, 0, `${selected ? '◆ ' : ''}${name}`, { fontFamily: FONT_UI, fontSize: `${accessibleTextSize(12)}px`, color: '#ffffff', align: 'center', wordWrap: { width: 99 } }).setOrigin(0.5);
      label.setScale(Math.min(1, 99 / label.width, 24 / label.height));
      chip.add(label);
      chip.setData('biomeFilterName', name);
    });
  }
  private renderWorldPicker(level: LevelDef): void {
    const worldLabel = this.text(300, 944, `${t('world')}: ${this.biomeChoiceName(state.scheme.biome, level)}`, 12, '#ffcf6b').setWordWrapWidth(300);
    const choices: BiomeChoice[] = ['auto', 'random', ...BIOME_IDS];
    choices.forEach((choice, index) => {
      const label = this.biomeChoiceName(choice, level);
      const chip = this.button(510 + index * 64, 944, 58, 38, '', () => {
        state.scheme.biome = choice;
        state.scheme.id = 'custom';
        this.changed();
      }, () => worldLabel.setText(`${t('world')}: ${label}`), true);
      chip.setData('worldChoice', choice);
      const graphics = this.add.graphics();
      if (choice === 'random') {
        BIOME_IDS.forEach((id, swatchIndex) => {
          const biome = biomes[id];
          graphics.fillStyle(biome.recolor?.sky?.top ?? biome.lighting.ambient).fillRect(-24 + swatchIndex * 3, -13, 3, 16);
          graphics.fillStyle(biome.recolor?.ramp[2] ?? biome.farTint).fillRect(-24 + swatchIndex * 3, 3, 3, 10);
        });
      } else {
        const biome = choice === 'auto' ? biomeForLevel(level) : biomes[choice];
        const ramp = biome.recolor?.ramp ?? [biome.lighting.ambient, biome.farTint, biome.farTint, biome.lighting.glow];
        const sky = biome.recolor?.sky;
        graphics.fillStyle(sky?.top ?? biome.lighting.ambient).fillRect(-24, -13, 48, 16);
        graphics.fillStyle(ramp[2]).fillRect(-24, 3, 48, 10);
        graphics.fillStyle(ramp[3]).fillRect(-24, 0, 10, 4).fillRect(-4, 1, 13, 3).fillRect(15, -1, 9, 5);
      }
      if (choice === state.scheme.biome) graphics.lineStyle(3, 0xffcf6b).strokeRect(-27, -18, 54, 36);
      chip.add(graphics);
    });
  }
  private biomeChoiceName(choice: BiomeChoice, level: LevelDef): string {
    if (choice === 'auto') return `${t('worldAuto')} (${t(biomeForLevel(level).nameKey as TextKey)})`;
    if (choice === 'random') return t('random');
    return t(biomes[choice].nameKey as TextKey);
  }
  private changeLevel(direction: number): void {
    const levels = this.pickerLevels();
    if (!levels.length) return;
    const index = levels.findIndex((level) => level.id === state.match.levelId);
    const nextIndex = index < 0 ? direction < 0 ? levels.length - 1 : 0 : (index + direction + levels.length) % levels.length;
    const level = levels[nextIndex]!;
    this.selectLevel(level);
    this.changed();
  }
  private setLevelFilter(filter: 'planets' | 'flat'): void {
    this.levelFilter = filter;
    this.applyPickerFilters();
  }
  private pickerLevels(): LevelDef[] {
    return levelDefs.filter((level) => (level.gravity?.kind === 'flat') === (this.levelFilter === 'flat'))
      .filter((level) => !this.livingOnly || Boolean(level.motion?.length))
      .filter((level) => this.biomeFilter === 'all' || biomeForLevel(level).id === this.biomeFilter)
      .sort((left, right) => (featuredLevelOrder.get(left.id) ?? Infinity) - (featuredLevelOrder.get(right.id) ?? Infinity) || levelDefs.indexOf(left) - levelDefs.indexOf(right));
  }
  private applyPickerFilters(): void {
    const levels = this.pickerLevels();
    if (levels.length && !levels.some((level) => level.id === state.match.levelId)) this.selectLevel(levels[0]!);
    this.changed();
  }
  private selectLevel(level: LevelDef): void {
    state.match.levelId = level.id;
    state.match.planetPreset = level.planets[0]?.preset ?? 'medium';
  }
  private randomLevel(): void {
    const seed = Math.floor(Math.random() * 0x7fffffff);
    const featured = new Set<string>(FEATURED_LEVEL_IDS);
    const candidates = this.pickerLevels().filter((level) => featured.has(level.id));
    const levels = candidates.length ? candidates : this.pickerLevels();
    if (!levels.length) return;
    const level = levels[Math.floor(matchRandom(seed, 0, 31)() * levels.length)]!;
    state.match.planetSeed = seed;
    this.selectLevel(level);
    this.changed();
  }
  private renderProfileEditor(): void {
    this.panel(960, 555, 1660, 950);
    const previewImage = (team: typeof profileState.teams[number], slot: number): string => insectPreviewTexture(this, team.species, trimHex(team.color), team.insectAccessories?.[slot] ?? team.accessory);
    const textScale = state.settings.textSize / 100;
    const dom = this.add.dom(960, 540).createFromHTML(`<style>
      .profile-modal{--menu-text-scale:${textScale};box-sizing:border-box;width:1560px;height:870px;overflow:auto;overscroll-behavior:contain;background:#0b1220;color:#eef3e6;font:calc(24px * var(--menu-text-scale)) ${FONT_UI};padding:28px;border:3px solid #5a3d2b;border-radius:6px}
      .profile-modal h2{text-align:center;color:#72e0cb;font-family:${FONT_TITLE};margin:0 0 16px}.profile-editor>label,.profile-team label{display:flex;min-width:0;flex-direction:column;gap:6px;font-size:calc(19px * var(--menu-text-scale));text-align:left}
      .profile-editor input,.profile-editor select{box-sizing:border-box;width:100%;height:calc(54px * var(--menu-text-scale));border:2px solid #5a3d2b;border-radius:4px;background:#0b1220;color:#eef3e6;font-size:calc(21px * var(--menu-text-scale));padding:8px 12px}
      .profile-teams{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:18px}.profile-team{display:grid;min-width:0;grid-template-columns:1fr 1fr;gap:12px;border:2px solid #5a3d2b;border-radius:4px;padding:16px}.profile-team legend{font-size:calc(23px * var(--menu-text-scale));color:#72e0cb}
      .profile-insects{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:9px}.profile-insects strong{grid-column:1/-1}.profile-insects button,.profile-close{min-height:calc(56px * var(--menu-text-scale));border:2px solid #5a3d2b;border-radius:4px;background:#3f6b3a;color:#eef3e6;font-size:calc(21px * var(--menu-text-scale));cursor:pointer}
      .profile-accessories{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}.profile-accessories strong{grid-column:1/-1}.profile-accessories label{font-size:calc(15px * var(--menu-text-scale))!important}.profile-accessories select{height:calc(48px * var(--menu-text-scale))!important;font-size:calc(15px * var(--menu-text-scale))!important;padding:4px!important}
      .profile-preview{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;min-height:120px;align-items:end;padding:8px 10px 0;border-radius:5px;border-bottom:5px solid #536a3c;background:linear-gradient(transparent 62%,#435b37 63%,#35492e 100%)}.profile-preview-bug{display:flex;flex-direction:column;align-items:center;justify-content:end;min-width:0;animation:profile-bob 1.8s ease-in-out infinite}.profile-preview-bug:nth-child(2n){animation-delay:-.9s}.profile-preview-bug img{width:62px;height:76px;object-fit:contain;image-rendering:pixelated}.profile-preview-bug small{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:calc(12px * var(--menu-text-scale))}@keyframes profile-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
      ${state.settings.reducedMotion ? '.profile-preview-bug{animation:none}' : ''}
      .profile-insects button:hover,.profile-close:hover{border-color:#8fd16a}.profile-modal button:focus-visible,.profile-modal input:focus-visible,.profile-modal select:focus-visible{outline:3px solid #ffcf6b;outline-offset:2px}
      .profile-close{display:block;width:220px;margin:18px auto 0}
    </style><main class="profile-modal"><h2>${t('profile')}</h2>${profileEditorHtml(profileState, previewImage, true)}<button class="profile-close" type="button" data-profile-close>${t('profileDone')}</button></main>`).setOrigin(0.5);
    this.layer.add(dom);
    const root = dom.node as HTMLElement;
    const edit = (event: Event): void => {
      const target = event.target as HTMLElement;
      const victoryPreset = target.closest<HTMLSelectElement>('[data-profile-victory]');
      if (victoryPreset) {
        const index = Number(victoryPreset.dataset.profileVictory);
        const input = root.querySelector<HTMLInputElement>(`[name="profile.team.${index}.victoryLine"]`);
        if (input) {
          input.value = victoryPreset.value; updateProfileField(profileState, input.name, input.value);
          this.syncProfileToMatch(); saveProfile(); saveMatch(); refreshProfilePreview(root, profileState, index, previewImage);
        }
        return;
      }
      const input = target as HTMLInputElement | HTMLSelectElement;
      if (!input.name?.startsWith('profile.')) return;
      updateProfileField(profileState, input.name, input.value); this.syncProfileToMatch(); saveProfile(); saveMatch();
      const teamIndex = Number(input.name.match(/^profile\.team\.([01])\./)?.[1]);
      if (Number.isInteger(teamIndex) && profileState.teams[teamIndex]) {
        if (input.name.endsWith('.victoryLine')) {
          const preset = root.querySelector<HTMLSelectElement>(`[data-profile-victory="${teamIndex}"]`);
          if (preset) preset.value = Array.from(preset.options).some((option) => option.value && option.value === input.value) ? input.value : '';
        }
        refreshProfilePreview(root, profileState, teamIndex, previewImage);
      }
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
        refreshProfilePreview(root, profileState, index, previewImage);
      } else if (target.closest('[data-profile-close]')) {
        this.showingProfile = false; this.syncProfileToMatch(); saveProfile(); saveMatch(); this.refresh();
      }
    });
  }
  private renderSchemeEditor(): void {
    this.panel(960, 555, 1660, 950);
    const iconSources = schemeIconSources(this);
    const textScale = state.settings.textSize / 100;
    const dom = this.add.dom(960, 540).createFromHTML(`<style>
      .scheme-modal{--menu-text-scale:${textScale};box-sizing:border-box;width:1560px;height:870px;overflow:auto;overscroll-behavior:contain;background:#0b1220;color:#eef3e6;font:calc(22px * var(--menu-text-scale)) ${FONT_UI};padding:24px;border:3px solid #5a3d2b;border-radius:6px}
      .scheme-modal h2,.scheme-modal h3{text-align:center;color:#72e0cb;font-family:${FONT_TITLE};margin:0 0 16px}.scheme-modal h3{margin:20px 0 8px}
      .scheme-style-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:18px}.scheme-style-card,.scheme-row button{min-height:54px;border:2px solid #5a3d2b;border-radius:4px;background:#3f6b3a;color:#eef3e6;font-size:calc(17px * var(--menu-text-scale));line-height:1.15;white-space:normal;overflow-wrap:anywhere;padding:8px 12px;cursor:pointer}.scheme-style-card{display:flex;flex-direction:column;align-items:flex-start;gap:7px;text-align:left;min-height:150px}.scheme-style-card.selected{position:relative;border-color:#ffcf6b;background:#294a31;outline:3px solid #ffffff;outline-offset:2px}.scheme-style-card.selected::after{content:'✓';position:absolute;top:8px;right:10px;color:#ffffff;font-size:calc(22px * var(--menu-text-scale))}.scheme-style-card strong{font-family:${FONT_TITLE};font-size:calc(18px * var(--menu-text-scale));color:#ffcf6b;overflow-wrap:anywhere}.scheme-style-card>span{font-size:calc(15px * var(--menu-text-scale));line-height:1.2}.scheme-summary{display:flex;flex-wrap:wrap;gap:5px}.scheme-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 6px;border:1px solid #52667c;border-radius:4px;background:#162435;font-size:calc(13px * var(--menu-text-scale));overflow-wrap:anywhere}.scheme-chip img{image-rendering:pixelated}
      .scheme-row{display:flex;align-items:stretch;justify-content:space-between;gap:18px;border-bottom:1px solid #34485c;padding:7px 4px}.scheme-row span{flex:1 1 50%;min-width:0;font-size:calc(18px * var(--menu-text-scale));overflow-wrap:anywhere}.scheme-row button{flex:0 1 43%;min-width:220px;max-width:48%}.scheme-weapon{min-width:0;border:1px solid #34485c;border-radius:4px;padding:8px 14px;margin:8px 0}.scheme-weapon strong{color:#ffcf6b;overflow-wrap:anywhere}.scheme-details{margin-top:16px}.scheme-details summary{cursor:pointer;color:#72e0cb;font-size:calc(21px * var(--menu-text-scale));padding:12px;border:1px solid #5a3d2b}
      .scheme-modal button:hover:not(:disabled){border-color:#8fd16a}.scheme-modal button:focus-visible{outline:3px solid #ffcf6b;outline-offset:2px}.scheme-modal button:disabled{opacity:1;color:#eef3e6;border-color:#52667c;background:#162435;cursor:default}
      .scheme-close{display:block;margin:20px auto 0;min-width:230px;min-height:60px;border:2px solid #5a3d2b;border-radius:4px;background:#3f6b3a;color:#eef3e6;font-size:calc(22px * var(--menu-text-scale))}
    </style><main class="scheme-modal"><h2>${t('schemeEditor')}</h2><div class="scheme-overview"><strong>${schemePresetName(state.scheme.id)}</strong>${schemeSummaryHtml(state.scheme, iconSources)}</div>${schemePresetCardsHtml(state.scheme, iconSources)}<details class="scheme-details"><summary>${t('schemeEditor')}</summary>${schemeEditorHtml(state.scheme)}</details><button class="scheme-close" type="button" data-scheme-close>${t('profileDone')}</button></main>`).setOrigin(0.5);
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
      const overview = root.querySelector<HTMLElement>('.scheme-overview');
      if (overview) overview.innerHTML = `<strong>${schemePresetName(state.scheme.id)}</strong>${schemeSummaryHtml(state.scheme, iconSources)}`;
      const cards = root.querySelector<HTMLElement>('.scheme-style-cards');
      if (cards) cards.outerHTML = schemePresetCardsHtml(state.scheme, iconSources);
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