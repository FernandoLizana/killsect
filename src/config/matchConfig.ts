import Phaser from 'phaser';
import { SPECIES_IDS, type SpeciesId } from '../game/species';
import { applySchemeToMatch, loadScheme, sanitizeScheme, type SchemeDef } from './scheme';
import { getLevelDef, isLevelId } from '../levels/registry';
import { sanitizeControls, type ControlSettings } from '../input/bindings';
import { sanitizeNemesisMatch, type NemesisMatch } from '../nemesis/nemesis';
export type PlanetPreset = 'small' | 'medium' | 'large';
export type Species = SpeciesId;
export type MatchMode = 'classic' | 'deathmatch' | 'ffa';
export type GraphicsPreset = 'auto' | 'low' | 'medium' | 'high' | 'ultra' | 'custom';
export type FpsLimit = '30' | '60' | 'unlimited';
export type ColorPalette = 'normal' | 'deuteranopia' | 'protanopia' | 'tritanopia';
export type ScreenShake = 0 | 50 | 100;
export type TextSize = 100 | 125 | 150;
export type GooSetting = 'familiar' | 'intense' | 'off';
export type CpuLevel = 'larva' | 'soldado' | 'reina';
export type TeamController = 'human' | 'cpu';
export const teamDefaults: { name: string; color: number; insects: number; species: Species }[] = [
  { name: 'Luna', color: 0x88db89, insects: 2, species: 'beetle' },
  { name: 'Sol', color: 0xffa45b, insects: 2, species: 'ant' },
  { name: 'Nova', color: 0x7ab8ff, insects: 2, species: 'ladybug' },
  { name: 'Cometa', color: 0xd98cff, insects: 2, species: 'mantis' },
];
export interface MatchConfig {
  mode: MatchMode;
  killTarget: 5 | 10 | 15;
  planetSeed: number;
  planetPreset: PlanetPreset;
  levelId: string;
  playlist: boolean;
  teams: { name: string; color: number; insects: number; species: Species; controller?: TeamController; cpuLevel?: CpuLevel }[];
  hp: 25 | 50 | 100 | 150 | 200;
  turnTimeSec: 20 | 30 | 45 | 60 | 90 | 120;
  winsRequired: 1 | 2 | 3;
  matchTimeSec: 90 | 150 | 300 | 0;
  wind?: 'off' | 'soft' | 'strong' | 'gale';
  scheme: SchemeDef;
  nemesis?: NemesisMatch;
}
export interface Settings {
  volume: number; musicVolume: number; sfxVolume: number; voiceVolume: number; ambientVolume: number; muteWhenHidden: boolean; vibration: boolean;
  language: 'es' | 'en'; showHints: boolean;
  quality: 'auto' | 'high' | 'low'; insectStyle: 'gang' | 'classic'; reducedMotion: boolean;
  graphicsPreset: GraphicsPreset; postProcessing: boolean; dynamicLights: boolean; shadows: boolean; particleDensity: 25 | 50 | 100;
  backgroundParallax: boolean; impactFlashes: boolean; heatEffects: boolean; fpsLimit: FpsLimit;
  colorPalette: ColorPalette; screenShake: ScreenShake; flashReduction: boolean; textSize: TextSize; highContrastHud: boolean; toggleCharge: boolean;
  goo: GooSetting; forcedGoo?: 'familiar';
  touchControls: 'auto' | 'on' | 'off';
  iosInstallHintDismissed: boolean;
  insectBarks: boolean;
  controls: ControlSettings;
  controlsHelpSeen: boolean;
  trainingSeen: boolean;
}

export const defaultMatch: MatchConfig = {
  mode: 'classic', killTarget: 10, planetSeed: 173, planetPreset: 'medium', levelId: 'pebble-duel', playlist: false,
  teams: teamDefaults.slice(0, 2).map((team) => ({ ...team })),
  hp: 100, turnTimeSec: 45, winsRequired: 2, matchTimeSec: 150, wind: 'soft', scheme: loadScheme(),
};
function prefersReducedMotion(): boolean {
  try { return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}
export const defaultSettings: Settings = {
  volume: 100, musicVolume: 70, sfxVolume: 100, voiceVolume: 100, ambientVolume: 100, muteWhenHidden: true, vibration: false,
  language: 'es', showHints: true, quality: 'auto', insectStyle: 'gang', reducedMotion: prefersReducedMotion(), touchControls: 'auto', iosInstallHintDismissed: false, insectBarks: true,
  graphicsPreset: 'auto', postProcessing: true, dynamicLights: true, shadows: true, particleDensity: 100, backgroundParallax: true, impactFlashes: true, heatEffects: true, fpsLimit: 'unlimited',
  colorPalette: 'normal', screenShake: 100, flashReduction: false, textSize: 100, highContrastHud: false, toggleCharge: false,
  goo: 'familiar',
  controls: { profile: 'artillery' },
  controlsHelpSeen: false,
  trainingSeen: false,
};

function read(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
}
function write(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage may be unavailable. */ }
}
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function choice<T>(value: unknown, choices: readonly T[], fallback: T): T {
  return choices.includes(value as T) ? value as T : fallback;
}
export function loadSettings(): Settings {
  const saved = read('killsect.settings');
  const data = record(saved);
  const hasSavedSettings = saved !== null && typeof saved === 'object' && !Array.isArray(saved);
  const quality = choice(data.quality, ['auto', 'high', 'low'] as const, defaultSettings.quality);
  return {
    volume: typeof data.volume === 'number' && Number.isFinite(data.volume) ? Math.max(0, Math.min(100, data.volume)) : defaultSettings.volume,
    musicVolume: typeof data.musicVolume === 'number' && Number.isFinite(data.musicVolume) ? Math.max(0, Math.min(100, data.musicVolume)) : defaultSettings.musicVolume,
    sfxVolume: typeof data.sfxVolume === 'number' && Number.isFinite(data.sfxVolume) ? Math.max(0, Math.min(100, data.sfxVolume)) : defaultSettings.sfxVolume,
    voiceVolume: typeof data.voiceVolume === 'number' && Number.isFinite(data.voiceVolume) ? Math.max(0, Math.min(100, data.voiceVolume)) : defaultSettings.voiceVolume,
    ambientVolume: typeof data.ambientVolume === 'number' && Number.isFinite(data.ambientVolume) ? Math.max(0, Math.min(100, data.ambientVolume)) : defaultSettings.ambientVolume,
    muteWhenHidden: typeof data.muteWhenHidden === 'boolean' ? data.muteWhenHidden : defaultSettings.muteWhenHidden,
    vibration: typeof data.vibration === 'boolean' ? data.vibration : defaultSettings.vibration,
    language: choice(data.language, ['es', 'en'] as const, defaultSettings.language),
    showHints: typeof data.showHints === 'boolean' ? data.showHints : defaultSettings.showHints,
    quality,
    graphicsPreset: choice(data.graphicsPreset, ['auto', 'low', 'medium', 'high', 'ultra', 'custom'] as const, quality),
    postProcessing: typeof data.postProcessing === 'boolean' ? data.postProcessing : defaultSettings.postProcessing,
    dynamicLights: typeof data.dynamicLights === 'boolean' ? data.dynamicLights : defaultSettings.dynamicLights,
    shadows: typeof data.shadows === 'boolean' ? data.shadows : defaultSettings.shadows,
    particleDensity: choice(data.particleDensity, [25, 50, 100] as const, defaultSettings.particleDensity),
    backgroundParallax: typeof data.backgroundParallax === 'boolean' ? data.backgroundParallax : defaultSettings.backgroundParallax,
    impactFlashes: typeof data.impactFlashes === 'boolean' ? data.impactFlashes : defaultSettings.impactFlashes,
    heatEffects: typeof data.heatEffects === 'boolean' ? data.heatEffects : defaultSettings.heatEffects,
    fpsLimit: choice(data.fpsLimit, ['30', '60', 'unlimited'] as const, defaultSettings.fpsLimit),
    colorPalette: choice(data.colorPalette, ['normal', 'deuteranopia', 'protanopia', 'tritanopia'] as const, defaultSettings.colorPalette),
    screenShake: choice(data.screenShake, [0, 50, 100] as const, defaultSettings.screenShake),
    flashReduction: typeof data.flashReduction === 'boolean' ? data.flashReduction : defaultSettings.flashReduction,
    textSize: choice(data.textSize, [100, 125, 150] as const, defaultSettings.textSize),
    highContrastHud: typeof data.highContrastHud === 'boolean' ? data.highContrastHud : defaultSettings.highContrastHud,
    toggleCharge: typeof data.toggleCharge === 'boolean' ? data.toggleCharge : defaultSettings.toggleCharge,
    goo: choice(data.goo, ['familiar', 'intense', 'off'] as const, defaultSettings.goo),
    ...(data.forcedGoo === 'familiar' ? { forcedGoo: 'familiar' as const } : {}),
    insectStyle: choice(data.insectStyle, ['gang', 'classic'] as const, defaultSettings.insectStyle),
    reducedMotion: typeof data.reducedMotion === 'boolean' ? data.reducedMotion : defaultSettings.reducedMotion,
    touchControls: choice(data.touchControls, ['auto', 'on', 'off'] as const, defaultSettings.touchControls),
    iosInstallHintDismissed: data.iosInstallHintDismissed === true,
    insectBarks: typeof data.insectBarks === 'boolean' ? data.insectBarks : true,
    controls: sanitizeControls(data.controls, hasSavedSettings ? 'modern' : defaultSettings.controls.profile),
    controlsHelpSeen: typeof data.controlsHelpSeen === 'boolean' ? data.controlsHelpSeen : false,
    trainingSeen: data.v === 1 && typeof data.trainingSeen === 'boolean' ? data.trainingSeen : false,
  };
}
export function applyFpsLimit(game: Phaser.Game): void {
  const limit = state.settings.fpsLimit === 'unlimited' ? 0 : Number(state.settings.fpsLimit);
  const loop = game.loop as typeof game.loop & { fpsLimit: number; hasFpsLimit: boolean; _limitRate: number };
  if (loop.fpsLimit === limit) return;
  const restart = loop.running && (loop.hasFpsLimit !== (limit > 0));
  loop.fpsLimit = limit;
  loop.hasFpsLimit = limit > 0;
  loop._limitRate = limit > 0 ? 1000 / limit : 0;
  if (restart) window.setTimeout(() => { if (loop.running) { loop.sleep(); loop.wake(); } }, 0);
}
export function effectiveQuality(game: Phaser.Game): 'high' | 'low' {
  if (game.renderer.type !== Phaser.WEBGL || state.settings.quality === 'low') return 'low';
  if (state.settings.quality === 'high') return 'high';
  return typeof navigator === 'undefined' || typeof navigator.hardwareConcurrency !== 'number' || navigator.hardwareConcurrency >= 4 ? 'high' : 'low';
}
export function loadMatch(scheme = loadScheme()): MatchConfig {
  const savedMatch = read('killsect.match');
  const data = record(savedMatch);
  const hasSavedMatch = savedMatch !== null && typeof savedMatch === 'object' && !Array.isArray(savedMatch);
  const teams = Array.isArray(data.teams) ? data.teams : [];
  const mode = choice(data.mode, ['classic', 'deathmatch', 'ffa'] as const, 'classic');
  const teamCount = mode === 'classic' ? 2 : Math.max(mode === 'ffa' ? 3 : 2, Math.min(4, teams.length || 2));
  const legacyPreset = choice(data.planetPreset, ['small', 'medium', 'large'] as const, defaultMatch.planetPreset);
  const levelId = typeof data.levelId === 'string' && isLevelId(data.levelId) ? data.levelId : hasSavedMatch ? legacyPreset : defaultMatch.levelId;
  return {
    mode, killTarget: choice(data.killTarget, [5, 10, 15] as const, defaultMatch.killTarget),
    planetSeed: typeof data.planetSeed === 'number' && Number.isSafeInteger(data.planetSeed) ? data.planetSeed : defaultMatch.planetSeed,
    planetPreset: getLevelDef(levelId).planets[0]?.preset ?? legacyPreset, levelId, playlist: data.playlist === true,
    teams: Array.from({ length: teamCount }, (_, i) => {
      const fallback = teamDefaults[i]!;
      const team = record(teams[i]);
      return {
        name: typeof team.name === 'string' && team.name.trim() && team.name.length <= 24 ? team.name : fallback.name,
        color: typeof team.color === 'number' && Number.isInteger(team.color) && team.color >= 0 && team.color <= 0xffffff ? team.color : fallback.color,
        insects: typeof team.insects === 'number' && Number.isInteger(team.insects) && team.insects >= 1 && team.insects <= 4 ? team.insects : fallback.insects,
        species: choice(team.species, SPECIES_IDS, fallback.species),
        controller: choice(team.controller, ['human', 'cpu'] as const, 'human'),
        cpuLevel: choice(team.cpuLevel, ['larva', 'soldado', 'reina'] as const, 'soldado'),
      };
    }),
    hp: choice(data.hp, [25, 50, 100, 150, 200] as const, defaultMatch.hp),
    turnTimeSec: choice(data.turnTimeSec, [20, 30, 45, 60, 90, 120] as const, defaultMatch.turnTimeSec),
    winsRequired: choice(data.winsRequired, [1, 2, 3] as const, defaultMatch.winsRequired),
    matchTimeSec: mode === 'deathmatch'
      ? choice(data.matchTimeSec, [150, 300] as const, defaultMatch.matchTimeSec === 0 ? 150 : defaultMatch.matchTimeSec)
      : choice(data.matchTimeSec, [90, 150, 300, 0] as const, defaultMatch.matchTimeSec),
    wind: choice(data.wind, ['off', 'soft', 'strong', 'gale'] as const, scheme.wind), scheme: sanitizeScheme(scheme),
    ...(sanitizeNemesisMatch(data.nemesis) ? { nemesis: sanitizeNemesisMatch(data.nemesis) } : {}),
  };
}
export const state = { settings: loadSettings(), scheme: loadScheme(), match: loadMatch(loadScheme()) };
state.match.scheme = state.scheme;
applySchemeToMatch(state.match, state.scheme);
export function saveSettings(): void { write('killsect.settings', { ...state.settings, v: 1 }); }
export function saveMatch(): void { state.match.scheme = state.scheme; applySchemeToMatch(state.match, state.scheme); write('killsect.match', state.match); }