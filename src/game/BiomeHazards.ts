import { matchRandom } from './Random';
import type { TerrainWorld } from '../terrain/TerrainWorld';
import type { BiomeId } from '../fx/biomeIds';
import type { Vec2 } from '../weapons/types';

export interface BiomeHazardState {
  kind: 'vent' | 'spark';
  planetIndex: number;
  pos: Vec2;
  radius: number;
  phaseMs: number;
  damageCooldownMs: number;
  occupiedActorId: string | null;
  announced: boolean;
}

type ProtectedActor = { id: string; position: Vec2; spawnShield: boolean };

export function createBiomeHazards(
  biomeId: BiomeId,
  roundSeed: number,
  terrain: TerrainWorld,
  actors: readonly ProtectedActor[],
  protectedObjects: readonly Vec2[],
): BiomeHazardState[] {
  const kind = biomeId === 'volcan-hormiguero' ? 'vent' : biomeId === 'chatarreria' ? 'spark' : null;
  if (!kind) return [];

  const random = matchRandom(roundSeed, 0, 0x48415a);
  const samples = terrain.surfaceSamples(720, random() * Math.PI * 2);
  if (!samples.length) return [];
  const start = Math.floor(random() * samples.length);
  for (let attempt = 0; attempt < samples.length; attempt++) {
    const sample = samples[(start + attempt) % samples.length];
    if (!sample) continue;
    const planet = terrain.planets[sample.planetIndex];
    if (!planet || !planet.isSolid(sample.point)) continue;
    const corePoint = planet.closestCorePoint(sample.point);
    if (Math.hypot(sample.point.x - corePoint.x, sample.point.y - corePoint.y) < planet.coreRadius + 48) continue;
    if (actors.some((actor) => Math.hypot(sample.point.x - actor.position.x, sample.point.y - actor.position.y) < 180)) continue;
    if (protectedObjects.some((pos) => Math.hypot(sample.point.x - pos.x, sample.point.y - pos.y) < 100)) continue;
    return [{
      kind,
      planetIndex: sample.planetIndex,
      pos: { ...sample.point },
      radius: kind === 'vent' ? 30 : 28,
      phaseMs: random() * 4200,
      damageCooldownMs: 0,
      occupiedActorId: null,
      announced: false,
    }];
  }
  return [];
}