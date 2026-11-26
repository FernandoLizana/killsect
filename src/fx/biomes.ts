import type { LevelDef } from '../levels/LevelDef';
import { hd2d2Scenes, sceneForLevel, type Hd2d2Scene, type Hd2d2SceneId } from './hd2d2Scenes';

export type AmbientSoundId = 'bosque' | 'agua' | 'viento' | 'noche' | 'colmena' | 'lava' | 'goteo' | 'lluvia' | 'hojas' | 'cristal';
export type ParticleMode = 'fall' | 'rise' | 'drift' | 'twinkle' | 'wander';
export type ParticleSpec = {
  name: string;
  high: number;
  low: number;
  mode: ParticleMode;
  life: [number, number];
  speedY?: [number, number];
  speedX?: [number, number];
  windX?: [number, number];
  yRange?: [number, number];
  alpha?: [number, number];
};
export type FogBand = { y: number; height: number; speed: number; parallax: number };
export type FogSpec = { color: number; alpha: number; bands: FogBand[] };
export type RaySpec = { color: number; alpha: number; count: number; angle: number; spread: number; sway: number; origin: { x: number; y: number } };
export type BiomeOverlaySpec = { name: string; layer: 'mid1' | 'mid2'; x: number; y: number; ripples?: boolean };
export type BiomeSpriteSpec = { name: string; layer: 'mid1' | 'mid2' | 'near'; count: number; y: number; speed: number; hop?: boolean };
export type BiomeRecolor = {
  ramp: [number, number, number, number];
  mix: number;
  hueShift?: number;
  satMul?: number;
  sky?: { top: number; bottom: number; mix: number };
};
export type ProceduralPropId = 'frozen-comb' | 'glass-shard' | 'fulgurite' | 'glowing-cap' | 'vent' | 'ant-tunnel';
export type ProceduralLayerKind = 'spires' | 'hive' | 'shards' | 'mushrooms' | 'junk' | 'reeds' | 'clouds' | 'crystals' | 'trunks';
export type ProceduralLayerSpec = { kind: ProceduralLayerKind; density: number; seed?: number };

export interface BiomeDef {
  id: string;
  nameKey: string;
  descKey: string;
  base: Hd2d2SceneId;
  lighting: Hd2d2Scene;
  farTint: number;
  fog: FogSpec;
  rays: RaySpec;
  particles: ParticleSpec[];
  critters?: BiomeSpriteSpec[];
  overlays?: BiomeOverlaySpec[];
  decorativeSprites?: BiomeSpriteSpec[];
  floaters?: number;
  pulses?: { layer: 'mid1' | 'mid2'; min: number; max: number; period: number }[];
  recolor?: BiomeRecolor;
  terrainRecolor?: BiomeRecolor;
  props?: { baseMix: number; procedural: ProceduralPropId[] };
  extraLayer?: ProceduralLayerSpec;
  ambientSound: AmbientSoundId;
  ambientAccent?: 'chimes' | 'wind';
  liquid?: { color: number; glow: number; foam: number };
}

export const biomes: Record<string, BiomeDef> = {
  musgo: {
    id: 'musgo', nameKey: 'biomeMusgo', descKey: 'biomeMusgoDesc', base: 'moss', lighting: hd2d2Scenes.moss,
    farTint: 0xb8c890, ambientSound: 'bosque',
    fog: { color: 0xa9b878, alpha: 0.22, bands: [{ y: 0.7, height: 0.16, speed: 6, parallax: 0.12 }, { y: 0.86, height: 0.14, speed: -10, parallax: 0.25 }] },
    rays: { color: 0xffe2a0, alpha: 0.18, count: 5, angle: 18, spread: 0.35, sway: 2.5, origin: { x: 0.867, y: 0.728 } },
    particles: [
      { name: 'firefly', high: 18, low: 6, mode: 'wander', life: [4000, 8000], speedX: [-10, 10], speedY: [-10, 10], alpha: [0.2, 1] },
      { name: 'spore', high: 22, low: 8, mode: 'rise', life: [5000, 9000], speedY: [-8, -3] },
      { name: 'leaf_fall', high: 6, low: 2, mode: 'fall', life: [9000, 14000], speedY: [18, 34], windX: [6, 20] },
      { name: 'leaf_fall_gold', high: 4, low: 1, mode: 'fall', life: [9000, 14000], speedY: [18, 30], windX: [6, 20] },
    ],
    critters: [{ name: 'snail', layer: 'near', count: 1, y: 0.955, speed: 6 }],
    floaters: 2, pulses: [{ layer: 'mid1', min: 0.55, max: 1, period: 2600 }],
  },
  arroyo: {
    id: 'arroyo', nameKey: 'biomeArroyo', descKey: 'biomeArroyoDesc', base: 'creek', lighting: hd2d2Scenes.creek,
    farTint: 0xc8dce6, ambientSound: 'agua',
    fog: { color: 0xd6eaf2, alpha: 0.12, bands: [{ y: 0.74, height: 0.12, speed: 8, parallax: 0.12 }] },
    rays: { color: 0xfffbe8, alpha: 0.12, count: 4, angle: -24, spread: 0.3, sway: 1.5, origin: { x: 0.286, y: 0.231 } },
    particles: [
      { name: 'water_glint', high: 14, low: 5, mode: 'twinkle', life: [500, 900], yRange: [0.8, 0.94], alpha: [0.15, 0.9] },
      { name: 'leaf_fall', high: 5, low: 2, mode: 'fall', life: [9000, 14000], speedY: [16, 28], windX: [4, 14] },
      { name: 'bubble', high: 6, low: 2, mode: 'rise', life: [600, 900], speedY: [-6, -3], yRange: [0.84, 0.94] },
    ],
    overlays: [
      { name: 'mid1_waterfall_a', layer: 'mid1', x: 394, y: 300 },
      { name: 'mid1_waterfall_b', layer: 'mid1', x: 594, y: 356 },
      { name: 'mid1_pond_ripple', layer: 'mid1', x: 150, y: 404, ripples: true },
      { name: 'mid2_stream_ripple', layer: 'mid2', x: 0, y: 470, ripples: true },
    ],
    critters: [{ name: 'strider', layer: 'mid1', count: 2, y: 0.86, speed: 14 }],
  },
  desierto: {
    id: 'desierto', nameKey: 'biomeDesierto', descKey: 'biomeDesiertoDesc', base: 'dust', lighting: hd2d2Scenes.dust,
    farTint: 0xd8a8b8, ambientSound: 'viento',
    fog: { color: 0xe8a070, alpha: 0.2, bands: [{ y: 0.66, height: 0.14, speed: 14, parallax: 0.08 }, { y: 0.84, height: 0.12, speed: 22, parallax: 0.2 }] },
    rays: { color: 0xffb070, alpha: 0.14, count: 4, angle: 62, spread: 0.25, sway: 1, origin: { x: 0.417, y: 0.806 } },
    particles: [
      { name: 'sand_streak', high: 30, low: 10, mode: 'drift', life: [1500, 3000], speedX: [120, 220], speedY: [-6, 6], alpha: [0.3, 0.8] },
      { name: 'sand_glint', high: 10, low: 4, mode: 'twinkle', life: [500, 900], alpha: [0.1, 0.8] },
    ],
    critters: [
      { name: 'tumbleweed_roll', layer: 'near', count: 1, y: 0.95, speed: 40, hop: true },
      { name: 'pillbug', layer: 'near', count: 1, y: 0.97, speed: 8 },
    ],
    decorativeSprites: [{ name: 'dust_devil', layer: 'mid2', count: 1, y: 0.8, speed: 10 }],
    floaters: 3,
  },
  hielo: {
    id: 'hielo', nameKey: 'biomeHielo', descKey: 'biomeHieloDesc', base: 'frost', lighting: hd2d2Scenes.frost,
    farTint: 0xa8b8e0, ambientSound: 'viento', ambientAccent: 'chimes',
    fog: { color: 0x8ca2d4, alpha: 0.18, bands: [{ y: 0.72, height: 0.14, speed: 5, parallax: 0.12 }, { y: 0.88, height: 0.12, speed: -8, parallax: 0.25 }] },
    rays: { color: 0xb8d0ff, alpha: 0.1, count: 3, angle: -30, spread: 0.25, sway: 1, origin: { x: 0.892, y: 0.347 } },
    particles: [
      { name: 'snowflake0', high: 14, low: 5, mode: 'fall', life: [10000, 16000], speedY: [16, 30], windX: [-8, 8] },
      { name: 'snowflake1', high: 10, low: 4, mode: 'fall', life: [10000, 16000], speedY: [14, 26], windX: [-8, 8] },
      { name: 'snowflake2', high: 12, low: 4, mode: 'fall', life: [8000, 12000], speedY: [20, 36], windX: [-8, 8] },
      { name: 'snowflake3', high: 20, low: 6, mode: 'fall', life: [7000, 10000], speedY: [24, 44], windX: [-10, 10] },
      { name: 'ice_glint', high: 10, low: 4, mode: 'twinkle', life: [500, 900], alpha: [0.1, 0.9] },
    ],
    critters: [{ name: 'snow_flea', layer: 'near', count: 2, y: 0.95, speed: 0, hop: true }],
    floaters: 2,
    pulses: [{ layer: 'mid1', min: 0.6, max: 1, period: 3200 }, { layer: 'mid2', min: 0.7, max: 1, period: 180 }],
  },
  'colmena-helada': {
    id: 'colmena-helada', nameKey: 'biomeFrozenHive', descKey: 'biomeFrozenHiveDesc', base: 'frost',
    lighting: { ...hd2d2Scenes.frost, ambient: 0x647c99, sun: { color: 0xd8efff, intensity: 1.15, direction: { x: 0.8, y: 0.3 }, name: 'moon' }, fill: { color: 0xffc270, intensity: 0.35 }, glow: 0xffb64d, grade: { ...hd2d2Scenes.frost.grade, shadowTint: 0x243b59, highlightTint: 0xe9f9ff, tintMix: 0.1 } },
    farTint: 0xc3e6ee, fog: { color: 0xb7d8e4, alpha: 0.2, bands: [{ y: 0.72, height: 0.16, speed: 5, parallax: 0.12 }] },
    rays: { color: 0xffe6bd, alpha: 0.13, count: 4, angle: -22, spread: 0.3, sway: 1, origin: { x: 0.83, y: 0.28 } },
    particles: [{ name: 'snowflake', high: 32, low: 16, mode: 'fall', life: [8000, 13000], speedY: [14, 30], windX: [-8, 8] }, { name: 'crystal_spark', high: 14, low: 7, mode: 'twinkle', life: [500, 1000] }],
    pulses: [{ layer: 'mid1', min: 0.5, max: 1, period: 2600 }], recolor: { ramp: [0x29445e, 0x779bb3, 0xc6e6e9, 0xffe4ae], mix: 0.84, sky: { top: 0x263e65, bottom: 0xb7d5e0, mix: 0.85 } },
    props: { baseMix: 0.35, procedural: ['frozen-comb'] }, extraLayer: { kind: 'hive', density: 28 }, ambientSound: 'colmena', ambientAccent: 'wind',
  },
  'desierto-vidrio': {
    id: 'desierto-vidrio', nameKey: 'biomeGlassDesert', descKey: 'biomeGlassDesertDesc', base: 'dust',
    lighting: { ...hd2d2Scenes.dust, ambient: 0x607a77, sun: { color: 0xffd68c, intensity: 1.5, direction: { x: 0.48, y: 0.72 }, name: 'sun' }, fill: { color: 0x55d7d1, intensity: 0.4 }, glow: 0xffcc79, grade: { ...hd2d2Scenes.dust.grade, shadowTint: 0x183f47, highlightTint: 0xffe6af } },
    farTint: 0x99dbcc, fog: { color: 0xc4b996, alpha: 0.15, bands: [{ y: 0.75, height: 0.14, speed: 14, parallax: 0.12 }] },
    rays: { color: 0xffe1a3, alpha: 0.2, count: 5, angle: 54, spread: 0.3, sway: 1, origin: { x: 0.45, y: 0.24 } },
    particles: [{ name: 'glass_glint', high: 22, low: 11, mode: 'twinkle', life: [400, 900] }, { name: 'mist_puff', high: 12, low: 6, mode: 'drift', life: [2000, 4000], speedX: [40, 80] }],
    recolor: { ramp: [0x183f46, 0x468f89, 0xb4bd90, 0xffd58b], mix: 0.87, sky: { top: 0x347a86, bottom: 0xeecf9e, mix: 0.85 } },
    props: { baseMix: 0.3, procedural: ['glass-shard', 'fulgurite'] }, extraLayer: { kind: 'shards', density: 32 }, ambientSound: 'viento', liquid: { color: 0x318e96, glow: 0xaaf4ec, foam: 0xd5fff5 },
  },
  'cueva-fungica': {
    id: 'cueva-fungica', nameKey: 'biomeFungalCave', descKey: 'biomeFungalCaveDesc', base: 'moss',
    lighting: { ...hd2d2Scenes.moss, ambient: 0x32294c, sun: { color: 0x9f87d7, intensity: 0.7, direction: { x: 0.35, y: 0.2 }, name: 'moon' }, fill: { color: 0x40d8e0, intensity: 0.6 }, glow: 0x5fffe9, grade: { ...hd2d2Scenes.moss.grade, shadowTint: 0x1b1031, highlightTint: 0xd9a5ef, brightness: -0.05 } },
    farTint: 0x8c6ab8, fog: { color: 0x795399, alpha: 0.22, bands: [{ y: 0.7, height: 0.18, speed: 4, parallax: 0.1 }, { y: 0.88, height: 0.12, speed: -5, parallax: 0.2 }] },
    rays: { color: 0x86f5ed, alpha: 0.12, count: 3, angle: 10, spread: 0.4, sway: 1, origin: { x: 0.4, y: 0.1 } },
    particles: [{ name: 'glowing_spore', high: 36, low: 18, mode: 'rise', life: [5000, 9000], speedY: [-12, -3] }, { name: 'firefly', high: 12, low: 6, mode: 'wander', life: [4000, 8000] }],
    pulses: [{ layer: 'mid1', min: 0.65, max: 1.4, period: 1800 }], recolor: { ramp: [0x170c29, 0x453260, 0x9273a8, 0x90f4df], mix: 0.91, sky: { top: 0x120b25, bottom: 0x4c285c, mix: 0.95 } },
    props: { baseMix: 0.2, procedural: ['glowing-cap'] }, extraLayer: { kind: 'mushrooms', density: 42 }, ambientSound: 'goteo', liquid: { color: 0x315b74, glow: 0x58e6d9, foam: 0xb0f9ee },
  },
  'volcan-hormiguero': {
    id: 'volcan-hormiguero', nameKey: 'biomeVolcanicNest', descKey: 'biomeVolcanicNestDesc', base: 'dust',
    lighting: { ...hd2d2Scenes.dust, ambient: 0x4c2b2c, sun: { color: 0xffa45f, intensity: 1.1, direction: { x: 0.5, y: 0.4 }, name: 'sun' }, fill: { color: 0xff4430, intensity: 0.7 }, glow: 0xff741e, grade: { ...hd2d2Scenes.dust.grade, shadowTint: 0x21161f, highlightTint: 0xffa45a, contrast: 0.12 } },
    farTint: 0xae6860, fog: { color: 0x664a4b, alpha: 0.25, bands: [{ y: 0.68, height: 0.18, speed: 12, parallax: 0.1 }, { y: 0.86, height: 0.16, speed: -8, parallax: 0.2 }] },
    rays: { color: 0xff9653, alpha: 0.12, count: 3, angle: 45, spread: 0.3, sway: 1, origin: { x: 0.5, y: 0.2 } },
    particles: [{ name: 'ember', high: 35, low: 17, mode: 'rise', life: [3000, 6000], speedY: [-28, -10], speedX: [-10, 10] }, { name: 'rust_flake', high: 16, low: 8, mode: 'fall', life: [5000, 9000], speedY: [10, 22] }],
    recolor: { ramp: [0x15141c, 0x403438, 0x965044, 0xffa24d], mix: 0.9, sky: { top: 0x24151f, bottom: 0x9d4531, mix: 0.9 } },
    props: { baseMix: 0.2, procedural: ['vent', 'ant-tunnel'] }, extraLayer: { kind: 'spires', density: 40 }, ambientSound: 'lava', liquid: { color: 0xe54c18, glow: 0xff9a32, foam: 0xffd080 },
  },
};

const biomeByScene: Record<Hd2d2SceneId, string> = {
  moss: 'musgo', creek: 'arroyo', dust: 'desierto', frost: 'hielo',
};

export function biomeForLevel(level: LevelDef): BiomeDef {
  return (level.biome ? biomes[level.biome] : undefined) ?? biomes[biomeByScene[sceneForLevel(level)]]!;
}