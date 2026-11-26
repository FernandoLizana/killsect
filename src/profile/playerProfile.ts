import { SPECIES_IDS, type SpeciesId } from '../game/species';
import { t } from '../i18n';
import { hasProgressUnlock } from '../progress/progress';
import { sanitizeFactionId, type FactionId } from './factions';

export const PROFILE_KEY = 'killsect.profile';
export const TEAM_TRIMS = ['cyan', 'magenta', 'lime', 'amber', 'violet', 'coral', 'turquoise', 'bone'] as const;
export type TeamTrim = typeof TEAM_TRIMS[number];
export const TRIM_COLORS: Record<TeamTrim, number> = {
  cyan: 0x36d6e7, magenta: 0xf05aa8, lime: 0xa5df46, amber: 0xffc247,
  violet: 0xa58aff, coral: 0xff786b, turquoise: 0x38d7b6, bone: 0xf0e5c7,
};
export const ACCESSORY_IDS = ['acorn-helmet', 'leaf-beret', 'dewdrop', 'pom-pom-antennae', 'bandana', 'petal-crown', 'pilot-goggles', 'petal-hood', 'mushroom-hat', 'monocle', 'headphones', 'champion-band', 'moss-cape', 'berry-cap', 'crystal-crown', 'star-mantle'] as const;
export type AccessoryId = typeof ACCESSORY_IDS[number];
export const TOMBSTONE_IDS = ['cocoon', 'pebble', 'dry-leaf', 'acorn', 'wilted-flower', 'gold'] as const;
export type TombstoneId = typeof TOMBSTONE_IDS[number];
export const SHOT_TRAIL_TINTS = ['nectar', 'moon', 'crystal'] as const;
export type ShotTrailTint = typeof SHOT_TRAIL_TINTS[number];
export const VOICE_IDS = ['chirp', 'buzz', 'croak', 'bell'] as const;
export type VoiceId = typeof VOICE_IDS[number];
export const EMBLEM_ICONS = ['leaf', 'flower', 'star', 'moon', 'sun', 'acorn', 'cocoon', 'firefly'] as const;
export type EmblemIcon = typeof EMBLEM_ICONS[number];

const accessoryUnlocks: Partial<Record<AccessoryId, string>> = {
  'moss-cape': 'accessory-moss-cape', 'berry-cap': 'accessory-berry-cap',
  'crystal-crown': 'accessory-crystal-crown', 'star-mantle': 'accessory-star-mantle',
};

export interface TeamProfile {
  name: string;
  species: SpeciesId;
  color: TeamTrim;
  insectNames: string[];
  accessory: AccessoryId;
  insectAccessories?: AccessoryId[];
  trailTint?: ShotTrailTint;
  victoryLine?: string;
  tombstone: TombstoneId;
  emblem: { icon: EmblemIcon; color: TeamTrim };
  voice: VoiceId;
  faction?: FactionId;
}
export interface PlayerProfile { playerName: string; teams: TeamProfile[]; activeTeam: number }

// JSON.stringify with four fully populated teams (16-character names, 40-character lines and long IDs): 1822 characters; online payload: 481.

export const INSECT_NAMES: readonly [string, string][] = [
  ['Bicho Chispa', 'Bug Spark'], ['Don Zumbido', 'Buzz Biscuit'], ['Pata Pícara', 'Prank Peeper'], ['Doña Miga', 'Lady Crumb'],
  ['Capitán Polen', 'Captain Pollen'], ['Pulguita Feliz', 'Happy Flea'], ['Abejorrito', 'Bumble Bean'], ['Mosca Loca', 'Dizzy Fly'],
  ['Saltapiedras', 'Stone Hopper'], ['Reina Menta', 'Queen Mint'], ['Tito Tijereta', 'Snippy Cricket'], ['Señor Capullo', 'Mister Mallow'],
  ['Pico de Hoja', 'Leaf Peeker'], ['Zanca Larga', 'Long Leg'], ['Chinche Chévere', 'Cool Crawler'], ['Gorgojo Go-go', 'Weevil Wheels'],
  ['Pecas de Polen', 'Pollen Freckles'], ['Burbujita', 'Bubble Bug'], ['Escarabajín', 'Beetle Buddy'], ['Ala de Azúcar', 'Sugar Wing'],
  ['Trébol Veloz', 'Clover Dash'], ['Doctora Diente', 'Doctor Mandible'], ['Mantis Mimos', 'Mantis Munch'], ['Pirueta Polilla', 'Moth Twirl'],
  ['Zumbón de Té', 'Tea Time Buzz'], ['Piquito Verde', 'Green Pecker'], ['Rizo Antenas', 'Curly Antenna'], ['Brinco Bicho', 'Bouncy Bug'],
  ['Luciérnaga Pop', 'Firefly Pop'], ['Miel de Barrio', 'Honey Hopper'], ['Trompita', 'Tiny Trunk'], ['Patas de Seda', 'Silk Socks'],
  ['Ala Traviesa', 'Wiggly Wing'], ['Pompón Polen', 'Pollen Pom'], ['Bicho Bolita', 'Roly Bug'], ['Pistacho Saltón', 'Pistachio Hop'],
  ['Crispi Cricket', 'Crispy Cricket'], ['Hormiga Turbo', 'Ant Turbo'], ['Mosquita Fina', 'Fancy Fly'], ['Capitán Musgo', 'Captain Moss'],
  ['Brote Valiente', 'Brave Sprout'], ['Doña Bellota', 'Miss Acorn'], ['Pepa Pétalo', 'Petal Pippa'], ['Bicho Bigotes', 'Whisker Bug'],
  ['Señor Semilla', 'Mister Seed'], ['Abeja Canela', 'Cinnamon Bee'], ['Pulgón Campeón', 'Aphid Ace'], ['Brillo de Rocío', 'Dewdrop Shine'],
  ['Trompo Verde', 'Green Top'], ['Chispa de Heno', 'Haystack Spark'], ['Pata de Miel', 'Honey Toes'], ['Flor de Brinco', 'Blossom Bounce'],
  ['Zarpa de Musgo', 'Mossy Paws'], ['Piqui-Piqui', 'Pickle Poke'], ['Rana no, Mantis', 'Not-a-Frog Mantis'], ['Bicho Canica', 'Marble Bug'],
  ['Capullo Ninja', 'Cocoon Ninja'], ['Ala de Luna', 'Moon Wing'], ['Pista de Polen', 'Pollen Trail'], ['Mini Mandíbula', 'Mini Mandible'],
  ['Té con Patas', 'Tea with Legs'], ['Miga Viajera', 'Crumb Rover'], ['Don Trébol', 'Mister Clover'], ['Brinco de Miel', 'Honey Bounce'],
];

const DEFAULT_TEAMS: TeamProfile[] = [
  { name: 'Luna', species: 'beetle', color: 'cyan', insectNames: ['', '', '', ''], accessory: 'acorn-helmet', tombstone: 'pebble', emblem: { icon: 'moon', color: 'cyan' }, voice: 'chirp' },
  { name: 'Sol', species: 'ant', color: 'amber', insectNames: ['', '', '', ''], accessory: 'leaf-beret', tombstone: 'dry-leaf', emblem: { icon: 'sun', color: 'amber' }, voice: 'buzz' },
];

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function choice<T>(value: unknown, values: readonly T[], fallback: T): T { return values.includes(value as T) ? value as T : fallback; }
function cleanText(value: unknown, max: number): string {
  return typeof value === 'string'
    ? Array.from(value).filter((char) => { const code = char.charCodeAt(0); return code >= 32 && (code < 127 || code > 159); }).join('').trim().slice(0, max)
    : '';
}
function cleanTeam(value: unknown, fallback: TeamProfile, local = true): TeamProfile {
  const data = record(value); const emblem = record(data.emblem);
  const faction = sanitizeFactionId(data.faction);
  const insectNames = Array.isArray(data.insectNames) ? data.insectNames.slice(0, 4).map((name) => cleanText(name, 16)) : [];
  const insectAccessories: AccessoryId[] | undefined = Array.isArray(data.insectAccessories) ? [] : undefined;
  if (insectAccessories && Array.isArray(data.insectAccessories)) {
    data.insectAccessories.slice(0, 4).forEach((accessory, index) => {
      if (!ACCESSORY_IDS.includes(accessory as AccessoryId)) return;
      const id = accessory as AccessoryId;
      insectAccessories[index] = local && accessoryUnlocks[id] && !hasProgressUnlock(accessoryUnlocks[id]!) ? fallback.accessory : id;
    });
  }
  while (insectNames.length < 4) insectNames.push('');
  const name = cleanText(data.name, 16);
  const victoryLine = cleanText(data.victoryLine, 40);
  const accessory = choice(data.accessory, ACCESSORY_IDS, fallback.accessory);
  const safeAccessory = local && accessoryUnlocks[accessory] && !hasProgressUnlock(accessoryUnlocks[accessory]!) ? fallback.accessory : accessory;
  const emblemIcon = choice(emblem.icon, EMBLEM_ICONS, fallback.emblem.icon);
  const safeEmblemIcon = local && ((emblemIcon === 'cocoon' && !hasProgressUnlock('emblem-cocoon')) || (emblemIcon === 'firefly' && !hasProgressUnlock('emblem-firefly')))
    ? fallback.emblem.icon : emblemIcon;
  const tombstone = choice(data.tombstone, TOMBSTONE_IDS, fallback.tombstone);
  const safeTombstone = local && tombstone === 'gold' && !hasProgressUnlock('tombstone-gold') ? fallback.tombstone : tombstone;
  const trailTint = choice(data.trailTint, SHOT_TRAIL_TINTS, undefined);
  const trailUnlocked = !local || trailTint === undefined || hasProgressUnlock(`trail-${trailTint}`);
  return {
    name: name.length >= 3 ? name : fallback.name,
    species: choice(data.species, SPECIES_IDS, fallback.species),
    color: choice(data.color, TEAM_TRIMS, fallback.color),
    insectNames,
    accessory: safeAccessory,
    ...(insectAccessories ? { insectAccessories } : {}),
    ...(trailTint && trailUnlocked ? { trailTint } : {}),
    ...(victoryLine ? { victoryLine } : {}),
    tombstone: safeTombstone,
    emblem: { icon: safeEmblemIcon, color: choice(emblem.color, TEAM_TRIMS, fallback.emblem.color) },
    voice: choice(data.voice, VOICE_IDS, fallback.voice),
    ...(faction ? { faction } : {}),
  };
}
export function sanitizeProfile(value: unknown): PlayerProfile {
  const data = record(value);
  const playerName = cleanText(data.playerName, 16);
  const teamValues = Array.isArray(data.teams) ? data.teams : [];
  return {
    playerName: playerName.length >= 3 ? playerName : 'Player',
    teams: DEFAULT_TEAMS.map((fallback, index) => cleanTeam(teamValues[index], fallback)),
    activeTeam: typeof data.activeTeam === 'number' && Number.isInteger(data.activeTeam) && data.activeTeam >= 0 && data.activeTeam < 2 ? data.activeTeam : 0,
  };
}
export function loadProfile(): PlayerProfile {
  try {
    const saved = localStorage.getItem(PROFILE_KEY);
    if (saved !== null) {
      const data = record(JSON.parse(saved));
      const profile = sanitizeProfile(data);
      if (data.v !== 1) profile.teams.forEach((team) => { delete team.faction; });
      return profile;
    }
  } catch { /* Use a new profile if storage is unavailable or invalid. */ }
  const profile = sanitizeProfile(null);
  const names = t('defaultTeamNames').split('|').filter((name) => name !== DEFAULT_TEAMS[1]!.name);
  const team = profile.teams[0];
  team.name = names[Math.floor(Math.random() * names.length)] ?? team.name;
  team.color = TEAM_TRIMS[Math.floor(Math.random() * TEAM_TRIMS.length)]!;
  team.emblem = { icon: EMBLEM_ICONS[Math.floor(Math.random() * EMBLEM_ICONS.length)]!, color: team.color };
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, v: 1 })); } catch { /* Storage may be unavailable. */ }
  return profile;
}
export const profileState: PlayerProfile = loadProfile();
export function saveProfile(): void {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...sanitizeProfile(profileState), v: 1 })); }
  catch { /* Storage may be unavailable. */ }
}
export function trimHex(color: TeamTrim): number { return TRIM_COLORS[color]; }
export function randomizeInsectNames(team: TeamProfile, language: 'es' | 'en'): void {
  const names = [...INSECT_NAMES];
  for (let index = names.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [names[index], names[swap]] = [names[swap]!, names[index]!];
  }
  team.insectNames.splice(0, 4, ...names.slice(0, 4).map(([spanish, english]) => language === 'es' ? spanish : english));
}
export function profilePayload(profile: PlayerProfile, activeTeam = profile.activeTeam): Record<string, unknown> {
  const safe = sanitizeProfile(profile); const team = safe.teams[activeTeam] ?? safe.teams[0];
  return {
    playerName: safe.playerName,
    team: { name: team.name, species: team.species, color: team.color, insectNames: [...team.insectNames], accessory: team.accessory,
      insectAccessories: Array.from({ length: 4 }, (_, index) => team.insectAccessories?.[index] ?? team.accessory),
      victoryLine: team.victoryLine ?? '', tombstone: team.tombstone, emblem: { icon: team.emblem.icon, color: team.emblem.color }, voice: team.voice,
      ...(team.trailTint ? { trailTint: team.trailTint } : {}),
      ...(team.faction ? { faction: team.faction } : {}) },
  };
}
export function teamFromPayload(value: unknown): TeamProfile | null {
  const profile = record(value); const team = record(profile.team);
  if (!Object.keys(team).length) return null;
  return cleanTeam(team, DEFAULT_TEAMS[0], false);
}