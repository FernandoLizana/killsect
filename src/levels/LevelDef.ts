import type { ArtKey } from '../assets/art';
import type { PlanetPreset } from '../config/matchConfig';
import type { Vec2 } from '../weapons/types';
import type { PlanetShape } from '../terrain/shapes';
import type { FlatLandDef, FlatWorldBounds } from '../terrain/flat';

export interface LevelPlanetDef {
  offset: Vec2;
  preset: PlanetPreset;
  seedOffset: number;
  gravityStrength?: number;
  caveDensity?: number;
  cavePocket?: number;
  radiusScale?: number;
  shape?: PlanetShape;
}

export type LevelHazardDef =
  | { type: 'gravity-well'; offset: Vec2; radius: number; gravityStrength: number; softening: number; killRadius: number }
  | { type: 'boundary-ring'; radius: number };

export type LevelMotionDef = { startTurn: number; every: number } & (
  | { kind: 'rising-liquid'; liquid: 'water' | 'acid'; step: number; max: number }
  | { kind: 'drift'; planetIndex: number; path: Vec2[] }
  | { kind: 'bend'; amplitude: number; wavelength: number; stepPhase: number; maxSteps: number }
);

export interface LevelDef {
  id: string;
  biome?: string;
  nameKey: string;
  descriptionKey: string;
  planets: LevelPlanetDef[];
  gravity?: { kind: 'planets' } | { kind: 'flat'; strength: number };
  bounds?: FlatWorldBounds;
  waterLevel?: number;
  terrain?: FlatLandDef[];
  motion?: LevelMotionDef[];
  spawnRules: { minSeparation: number; spreadTeams: boolean };
  cameraFrame: { padding: number };
  worldHalf?: number;
  hazards?: LevelHazardDef[];
  backgroundArtKey?: ArtKey;
}