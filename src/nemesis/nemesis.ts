import type { MatchConfig, TeamController } from '../config/matchConfig';
import type { SpeciesId } from '../game/species';
import type { TeamProfile } from '../profile/playerProfile';
import type { TextKey } from '../i18n';

export type NemesisId = 'carnicero' | 'avispa';
export type NemesisWeaponCategory = 'grenades' | 'launchers' | 'melee' | 'other';
export type NemesisAdaptation = 'grenades' | 'launchers' | 'melee' | null;
export interface NemesisRecord {
  encounters: number;
  wins: number;
  losses: number;
  lastBeatenWith: NemesisWeaponCategory | null;
  lastOutcome?: 'playerWon' | 'nemesisWon';
  unlocked: boolean;
}
export interface NemesisMemory { v: 1; rivals: { carnicero: NemesisRecord; avispa: NemesisRecord } }
export interface NemesisMatch { id: NemesisId; adaptation: NemesisAdaptation }

export const NEMESIS_STORAGE_KEY = 'killsect.nemesis';

const defaultRecord = (unlocked: boolean): NemesisRecord => ({ encounters: 0, wins: 0, losses: 0, lastBeatenWith: null, unlocked });
export const defaultNemesisMemory: NemesisMemory = { v: 1, rivals: { carnicero: defaultRecord(true), avispa: defaultRecord(false) } };

export const nemesisDefinitions: Record<NemesisId, {
  nameKey: TextKey; insectNameKeys: TextKey[]; species: SpeciesId; color: number; profileColor: TeamProfile['color'];
  emblem: TeamProfile['emblem']; cpuLevel: 'soldado' | 'reina';
}> = {
  carnicero: {
    nameKey: 'nemesisCarnicero', insectNameKeys: ['nemesisCarniceroBug'], species: 'mantis', color: 0x81a84d,
    profileColor: 'lime', emblem: { icon: 'acorn', color: 'lime' }, cpuLevel: 'soldado',
  },
  avispa: {
    nameKey: 'nemesisAvispa', insectNameKeys: ['nemesisAvispaBug'], species: 'wasp', color: 0xf0b83a,
    profileColor: 'amber', emblem: { icon: 'sun', color: 'amber' }, cpuLevel: 'reina',
  },
};

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function counter(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? Math.min(value, 1_000_000) : 0;
}

function cleanRival(value: unknown, fallback: NemesisRecord): NemesisRecord {
  const data = record(value);
  const category = data.lastBeatenWith;
  return {
    encounters: counter(data.encounters), wins: counter(data.wins), losses: counter(data.losses),
    lastBeatenWith: category === 'grenades' || category === 'launchers' || category === 'melee' || category === 'other' ? category : null,
    ...(data.lastOutcome === 'playerWon' || data.lastOutcome === 'nemesisWon' ? { lastOutcome: data.lastOutcome } : {}),
    unlocked: typeof data.unlocked === 'boolean' ? data.unlocked : fallback.unlocked,
  };
}

export function sanitizeNemesisMemory(value: unknown): NemesisMemory {
  const data = record(value);
  if (data.v !== 1) return structuredClone(defaultNemesisMemory);
  const rivals = record(data.rivals);
  return {
    v: 1,
    rivals: {
      carnicero: cleanRival(rivals.carnicero, defaultNemesisMemory.rivals.carnicero),
      avispa: cleanRival(rivals.avispa, defaultNemesisMemory.rivals.avispa),
    },
  };
}

export function loadNemesisMemory(): NemesisMemory {
  try {
    if (typeof localStorage === 'undefined') return structuredClone(defaultNemesisMemory);
    return sanitizeNemesisMemory(JSON.parse(localStorage.getItem(NEMESIS_STORAGE_KEY) ?? 'null'));
  } catch {
    return structuredClone(defaultNemesisMemory);
  }
}

export function saveNemesisMemory(memory: NemesisMemory): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(NEMESIS_STORAGE_KEY, JSON.stringify(sanitizeNemesisMemory(memory)));
  } catch { /* Storage may be unavailable. */ }
}

export function recordNemesisResult(id: NemesisId, playerWon: boolean | null, lastBeatenWith: NemesisWeaponCategory | null): void {
  const memory = loadNemesisMemory();
  const rival = memory.rivals[id];
  rival.encounters = counter(rival.encounters + 1);
  if (playerWon === true) rival.losses = counter(rival.losses + 1);
  else if (playerWon === false) rival.wins = counter(rival.wins + 1);
  if (playerWon === true) rival.lastBeatenWith = lastBeatenWith;
  if (playerWon !== null) rival.lastOutcome = playerWon ? 'playerWon' : 'nemesisWon';
  saveNemesisMemory(memory);
}

export function adaptationFor(category: NemesisWeaponCategory | null): NemesisAdaptation {
  return category === 'grenades' || category === 'launchers' || category === 'melee' ? category : null;
}

export function createNemesisMatch(base: MatchConfig, id: NemesisId, translatedName: string): MatchConfig {
  const definition = nemesisDefinitions[id];
  const match = structuredClone(base);
  const player = match.teams[0] ?? { name: 'Luna', color: 0x88db89, insects: 1, species: 'beetle' as const };
  const memory = loadNemesisMemory().rivals[id];
  match.mode = 'classic';
  match.levelId = 'medium';
  match.planetPreset = 'medium';
  match.playlist = false;
  match.scheme.insectsPerTeam = 1;
  match.teams = [
    { ...player, insects: 1, controller: 'human' as TeamController },
    { name: translatedName, color: definition.color, insects: 1, species: definition.species, controller: 'cpu', cpuLevel: definition.cpuLevel },
  ];
  match.nemesis = { id, adaptation: adaptationFor(memory.lastBeatenWith) };
  return match;
}

export function sanitizeNemesisMatch(value: unknown): NemesisMatch | undefined {
  const data = record(value);
  if (data.id !== 'carnicero' && data.id !== 'avispa') return undefined;
  const adaptation = data.adaptation === 'grenades' || data.adaptation === 'launchers' || data.adaptation === 'melee' ? data.adaptation : null;
  return { id: data.id, adaptation };
}

export function nemesisProfile(id: NemesisId, fallback: TeamProfile, languageName: string, insectNames: string[]): TeamProfile {
  const definition = nemesisDefinitions[id];
  return {
    ...fallback, name: languageName, species: definition.species, color: definition.profileColor,
    insectNames: Array.from({ length: 4 }, (_, index) => insectNames[index] ?? ''),
    emblem: definition.emblem, faction: undefined,
  };
}