import { BIOME_CHOICES, type BiomeChoice } from '../fx/biomeIds';

export type SuddenDeathMode = 'atmosphere' | 'oneHp' | 'plague' | 'off';
export type SchemeWeaponId = 'bazooka' | 'gall_grenade' | 'egg_sac' | 'skip' | 'formic_spit' | 'hopper_kick' | 'blast_cocoon' | 'antlion_pit' | 'insecticide' | 'flamethrower' | 'wings' | 'silk_line';
export type SchemePresetId = 'classic' | 'acorn-only' | 'melee' | 'ultraviolento' | 'ajedrecista' | 'armas-limitadas' | 'relampago' | 'custom';
export type SchemeArsenalPresetId = 'classic' | 'acorn-only' | 'melee' | 'custom';

export interface SchemeWeapon {
  enabled: boolean;
  ammo: number | 'infinite';
  delay: number;
  crateWeight: number;
}

export interface SchemeDef {
  id: SchemePresetId;
  startingHp: 25 | 50 | 100 | 150 | 200;
  insectsPerTeam: 1 | 2 | 3 | 4;
  winsRequired: 1 | 2 | 3;
  turnTimeSec: 20 | 30 | 45 | 60 | 90 | 120;
  retreatTimeSec: 0 | 2 | 3 | 5;
  roundTimeSec: 90 | 150 | 300 | 0;
  suddenDeath: SuddenDeathMode;
  levelMotion: 'on' | 'off';
  biome: BiomeChoice;
  wind: 'off' | 'soft' | 'strong' | 'gale';
  damagePct: 50 | 75 | 100 | 150 | 200;
  fallDamage: boolean;
  insectOrder: 'rotation' | 'pick';
  placement: 'fair-random' | 'manual';
  crates: 'none' | 'few' | 'normal' | 'many' | 'storm';
  crateWeights: { weapon: number; utility: number; health: number };
  crateHealth: 15 | 25 | 50;
  antlionPits: number;
  dummyPits: boolean;
  pitDelay: 0 | 1 | 2 | 'random';
  mushrooms: number;
  ammoBetweenRounds: 'reset' | 'accumulate';
  startingAmmo: 'scheme' | 'infinite' | 'one-each';
  fuseChoice: 'free' | 'fixed';
  onlineMode: 'classic' | 'deathmatch' | 'ffa';
  killTarget: 5 | 10 | 15;
  superWeapons: 'off' | 'crates-only' | 'team-special';
  arsenalPreset: SchemeArsenalPresetId;
  weapons: Record<SchemeWeaponId, SchemeWeapon>;
  killRepeat: boolean;
  hotSeatHandoffSec: 0 | 3 | 5;
}

const weaponDefaults: Record<SchemeWeaponId, SchemeWeapon> = {
  bazooka: { enabled: true, ammo: 'infinite', delay: 0, crateWeight: 10 },
  gall_grenade: { enabled: true, ammo: 'infinite', delay: 0, crateWeight: 8 },
  egg_sac: { enabled: true, ammo: 3, delay: 0, crateWeight: 8 },
  skip: { enabled: true, ammo: 'infinite', delay: 0, crateWeight: 0 },
  formic_spit: { enabled: true, ammo: 'infinite', delay: 0, crateWeight: 8 },
  hopper_kick: { enabled: true, ammo: 2, delay: 0, crateWeight: 8 },
  blast_cocoon: { enabled: true, ammo: 1, delay: 0, crateWeight: 5 },
  antlion_pit: { enabled: true, ammo: 2, delay: 0, crateWeight: 4 },
  insecticide: { enabled: true, ammo: 2, delay: 0, crateWeight: 5 },
  flamethrower: { enabled: true, ammo: 3, delay: 1, crateWeight: 4 },
  wings: { enabled: true, ammo: 2, delay: 0, crateWeight: 7 },
  silk_line: { enabled: true, ammo: 2, delay: 0, crateWeight: 0 },
};

export const DEFAULT_SCHEME: SchemeDef = {
  id: 'classic', startingHp: 100, insectsPerTeam: 2, winsRequired: 2, turnTimeSec: 45,
  retreatTimeSec: 3, roundTimeSec: 150, suddenDeath: 'atmosphere', levelMotion: 'on', biome: 'auto', wind: 'soft', damagePct: 100, fallDamage: true,
  insectOrder: 'rotation', placement: 'fair-random', crates: 'normal', crateWeights: { weapon: 60, utility: 25, health: 15 },
  crateHealth: 25, antlionPits: 3, dummyPits: false, pitDelay: 1, mushrooms: 2,
  ammoBetweenRounds: 'reset', startingAmmo: 'scheme', fuseChoice: 'free', onlineMode: 'classic', killTarget: 10, superWeapons: 'crates-only', arsenalPreset: 'classic',
  weapons: structuredClone(weaponDefaults), killRepeat: true, hotSeatHandoffSec: 3,
};

const PRESETS: Record<Exclude<SchemePresetId, 'custom'>, SchemeDef> = {
  classic: structuredClone(DEFAULT_SCHEME),
  'acorn-only': {
    ...structuredClone(DEFAULT_SCHEME), id: 'acorn-only', arsenalPreset: 'acorn-only',
    weapons: Object.fromEntries(Object.entries(weaponDefaults).map(([id, weapon]) => [id, {
      ...weapon, enabled: id === 'bazooka' || id === 'skip', crateWeight: id === 'bazooka' ? 100 : 0,
    }])) as Record<SchemeWeaponId, SchemeWeapon>,
  },
  melee: {
    ...structuredClone(DEFAULT_SCHEME), id: 'melee', arsenalPreset: 'melee',
    weapons: Object.fromEntries(Object.entries(weaponDefaults).map(([id, weapon]) => [id, {
      ...weapon, enabled: id === 'hopper_kick' || id === 'skip' || id === 'formic_spit', crateWeight: id === 'hopper_kick' ? 70 : id === 'formic_spit' ? 30 : 0,
    }])) as Record<SchemeWeaponId, SchemeWeapon>,
  },
  ultraviolento: {
    ...structuredClone(DEFAULT_SCHEME), id: 'ultraviolento', startingAmmo: 'infinite', damagePct: 150,
    wind: 'strong', crates: 'storm', superWeapons: 'team-special', turnTimeSec: 30, retreatTimeSec: 3, killRepeat: true,
    weapons: Object.fromEntries(Object.entries(weaponDefaults).map(([id, weapon]) => [id, { ...weapon, enabled: true }])) as Record<SchemeWeaponId, SchemeWeapon>,
  },
  ajedrecista: {
    ...structuredClone(DEFAULT_SCHEME), id: 'ajedrecista', turnTimeSec: 120, retreatTimeSec: 5, wind: 'off', damagePct: 75,
    crates: 'few', crateWeights: { ...DEFAULT_SCHEME.crateWeights, weapon: 0 }, fuseChoice: 'free',
    weapons: Object.fromEntries(Object.entries(weaponDefaults).map(([id, weapon]) => {
      const ammo: Record<string, number | 'infinite'> = { bazooka: 3, gall_grenade: 2, formic_spit: 3, antlion_pit: 1, wings: 1, silk_line: 1, skip: 'infinite' };
      return [id, { ...weapon, enabled: id in ammo, ammo: ammo[id] ?? weapon.ammo }];
    })) as Record<SchemeWeaponId, SchemeWeapon>,
  },
  'armas-limitadas': {
    ...structuredClone(DEFAULT_SCHEME), id: 'armas-limitadas', startingAmmo: 'one-each', crates: 'normal',
    crateWeights: { ...DEFAULT_SCHEME.crateWeights, weapon: 75 },
    weapons: Object.fromEntries(Object.entries(weaponDefaults).map(([id, weapon]) => [id, { ...weapon, enabled: true }])) as Record<SchemeWeaponId, SchemeWeapon>,
  },
  relampago: {
    ...structuredClone(DEFAULT_SCHEME), id: 'relampago', insectsPerTeam: 1, startingHp: 50, turnTimeSec: 20,
    retreatTimeSec: 2, roundTimeSec: 90, winsRequired: 1, crates: 'many',
  },
};

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function choice<T>(value: unknown, values: readonly T[], fallback: T): T {
  return values.includes(value as T) ? value as T : fallback;
}
function integer(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function sanitizeScheme(value: unknown): SchemeDef {
  const data = record(value);
  const crateWeights = record(data.crateWeights);
  const weaponData = record(data.weapons);
  const weapons = { ...structuredClone(weaponDefaults) };
  for (const id of Object.keys(weaponDefaults) as SchemeWeaponId[]) {
    const item = record(weaponData[id]);
    const fallback = weaponDefaults[id];
    weapons[id] = {
      enabled: typeof item.enabled === 'boolean' ? item.enabled : fallback.enabled,
      ammo: item.ammo === 'infinite' ? 'infinite' : typeof item.ammo === 'number' && Number.isInteger(item.ammo) ? integer(item.ammo, 0, 99, 0) : fallback.ammo,
      delay: integer(item.delay, 0, 5, fallback.delay),
      crateWeight: integer(item.crateWeight, 0, 100, fallback.crateWeight),
    };
  }
  const preset = choice(data.id, ['classic', 'acorn-only', 'melee', 'ultraviolento', 'ajedrecista', 'armas-limitadas', 'relampago', 'custom'] as const, 'classic');
  return {
    id: preset,
    startingHp: choice(data.startingHp, [25, 50, 100, 150, 200] as const, DEFAULT_SCHEME.startingHp),
    insectsPerTeam: choice(data.insectsPerTeam, [1, 2, 3, 4] as const, DEFAULT_SCHEME.insectsPerTeam),
    winsRequired: choice(data.winsRequired, [1, 2, 3] as const, DEFAULT_SCHEME.winsRequired),
    turnTimeSec: choice(data.turnTimeSec, [20, 30, 45, 60, 90, 120] as const, DEFAULT_SCHEME.turnTimeSec),
    retreatTimeSec: choice(data.retreatTimeSec, [0, 2, 3, 5] as const, DEFAULT_SCHEME.retreatTimeSec),
    roundTimeSec: choice(data.roundTimeSec, [90, 150, 300, 0] as const, DEFAULT_SCHEME.roundTimeSec),
    suddenDeath: choice(data.suddenDeath, ['atmosphere', 'oneHp', 'plague', 'off'] as const, DEFAULT_SCHEME.suddenDeath),
    levelMotion: choice(data.levelMotion, ['on', 'off'] as const, DEFAULT_SCHEME.levelMotion),
    biome: choice(data.biome, BIOME_CHOICES, DEFAULT_SCHEME.biome),
    wind: choice(data.wind, ['off', 'soft', 'strong', 'gale'] as const, DEFAULT_SCHEME.wind),
    damagePct: choice(data.damagePct, [50, 75, 100, 150, 200] as const, DEFAULT_SCHEME.damagePct),
    fallDamage: typeof data.fallDamage === 'boolean' ? data.fallDamage : DEFAULT_SCHEME.fallDamage,
    insectOrder: choice(data.insectOrder, ['rotation', 'pick'] as const, DEFAULT_SCHEME.insectOrder),
    placement: choice(data.placement, ['fair-random', 'manual'] as const, DEFAULT_SCHEME.placement),
    crates: choice(data.crates, ['none', 'few', 'normal', 'many', 'storm'] as const, DEFAULT_SCHEME.crates),
    crateWeights: {
      weapon: integer(crateWeights.weapon, 0, 100, DEFAULT_SCHEME.crateWeights.weapon),
      utility: integer(crateWeights.utility, 0, 100, DEFAULT_SCHEME.crateWeights.utility),
      health: integer(crateWeights.health, 0, 100, DEFAULT_SCHEME.crateWeights.health),
    },
    crateHealth: choice(data.crateHealth, [15, 25, 50] as const, DEFAULT_SCHEME.crateHealth),
    antlionPits: integer(data.antlionPits, 0, 8, DEFAULT_SCHEME.antlionPits),
    dummyPits: typeof data.dummyPits === 'boolean' ? data.dummyPits : DEFAULT_SCHEME.dummyPits,
    pitDelay: choice(data.pitDelay, [0, 1, 2, 'random'] as const, DEFAULT_SCHEME.pitDelay),
    mushrooms: integer(data.mushrooms, 0, 6, DEFAULT_SCHEME.mushrooms),
    ammoBetweenRounds: choice(data.ammoBetweenRounds, ['reset', 'accumulate'] as const, DEFAULT_SCHEME.ammoBetweenRounds),
    startingAmmo: choice(data.startingAmmo, ['scheme', 'infinite', 'one-each'] as const, DEFAULT_SCHEME.startingAmmo),
    fuseChoice: choice(data.fuseChoice, ['free', 'fixed'] as const, DEFAULT_SCHEME.fuseChoice),
    onlineMode: choice(data.onlineMode, ['classic', 'deathmatch', 'ffa'] as const, DEFAULT_SCHEME.onlineMode),
    killTarget: choice(data.killTarget, [5, 10, 15] as const, DEFAULT_SCHEME.killTarget),
    superWeapons: choice(data.superWeapons, ['off', 'crates-only', 'team-special'] as const, DEFAULT_SCHEME.superWeapons),
    arsenalPreset: choice(data.arsenalPreset, ['classic', 'acorn-only', 'melee', 'custom'] as const, DEFAULT_SCHEME.arsenalPreset),
    weapons,
    killRepeat: typeof data.killRepeat === 'boolean' ? data.killRepeat : DEFAULT_SCHEME.killRepeat,
    hotSeatHandoffSec: choice(data.hotSeatHandoffSec, [0, 3, 5] as const, DEFAULT_SCHEME.hotSeatHandoffSec),
  };
}

export function applySchemePreset(id: Exclude<SchemePresetId, 'custom'>): SchemeDef {
  return sanitizeScheme(PRESETS[id]);
}

export function applySchemeToMatch<T extends { mode?: string; hp: number; turnTimeSec: number; winsRequired: number; matchTimeSec: number; wind?: 'off' | 'soft' | 'strong' | 'gale'; teams: { insects: number }[] }>(match: T, scheme: SchemeDef): T {
  match.hp = scheme.startingHp;
  match.turnTimeSec = scheme.turnTimeSec;
  match.winsRequired = scheme.winsRequired;
  match.matchTimeSec = match.mode === 'deathmatch' && scheme.roundTimeSec < 150 ? 150 : scheme.roundTimeSec;
  match.wind = scheme.wind;
  match.teams.forEach((team) => { team.insects = scheme.insectsPerTeam; });
  return match;
}

export function loadScheme(value?: unknown): SchemeDef {
  try {
    const stored = value === undefined ? localStorage.getItem('killsect.scheme') : null;
    return sanitizeScheme(value ?? JSON.parse(stored ?? 'null'));
  } catch { return sanitizeScheme(null); }
}

export function saveScheme(scheme: SchemeDef): void {
  try { localStorage.setItem('killsect.scheme', JSON.stringify(sanitizeScheme(scheme))); }
  catch { /* Storage may be unavailable. */ }
}