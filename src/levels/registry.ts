import type { LevelDef } from './LevelDef';
import { matchRandom } from '../game/Random';

export const LEGACY_LEVEL_IDS = ['small', 'medium', 'large'] as const;
export const FEATURED_LEVEL_IDS = [
  'pebble-duel', 'twin-moons', 'binary-orbit', 'archipelago',
  'hollow-world', 'gas-giant-edge', 'asteroid-belt', 'gravity-well',
  'grand-moss', 'long-island', 'peanut', 'clover', 'crescent', 'egg-pair',
] as const;

const legacyLevel = (id: typeof LEGACY_LEVEL_IDS[number]): LevelDef => ({
  id, nameKey: id === 'small' ? 'small' : id === 'medium' ? 'medium' : 'large',
  descriptionKey: `levelLegacy${id[0].toUpperCase()}${id.slice(1)}`,
  planets: [{ offset: { x: 0, y: 0 }, preset: id, seedOffset: 0 }],
  spawnRules: { minSeparation: 150, spreadTeams: false }, cameraFrame: { padding: 120 },
  backgroundArtKey: id === 'small' ? 'bg-pebble' : id === 'large' ? 'bg-dust-giant' : 'bg-moss-moon',
});

export const levelDefs: readonly LevelDef[] = [
  ...LEGACY_LEVEL_IDS.map(legacyLevel),
  {
    id: 'pebble-duel', nameKey: 'levelPebbleDuel', descriptionKey: 'levelPebbleDuelDesc',
    planets: [{ offset: { x: 0, y: 0 }, preset: 'small', seedOffset: 0, gravityStrength: 1350 }],
    spawnRules: { minSeparation: 180, spreadTeams: false }, cameraFrame: { padding: 150 }, backgroundArtKey: 'bg-pebble',
  },
  {
    id: 'twin-moons', nameKey: 'levelTwinMoons', descriptionKey: 'levelTwinMoonsDesc',
    planets: [
      { offset: { x: -430, y: 0 }, preset: 'medium', seedOffset: 0 },
      { offset: { x: 430, y: 0 }, preset: 'medium', seedOffset: 101 },
    ],
    spawnRules: { minSeparation: 240, spreadTeams: true }, cameraFrame: { padding: 180 }, backgroundArtKey: 'bg-moss-moon',
  },
  {
    id: 'binary-orbit', nameKey: 'levelBinaryOrbit', descriptionKey: 'levelBinaryOrbitDesc',
    planets: [
      { offset: { x: -510, y: 0 }, preset: 'large', seedOffset: 0, gravityStrength: 320 },
      { offset: { x: 430, y: 0 }, preset: 'small', seedOffset: 211, gravityStrength: 1500, radiusScale: 0.45 },
    ],
    spawnRules: { minSeparation: 260, spreadTeams: true }, cameraFrame: { padding: 220 }, backgroundArtKey: 'bg-dust-giant',
  },
  {
    id: 'archipelago', nameKey: 'levelArchipelago', descriptionKey: 'levelArchipelagoDesc',
    planets: [
      { offset: { x: 0, y: -480 }, preset: 'small', seedOffset: 0 },
      { offset: { x: 480, y: 0 }, preset: 'small', seedOffset: 307 },
      { offset: { x: 0, y: 480 }, preset: 'small', seedOffset: 401 },
      { offset: { x: -480, y: 0 }, preset: 'small', seedOffset: 503 },
    ],
    spawnRules: { minSeparation: 180, spreadTeams: true }, cameraFrame: { padding: 190 }, backgroundArtKey: 'bg-frost-rock',
  },
  {
    id: 'hollow-world', nameKey: 'levelHollowWorld', descriptionKey: 'levelHollowWorldDesc',
    planets: [{ offset: { x: 0, y: 0 }, preset: 'large', seedOffset: 0, caveDensity: 0.49 }],
    spawnRules: { minSeparation: 230, spreadTeams: false }, cameraFrame: { padding: 170 }, backgroundArtKey: 'bg-frost-rock',
  },
  {
    id: 'gas-giant-edge', nameKey: 'levelGasGiantEdge', descriptionKey: 'levelGasGiantEdgeDesc',
    planets: [
      { offset: { x: -570, y: 0 }, preset: 'large', seedOffset: 0, gravityStrength: 400, radiusScale: 1.15 },
      { offset: { x: 570, y: 0 }, preset: 'small', seedOffset: 601, gravityStrength: 1000, radiusScale: 0.65 },
    ],
    spawnRules: { minSeparation: 260, spreadTeams: true }, cameraFrame: { padding: 240 },
    hazards: [{ type: 'boundary-ring', radius: 1500 }], backgroundArtKey: 'bg-dust-giant',
  },
  {
    id: 'asteroid-belt', nameKey: 'levelAsteroidBelt', descriptionKey: 'levelAsteroidBeltDesc',
    planets: [
      { offset: { x: 0, y: 0 }, preset: 'medium', seedOffset: 0, gravityStrength: 450 },
      { offset: { x: -470, y: -180 }, preset: 'small', seedOffset: 701, gravityStrength: 260, radiusScale: 0.28 },
      { offset: { x: 450, y: -210 }, preset: 'small', seedOffset: 809, gravityStrength: 280, radiusScale: 0.3 },
      { offset: { x: 40, y: 490 }, preset: 'small', seedOffset: 907, gravityStrength: 250, radiusScale: 0.26 },
    ],
    spawnRules: { minSeparation: 180, spreadTeams: true }, cameraFrame: { padding: 220 }, backgroundArtKey: 'bg-frost-rock',
  },
  {
    id: 'gravity-well', nameKey: 'levelGravityWell', descriptionKey: 'levelGravityWellDesc',
    planets: [
      { offset: { x: 0, y: 0 }, preset: 'large', seedOffset: 0, gravityStrength: 1150, caveDensity: 0.55 },
      { offset: { x: -710, y: 170 }, preset: 'small', seedOffset: 1009, gravityStrength: 390, radiusScale: 0.7 },
      { offset: { x: 710, y: 170 }, preset: 'small', seedOffset: 1103, gravityStrength: 390, radiusScale: 0.7 },
    ],
    spawnRules: { minSeparation: 260, spreadTeams: true }, cameraFrame: { padding: 250 },
    hazards: [{ type: 'gravity-well', offset: { x: 0, y: -600 }, radius: 70, gravityStrength: 1250, softening: 90, killRadius: 42 }],
    backgroundArtKey: 'bg-dust-giant',
  },
  {
    id: 'grand-moss', nameKey: 'levelGrandMoss', descriptionKey: 'levelGrandMossDesc',
    planets: [{ offset: { x: 0, y: 0 }, preset: 'large', seedOffset: 0, caveDensity: 0.6, radiusScale: 1.9 }],
    spawnRules: { minSeparation: 220, spreadTeams: true }, cameraFrame: { padding: 260 }, worldHalf: 2600, backgroundArtKey: 'bg-dust-giant',
  },
  {
    id: 'long-island', nameKey: 'levelLongIsland', descriptionKey: 'levelLongIslandDesc',
    planets: [{ offset: { x: 0, y: 0 }, preset: 'medium', seedOffset: 0, radiusScale: 0.75, shape: { kind: 'capsule', length: 1500, rotation: 0 } }],
    spawnRules: { minSeparation: 220, spreadTeams: true }, cameraFrame: { padding: 230 }, worldHalf: 2400, backgroundArtKey: 'bg-moss-moon',
  },
  {
    id: 'peanut', nameKey: 'levelPeanut', descriptionKey: 'levelPeanutDesc',
    planets: [{ offset: { x: 0, y: 0 }, preset: 'large', seedOffset: 0, radiusScale: 1.5, shape: { kind: 'lobed', lobes: 2, depth: 0.33 } }],
    spawnRules: { minSeparation: 240, spreadTeams: true }, cameraFrame: { padding: 260 }, worldHalf: 2500, backgroundArtKey: 'bg-dust-giant',
  },
  {
    id: 'clover', nameKey: 'levelClover', descriptionKey: 'levelCloverDesc',
    planets: [{ offset: { x: 0, y: 0 }, preset: 'medium', seedOffset: 0, radiusScale: 1.6, cavePocket: 0.18, shape: { kind: 'lobed', lobes: 4, depth: 0.22 } }],
    spawnRules: { minSeparation: 220, spreadTeams: true }, cameraFrame: { padding: 250 }, worldHalf: 2500, backgroundArtKey: 'bg-moss-moon',
  },
  {
    id: 'crescent', nameKey: 'levelCrescent', descriptionKey: 'levelCrescentDesc',
    planets: [{ offset: { x: 0, y: 0 }, preset: 'large', seedOffset: 0, radiusScale: 1.4, shape: { kind: 'bitten', angle: -Math.PI / 2, radius: 0.8, depth: 0.75 } }],
    spawnRules: { minSeparation: 240, spreadTeams: true }, cameraFrame: { padding: 250 }, worldHalf: 2400, backgroundArtKey: 'bg-dust-giant',
  },
  {
    id: 'egg-pair', nameKey: 'levelEggPair', descriptionKey: 'levelEggPairDesc',
    planets: [
      { offset: { x: -620, y: 0 }, preset: 'medium', seedOffset: 0, shape: { kind: 'ellipse', aspect: 1.6, rotation: Math.PI / 6 } },
      { offset: { x: 620, y: 0 }, preset: 'small', seedOffset: 1301, shape: { kind: 'ellipse', aspect: 1.5, rotation: -40 * Math.PI / 180 } },
    ],
    spawnRules: { minSeparation: 240, spreadTeams: true }, cameraFrame: { padding: 240 }, worldHalf: 2600, backgroundArtKey: 'bg-moss-moon',
  },
];

const levelsById = new Map(levelDefs.map((level) => [level.id, level]));

export function getLevelDef(id: string | undefined): LevelDef {
  return levelsById.get(id ?? '') ?? levelsById.get('medium')!;
}

export function isLevelId(id: string): boolean { return levelsById.has(id); }

export function playlistLevelId(seed: number, roundIndex: number, firstLevelId: string): string {
  const order: string[] = [...FEATURED_LEVEL_IDS];
  if (isLevelId(firstLevelId) && !order.includes(firstLevelId)) order.push(firstLevelId);
  const random = matchRandom(seed, 0, 83);
  for (let index = order.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [order[index], order[other]] = [order[other]!, order[index]!];
  }
  const firstIndex = order.indexOf(firstLevelId);
  if (firstIndex > 0) order.unshift(...order.splice(firstIndex));
  const index = ((roundIndex - 1) % order.length + order.length) % order.length;
  return order[index] ?? FEATURED_LEVEL_IDS[0];
}