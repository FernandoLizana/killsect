import type { ArtKey } from '../assets/art';
import type { PlanetPreset } from '../config/matchConfig';
import type { Vec2 } from '../weapons/types';
import type { PlanetShape } from '../terrain/shapes';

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

export interface LevelDef {
  id: string;
  nameKey: string;
  descriptionKey: string;
  planets: LevelPlanetDef[];
  spawnRules: { minSeparation: number; spreadTeams: boolean };
  cameraFrame: { padding: number };
  worldHalf?: number;
  hazards?: LevelHazardDef[];
  backgroundArtKey?: ArtKey;
}