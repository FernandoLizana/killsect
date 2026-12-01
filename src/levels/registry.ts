import type { LevelDef } from './LevelDef';
import { matchRandom } from '../game/Random';

export const LEGACY_LEVEL_IDS = ['small', 'medium', 'large'] as const;
export const FEATURED_LEVEL_IDS = [
  'pebble-duel', 'twin-moons', 'binary-orbit', 'archipelago',
  'hollow-world', 'gas-giant-edge', 'asteroid-belt', 'gravity-well',
  'grand-moss', 'long-island', 'peanut', 'clover', 'crescent', 'egg-pair',
  'prado-plano', 'islas-flotantes', 'cavernas',
  'marea-creciente', 'lunas-errantes', 'nucleo-acido',
  'colmena-helada', 'desierto-vidrio', 'cueva-fungica', 'volcan-hormiguero',
  'estanque-hundido', 'huerto-frutal', 'prado-nocturno', 'hojarasca-otonal',
  'geoda-cristal', 'invernadero', 'chatarreria', 'islas-tormenta',
] as const;

const legacyLevel = (id: typeof LEGACY_LEVEL_IDS[number]): LevelDef => ({
  id, nameKey: id === 'small' ? 'levelBasicSmall' : id === 'medium' ? 'levelBasicMedium' : 'levelBasicLarge',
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
  {
    id: 'prado-plano', nameKey: 'levelFlatMeadow', descriptionKey: 'levelFlatMeadowDesc', planets: [],
    gravity: { kind: 'flat', strength: 950 }, bounds: { width: 3600, height: 1600 }, waterLevel: 1480,
    terrain: [{ kind: 'ground', from: 0, to: 3600, base: 910, hills: 110, roughness: 8 }],
    spawnRules: { minSeparation: 150, spreadTeams: true }, cameraFrame: { padding: 100 }, backgroundArtKey: 'bg-moss-moon',
  },
  {
    id: 'islas-flotantes', nameKey: 'levelFloatingIsles', descriptionKey: 'levelFloatingIslesDesc', planets: [],
    gravity: { kind: 'flat', strength: 950 }, bounds: { width: 4000, height: 1800 }, waterLevel: 1630,
    terrain: [
      { kind: 'island', x: 420, y: 920, width: 660, thickness: 250 },
      { kind: 'island', x: 1190, y: 660, width: 650, thickness: 210 },
      { kind: 'island', x: 2030, y: 1040, width: 860, thickness: 300 },
      { kind: 'island', x: 2850, y: 730, width: 650, thickness: 230 },
      { kind: 'island', x: 3620, y: 940, width: 650, thickness: 240 },
    ],
    spawnRules: { minSeparation: 120, spreadTeams: true }, cameraFrame: { padding: 100 }, backgroundArtKey: 'bg-pebble',
  },
  {
    id: 'cavernas', nameKey: 'levelCaverns', descriptionKey: 'levelCavernsDesc', planets: [],
    gravity: { kind: 'flat', strength: 950 }, bounds: { width: 3200, height: 1800 }, waterLevel: 1650,
    terrain: [
      { kind: 'ground', from: 0, to: 3200, base: 670, hills: 65, roughness: 7 },
      { kind: 'island', x: 1600, y: 400, width: 1100, thickness: 150 },
      { kind: 'cave', x: 430, y: 1140, rx: 260, ry: 210 },
      { kind: 'cave', x: 1130, y: 1290, rx: 300, ry: 240 },
      { kind: 'cave', x: 1980, y: 1130, rx: 330, ry: 220 },
      { kind: 'cave', x: 2750, y: 1320, rx: 280, ry: 220 },
    ],
    spawnRules: { minSeparation: 150, spreadTeams: true }, cameraFrame: { padding: 100 }, backgroundArtKey: 'bg-frost-rock',
  },
  {
    id: 'marea-creciente', nameKey: 'levelRisingTide', descriptionKey: 'levelRisingTideDesc', planets: [],
    gravity: { kind: 'flat', strength: 950 }, bounds: { width: 3600, height: 1600 }, waterLevel: 1450,
    terrain: [
      { kind: 'ground', from: 0, to: 700, base: 1040, hills: 15, roughness: 3 },
      { kind: 'ground', from: 700, to: 1400, base: 910, hills: 15, roughness: 3 },
      { kind: 'ground', from: 1400, to: 2200, base: 770, hills: 15, roughness: 3 },
      { kind: 'ground', from: 2200, to: 2900, base: 910, hills: 15, roughness: 3 },
      { kind: 'ground', from: 2900, to: 3600, base: 1040, hills: 15, roughness: 3 },
      { kind: 'island', x: 900, y: 620, width: 380, thickness: 100 },
      { kind: 'island', x: 2700, y: 620, width: 380, thickness: 100 },
    ],
    motion: [{ kind: 'rising-liquid', liquid: 'water', startTurn: 4, every: 2, step: 80, max: 900 }],
    spawnRules: { minSeparation: 150, spreadTeams: true }, cameraFrame: { padding: 100 }, backgroundArtKey: 'bg-pebble',
  },
  {
    id: 'lunas-errantes', nameKey: 'levelWanderingMoons', descriptionKey: 'levelWanderingMoonsDesc',
    planets: [
      { offset: { x: 0, y: 0 }, preset: 'medium', seedOffset: 0 },
      { offset: { x: -850, y: -160 }, preset: 'small', seedOffset: 1901, radiusScale: 0.65 },
      { offset: { x: 850, y: 160 }, preset: 'small', seedOffset: 2003, radiusScale: 0.65 },
    ],
    motion: [
      { kind: 'drift', planetIndex: 1, startTurn: 2, every: 2, path: [{ x: 0, y: -90 }, { x: 100, y: -90 }, { x: 100, y: 0 }, { x: 0, y: 0 }] },
      { kind: 'drift', planetIndex: 2, startTurn: 2, every: 2, path: [{ x: 0, y: 90 }, { x: -100, y: 90 }, { x: -100, y: 0 }, { x: 0, y: 0 }] },
    ],
    spawnRules: { minSeparation: 200, spreadTeams: true }, cameraFrame: { padding: 280 }, worldHalf: 2400, backgroundArtKey: 'bg-frost-rock',
  },
  {
    id: 'nucleo-acido', nameKey: 'levelAcidCore', descriptionKey: 'levelAcidCoreDesc',
    planets: [{ offset: { x: 0, y: 0 }, preset: 'large', seedOffset: 0, radiusScale: 1.6, cavePocket: 0.2, shape: { kind: 'lobed', lobes: 3, depth: 0.24 } }],
    motion: [{ kind: 'rising-liquid', liquid: 'acid', startTurn: 3, every: 3, step: 110, max: 1500 }],
    spawnRules: { minSeparation: 220, spreadTeams: true }, cameraFrame: { padding: 260 }, worldHalf: 2500, backgroundArtKey: 'bg-dust-giant',
  },
  {
    id: 'colmena-helada', biome: 'colmena-helada', nameKey: 'biomeFrozenHive', descriptionKey: 'biomeFrozenHiveDesc',
    planets: [{ offset: { x: 0, y: 0 }, preset: 'large', seedOffset: 0, radiusScale: 1.5, shape: { kind: 'lobed', lobes: 3, depth: 0.24 } }],
    spawnRules: { minSeparation: 220, spreadTeams: true }, cameraFrame: { padding: 260 }, worldHalf: 2500, backgroundArtKey: 'bg-frost-rock',
  },
  {
    id: 'desierto-vidrio', biome: 'desierto-vidrio', nameKey: 'biomeGlassDesert', descriptionKey: 'biomeGlassDesertDesc', planets: [],
    gravity: { kind: 'flat', strength: 950 }, bounds: { width: 3600, height: 1600 }, waterLevel: 1500,
    terrain: [{ kind: 'ground', from: 0, to: 3600, base: 900, hills: 160, roughness: 4 }],
    spawnRules: { minSeparation: 150, spreadTeams: true }, cameraFrame: { padding: 100 }, backgroundArtKey: 'bg-dust-giant',
  },
  {
    id: 'cueva-fungica', biome: 'cueva-fungica', nameKey: 'biomeFungalCave', descriptionKey: 'biomeFungalCaveDesc', planets: [],
    gravity: { kind: 'flat', strength: 950 }, bounds: { width: 3200, height: 1800 }, waterLevel: 1650,
    terrain: [
      { kind: 'ground', from: 0, to: 3200, base: 670, hills: 65, roughness: 7 },
      { kind: 'island', x: 1600, y: 400, width: 1100, thickness: 150 },
      { kind: 'cave', x: 430, y: 1140, rx: 260, ry: 210 },
      { kind: 'cave', x: 1130, y: 1290, rx: 300, ry: 240 },
      { kind: 'cave', x: 1980, y: 1130, rx: 330, ry: 220 },
      { kind: 'cave', x: 2750, y: 1320, rx: 280, ry: 220 },
    ],
    spawnRules: { minSeparation: 150, spreadTeams: true }, cameraFrame: { padding: 100 }, backgroundArtKey: 'bg-moss-moon',
  },
  {
    id: 'volcan-hormiguero', biome: 'volcan-hormiguero', nameKey: 'biomeVolcanicNest', descriptionKey: 'biomeVolcanicNestDesc',
    planets: [{ offset: { x: 0, y: 0 }, preset: 'large', seedOffset: 0, radiusScale: 1.6, cavePocket: 0.2 }],
    motion: [{ kind: 'rising-liquid', liquid: 'acid', startTurn: 3, every: 3, step: 110, max: 1500 }],
    spawnRules: { minSeparation: 220, spreadTeams: true }, cameraFrame: { padding: 260 }, worldHalf: 2500, backgroundArtKey: 'bg-dust-giant',
  },
  {
    id: 'estanque-hundido', biome: 'estanque-hundido', nameKey: 'levelSunkenPond', descriptionKey: 'levelSunkenPondDesc', planets: [],
    gravity: { kind: 'flat', strength: 950 }, bounds: { width: 3800, height: 1900 }, waterLevel: 1620,
    terrain: [
      { kind: 'island', x: 360, y: 980, width: 580, thickness: 190 },
      { kind: 'island', x: 1050, y: 760, width: 620, thickness: 220 },
      { kind: 'island', x: 1830, y: 1040, width: 700, thickness: 240 },
      { kind: 'island', x: 2700, y: 800, width: 620, thickness: 210 },
      { kind: 'island', x: 3500, y: 1010, width: 600, thickness: 200 },
    ],
    motion: [{ kind: 'rising-liquid', liquid: 'water', startTurn: 3, every: 3, step: 75, max: 600 }],
    spawnRules: { minSeparation: 130, spreadTeams: true }, cameraFrame: { padding: 100 }, backgroundArtKey: 'bg-pebble',
  },
  {
    id: 'huerto-frutal', biome: 'huerto-frutal', nameKey: 'levelFruitOrchard', descriptionKey: 'levelFruitOrchardDesc',
    planets: [{ offset: { x: 0, y: 0 }, preset: 'large', seedOffset: 0, radiusScale: 1.42, shape: { kind: 'lobed', lobes: 2, depth: 0.3 } }],
    spawnRules: { minSeparation: 230, spreadTeams: true }, cameraFrame: { padding: 250 }, worldHalf: 2500, backgroundArtKey: 'bg-moss-moon',
  },
  {
    id: 'prado-nocturno', biome: 'prado-nocturno', nameKey: 'levelNightMeadow', descriptionKey: 'levelNightMeadowDesc', planets: [],
    gravity: { kind: 'flat', strength: 950 }, bounds: { width: 3600, height: 1700 }, waterLevel: 1540,
    terrain: [{ kind: 'ground', from: 0, to: 3600, base: 900, hills: 70, roughness: 7 }],
    motion: [{ kind: 'bend', startTurn: 3, every: 3, amplitude: 28, wavelength: 460, stepPhase: 0.32, maxSteps: 7 }],
    spawnRules: { minSeparation: 150, spreadTeams: true }, cameraFrame: { padding: 100 }, backgroundArtKey: 'bg-moss-moon',
  },
  {
    id: 'hojarasca-otonal', biome: 'hojarasca-otonal', nameKey: 'levelAutumnCapsule', descriptionKey: 'levelAutumnCapsuleDesc',
    planets: [{ offset: { x: 0, y: 0 }, preset: 'large', seedOffset: 0, radiusScale: 0.88, shape: { kind: 'capsule', length: 1700, rotation: 0 } }],
    spawnRules: { minSeparation: 220, spreadTeams: true }, cameraFrame: { padding: 240 }, worldHalf: 2500, backgroundArtKey: 'bg-moss-moon',
  },
  {
    id: 'geoda-cristal', biome: 'geoda-cristal', nameKey: 'levelCrystalGeode', descriptionKey: 'levelCrystalGeodeDesc',
    planets: [
      { offset: { x: 0, y: 0 }, preset: 'large', seedOffset: 0, radiusScale: 1.4, shape: { kind: 'bitten', angle: -Math.PI / 2, radius: 0.8, depth: 0.75 } },
      { offset: { x: -1100, y: -90 }, preset: 'small', seedOffset: 1301 },
      { offset: { x: 1100, y: 90 }, preset: 'small', seedOffset: 2203 },
    ],
    motion: [
      { kind: 'drift', planetIndex: 1, startTurn: 2, every: 2, path: [{ x: 0, y: -72 }, { x: 78, y: -72 }, { x: 78, y: 0 }, { x: 0, y: 0 }] },
      { kind: 'drift', planetIndex: 2, startTurn: 2, every: 2, path: [{ x: 0, y: 72 }, { x: -78, y: 72 }, { x: -78, y: 0 }, { x: 0, y: 0 }] },
    ],
    spawnRules: { minSeparation: 210, spreadTeams: true }, cameraFrame: { padding: 280 }, worldHalf: 2700, backgroundArtKey: 'bg-frost-rock',
  },
  {
    id: 'invernadero', biome: 'invernadero', nameKey: 'levelWildGreenhouse', descriptionKey: 'levelWildGreenhouseDesc', planets: [],
    gravity: { kind: 'flat', strength: 950 }, bounds: { width: 3800, height: 1900 }, waterLevel: 1590,
    terrain: [
      { kind: 'island', x: 320, y: 1100, width: 600, thickness: 200 },
      { kind: 'island', x: 980, y: 900, width: 650, thickness: 210 },
      { kind: 'island', x: 1700, y: 700, width: 720, thickness: 220 },
      { kind: 'island', x: 2500, y: 900, width: 690, thickness: 230 },
      { kind: 'island', x: 3380, y: 1080, width: 650, thickness: 210 },
    ],
    spawnRules: { minSeparation: 140, spreadTeams: true }, cameraFrame: { padding: 100 }, backgroundArtKey: 'bg-moss-moon',
  },
  {
    id: 'chatarreria', biome: 'chatarreria', nameKey: 'levelGardenScrapyard', descriptionKey: 'levelGardenScrapyardDesc',
    planets: [
      { offset: { x: -620, y: 0 }, preset: 'large', seedOffset: 0, shape: { kind: 'ellipse', aspect: 1.45, rotation: 0.12 } },
      { offset: { x: 620, y: 0 }, preset: 'medium', seedOffset: 1301, shape: { kind: 'bitten', angle: Math.PI / 2, radius: 0.72, depth: 0.58 } },
    ],
    spawnRules: { minSeparation: 230, spreadTeams: true }, cameraFrame: { padding: 270 }, worldHalf: 2700, backgroundArtKey: 'bg-dust-giant',
  },
  {
    id: 'islas-tormenta', biome: 'islas-tormenta', nameKey: 'levelStormIsles', descriptionKey: 'levelStormIslesDesc', planets: [],
    gravity: { kind: 'flat', strength: 950 }, bounds: { width: 4000, height: 2000 }, waterLevel: 1800,
    terrain: [
      { kind: 'island', x: 330, y: 1050, width: 560, thickness: 190 },
      { kind: 'island', x: 1030, y: 720, width: 610, thickness: 190 },
      { kind: 'island', x: 1750, y: 1120, width: 650, thickness: 210 },
      { kind: 'island', x: 2510, y: 800, width: 600, thickness: 180 },
      { kind: 'island', x: 3270, y: 1050, width: 680, thickness: 200 },
      { kind: 'island', x: 3870, y: 680, width: 520, thickness: 170 },
    ],
    spawnRules: { minSeparation: 145, spreadTeams: true }, cameraFrame: { padding: 100 }, backgroundArtKey: 'bg-dust-giant',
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