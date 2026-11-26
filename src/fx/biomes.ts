import type { LevelDef } from '../levels/LevelDef';
import { hd2d2Scenes, sceneForLevel, type Hd2d2Scene, type Hd2d2SceneId } from './hd2d2Scenes';
import { matchRandom } from '../game/Random';
import { BIOME_IDS, type BiomeChoice, type BiomeId } from './biomeIds';

export { BIOME_IDS } from './biomeIds';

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
export type ProceduralPropId = 'frozen-comb' | 'glass-shard' | 'fulgurite' | 'glowing-cap' | 'vent' | 'ant-tunnel' | 'lily-pad' | 'reed' | 'fruit' | 'fruit-stem' | 'glowing-flower' | 'acorn' | 'twig' | 'crystal-cluster' | 'pot' | 'vine' | 'can' | 'bolt' | 'gear';
export type ProceduralLayerKind = 'spires' | 'hive' | 'shards' | 'mushrooms' | 'junk' | 'reeds' | 'clouds' | 'crystals' | 'trunks';
export type ProceduralLayerSpec = { kind: ProceduralLayerKind; density: number; seed?: number };

export interface BiomeDef {
  id: BiomeId;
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
  ambientAccent?: 'chimes' | 'wind' | 'metal';
  lightning?: { color: number };
  liquid?: { color: number; glow: number; foam: number };
}

export const biomes: Record<BiomeId, BiomeDef> = {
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
  'estanque-hundido': {
    id: 'estanque-hundido', nameKey: 'biomeSunkenPond', descKey: 'biomeSunkenPondDesc', base: 'creek',
    lighting: { ...hd2d2Scenes.creek, ambient: 0x285653, sun: { color: 0x74e0c3, intensity: 0.82, direction: { x: 0.28, y: 0.22 }, name: 'moon' }, fill: { color: 0x62d9c2, intensity: 0.55 }, glow: 0x7dffe3, grade: { ...hd2d2Scenes.creek.grade, shadowTint: 0x173f42, highlightTint: 0xb9f3c7, tintMix: 0.12, saturate: 0.08 } },
    farTint: 0x77bdaa, fog: { color: 0x55a998, alpha: 0.2, bands: [{ y: 0.68, height: 0.18, speed: 4, parallax: 0.08 }, { y: 0.86, height: 0.14, speed: -6, parallax: 0.18 }] },
    rays: { color: 0x86ffe2, alpha: 0.19, count: 8, angle: -18, spread: 0.46, sway: 3, origin: { x: 0.27, y: 0.08 } },
    particles: [{ name: 'bubble', high: 14, low: 6, mode: 'rise', life: [1800, 3600], speedY: [-16, -6], yRange: [0.55, 0.96] }, { name: 'water_glint', high: 18, low: 8, mode: 'twinkle', life: [500, 1000], yRange: [0.72, 0.94], alpha: [0.2, 0.95] }],
    recolor: { ramp: [0x103f40, 0x348b79, 0x96d5a5, 0xe4f0b5], mix: 0.86, sky: { top: 0x183e49, bottom: 0x75b9a2, mix: 0.9 } },
    props: { baseMix: 0.28, procedural: ['lily-pad', 'reed'] }, extraLayer: { kind: 'reeds', density: 30 }, ambientSound: 'agua', liquid: { color: 0x247e78, glow: 0x7dffe3, foam: 0xb8eed3 },
  },
  'huerto-frutal': {
    id: 'huerto-frutal', nameKey: 'biomeFruitOrchard', descKey: 'biomeFruitOrchardDesc', base: 'moss',
    lighting: { ...hd2d2Scenes.moss, ambient: 0x75615a, sun: { color: 0xffd3a0, intensity: 1.28, direction: { x: 0.68, y: 0.34 }, name: 'sun' }, fill: { color: 0xffa4ac, intensity: 0.38 }, glow: 0xffd27d, grade: { ...hd2d2Scenes.moss.grade, shadowTint: 0x593844, highlightTint: 0xffefcf, tintMix: 0.08, saturate: 0.12 } },
    farTint: 0xe8b6a5, fog: { color: 0xffd3bb, alpha: 0.16, bands: [{ y: 0.72, height: 0.13, speed: 5, parallax: 0.1 }] },
    rays: { color: 0xffe6bd, alpha: 0.16, count: 5, angle: 26, spread: 0.32, sway: 1.4, origin: { x: 0.78, y: 0.2 } },
    particles: [{ name: 'sugar_sparkle', high: 20, low: 8, mode: 'twinkle', life: [500, 1200], alpha: [0.2, 0.95] }, { name: 'petal_fall', high: 12, low: 5, mode: 'fall', life: [7000, 11000], speedY: [12, 24], windX: [-12, 14] }],
    recolor: { ramp: [0x49283a, 0xf6e8c8, 0xd94e5f, 0xf59638], mix: 0.88, sky: { top: 0x6a496a, bottom: 0xf4bc9b, mix: 0.88 } },
    props: { baseMix: 0.3, procedural: ['fruit', 'fruit-stem'] }, extraLayer: { kind: 'trunks', density: 24 }, ambientSound: 'bosque', liquid: { color: 0x73987d, glow: 0xc4e5ac, foam: 0xe6eac0 },
  },
  'prado-nocturno': {
    id: 'prado-nocturno', nameKey: 'biomeNightMeadow', descKey: 'biomeNightMeadowDesc', base: 'moss',
    lighting: { ...hd2d2Scenes.moss, ambient: 0x252d50, sun: { color: 0xb6c9ff, intensity: 0.72, direction: { x: 0.82, y: 0.2 }, name: 'moon' }, fill: { color: 0x7188d7, intensity: 0.42 }, glow: 0x9fe5a9, grade: { ...hd2d2Scenes.moss.grade, shadowTint: 0x171c3a, highlightTint: 0xc2d5f2, tintMix: 0.14, brightness: -0.04 } },
    farTint: 0x566695, fog: { color: 0x414f7c, alpha: 0.2, bands: [{ y: 0.7, height: 0.16, speed: 3, parallax: 0.08 }, { y: 0.87, height: 0.12, speed: -4, parallax: 0.18 }] },
    rays: { color: 0xc6d4ff, alpha: 0.08, count: 3, angle: -12, spread: 0.24, sway: 0.7, origin: { x: 0.8, y: 0.12 } },
    particles: [{ name: 'firefly', high: 34, low: 14, mode: 'wander', life: [4500, 9000], speedX: [-9, 9], speedY: [-8, 8], yRange: [0.18, 0.94], alpha: [0.3, 1] }, { name: 'night_pollen', high: 12, low: 5, mode: 'rise', life: [5000, 9000], speedY: [-7, -2] }],
    recolor: { ramp: [0x18223d, 0x394765, 0x7180a0, 0xa2dbac], mix: 0.88, sky: { top: 0x101833, bottom: 0x424e7a, mix: 0.96 } },
    props: { baseMix: 0.24, procedural: ['glowing-flower'] }, extraLayer: { kind: 'reeds', density: 28 }, ambientSound: 'noche', liquid: { color: 0x233d69, glow: 0x708fd6, foam: 0xa9d0dc },
  },
  'hojarasca-otonal': {
    id: 'hojarasca-otonal', nameKey: 'biomeAutumnLitter', descKey: 'biomeAutumnLitterDesc', base: 'moss',
    lighting: { ...hd2d2Scenes.moss, ambient: 0x735448, sun: { color: 0xffbc68, intensity: 1.45, direction: { x: 0.86, y: 0.55 }, name: 'sun' }, fill: { color: 0xf28d54, intensity: 0.32 }, glow: 0xffa650, grade: { ...hd2d2Scenes.moss.grade, shadowTint: 0x583a37, highlightTint: 0xffe19a, tintMix: 0.1, contrast: 0.08 } },
    farTint: 0xc68451, fog: { color: 0xe5a66c, alpha: 0.16, bands: [{ y: 0.7, height: 0.16, speed: 8, parallax: 0.1 }] },
    rays: { color: 0xffc46f, alpha: 0.22, count: 7, angle: 48, spread: 0.38, sway: 1.2, origin: { x: 0.38, y: 0.24 } },
    particles: [{ name: 'leaf_fall', high: 18, low: 8, mode: 'fall', life: [8000, 13000], speedY: [15, 30], windX: [-8, 18] }, { name: 'leaf_fall_gold', high: 15, low: 6, mode: 'fall', life: [7000, 12000], speedY: [18, 34], windX: [-12, 16] }],
    recolor: { ramp: [0x4d302c, 0x9b5439, 0xd18a3d, 0xf2c66e], mix: 0.86, sky: { top: 0x744751, bottom: 0xe5a268, mix: 0.88 } },
    props: { baseMix: 0.3, procedural: ['acorn', 'twig'] }, extraLayer: { kind: 'trunks', density: 26 }, ambientSound: 'hojas', liquid: { color: 0x74503a, glow: 0xe6a652, foam: 0xf2d08a },
  },
  'geoda-cristal': {
    id: 'geoda-cristal', nameKey: 'biomeCrystalGeode', descKey: 'biomeCrystalGeodeDesc', base: 'frost',
    lighting: { ...hd2d2Scenes.frost, ambient: 0x453b69, sun: { color: 0xa5a0ff, intensity: 1.18, direction: { x: 0.74, y: 0.18 }, name: 'moon' }, fill: { color: 0x44d9d2, intensity: 0.58 }, glow: 0x7afff4, grade: { ...hd2d2Scenes.frost.grade, shadowTint: 0x302044, highlightTint: 0xe2ddff, tintMix: 0.12, contrast: 0.1 } },
    farTint: 0x8d82c6, fog: { color: 0x7867a8, alpha: 0.17, bands: [{ y: 0.72, height: 0.14, speed: 3, parallax: 0.08 }] },
    rays: { color: 0x98f6ec, alpha: 0.14, count: 5, angle: -28, spread: 0.32, sway: 0.8, origin: { x: 0.78, y: 0.2 } },
    particles: [{ name: 'crystal_spark', high: 32, low: 14, mode: 'twinkle', life: [450, 1200], alpha: [0.2, 1] }, { name: 'star_spark', high: 18, low: 7, mode: 'twinkle', life: [1200, 3000], yRange: [0.08, 0.68], alpha: [0.15, 0.8] }],
    recolor: { ramp: [0x211638, 0x594a81, 0x8b83b9, 0x79f0df], mix: 0.9, sky: { top: 0x100c2b, bottom: 0x44326e, mix: 0.96 } },
    props: { baseMix: 0.18, procedural: ['crystal-cluster'] }, extraLayer: { kind: 'crystals', density: 32 }, ambientSound: 'cristal', ambientAccent: 'chimes', liquid: { color: 0x3e6687, glow: 0x7afff4, foam: 0xc3b9fa },
  },
  invernadero: {
    id: 'invernadero', nameKey: 'biomeWildGreenhouse', descKey: 'biomeWildGreenhouseDesc', base: 'creek',
    lighting: { ...hd2d2Scenes.creek, ambient: 0x526653, sun: { color: 0xb5e6a1, intensity: 0.98, direction: { x: 0.62, y: 0.28 }, name: 'sun' }, fill: { color: 0x88c99a, intensity: 0.42 }, glow: 0xb6e99a, grade: { ...hd2d2Scenes.creek.grade, shadowTint: 0x294638, highlightTint: 0xd8ebbd, tintMix: 0.1 } },
    farTint: 0xa9c59e, fog: { color: 0xc4d2a7, alpha: 0.22, bands: [{ y: 0.68, height: 0.16, speed: 3, parallax: 0.08 }, { y: 0.85, height: 0.12, speed: -4, parallax: 0.16 }] },
    rays: { color: 0xc6f2a4, alpha: 0.1, count: 5, angle: 34, spread: 0.22, sway: 0.45, origin: { x: 0.72, y: 0.17 } },
    particles: [{ name: 'mist_puff', high: 16, low: 7, mode: 'drift', life: [3200, 6200], speedX: [6, 18], speedY: [-2, 2], alpha: [0.08, 0.36] }, { name: 'water_drop', high: 10, low: 4, mode: 'fall', life: [2500, 4200], speedY: [30, 52], yRange: [0.3, 0.78] }],
    recolor: { ramp: [0x253f36, 0x557c59, 0xa7c496, 0xe4e4b7], mix: 0.83, sky: { top: 0x526b58, bottom: 0xbacba1, mix: 0.84 } },
    props: { baseMix: 0.2, procedural: ['pot', 'vine'] }, extraLayer: { kind: 'trunks', density: 25 }, ambientSound: 'goteo', liquid: { color: 0x568b76, glow: 0xa8dba4, foam: 0xd5e4bd },
  },
  chatarreria: {
    id: 'chatarreria', nameKey: 'biomeGardenScrapyard', descKey: 'biomeGardenScrapyardDesc', base: 'dust',
    lighting: { ...hd2d2Scenes.dust, ambient: 0x5b5945, sun: { color: 0xffb66b, intensity: 1.3, direction: { x: 0.78, y: 0.52 }, name: 'sun' }, fill: { color: 0x92ad68, intensity: 0.34 }, glow: 0xd6a052, grade: { ...hd2d2Scenes.dust.grade, shadowTint: 0x493b32, highlightTint: 0xe8c176, tintMix: 0.1 } },
    farTint: 0xb29264, fog: { color: 0xc89b65, alpha: 0.19, bands: [{ y: 0.68, height: 0.16, speed: 12, parallax: 0.08 }, { y: 0.86, height: 0.12, speed: 18, parallax: 0.18 }] },
    rays: { color: 0xffc478, alpha: 0.15, count: 4, angle: 42, spread: 0.28, sway: 0.8, origin: { x: 0.4, y: 0.25 } },
    particles: [{ name: 'rust_flake', high: 24, low: 10, mode: 'fall', life: [5000, 9000], speedY: [10, 24], windX: [4, 17] }, { name: 'dust_mote', high: 15, low: 6, mode: 'drift', life: [2200, 4800], speedX: [12, 35], speedY: [-3, 4], alpha: [0.12, 0.5] }],
    recolor: { ramp: [0x392f2a, 0x85533a, 0x75905b, 0xd6a150], mix: 0.88, sky: { top: 0x4c4940, bottom: 0xc5935e, mix: 0.85 } },
    props: { baseMix: 0.12, procedural: ['can', 'bolt', 'gear'] }, extraLayer: { kind: 'junk', density: 30 }, ambientSound: 'viento', ambientAccent: 'metal', liquid: { color: 0x625e46, glow: 0xa2b269, foam: 0xcab16e },
  },
  'islas-tormenta': {
    id: 'islas-tormenta', nameKey: 'biomeStormIsles', descKey: 'biomeStormIslesDesc', base: 'creek',
    lighting: { ...hd2d2Scenes.creek, ambient: 0x394b60, sun: { color: 0x93b6dc, intensity: 0.74, direction: { x: 0.7, y: 0.22 }, name: 'moon' }, fill: { color: 0x668eb7, intensity: 0.34 }, glow: 0x8fc7e8, grade: { ...hd2d2Scenes.creek.grade, shadowTint: 0x263448, highlightTint: 0xb4d5e6, tintMix: 0.12, brightness: -0.06 } },
    farTint: 0x687d96, fog: { color: 0x71879b, alpha: 0.24, bands: [{ y: 0.62, height: 0.2, speed: 16, parallax: 0.08 }, { y: 0.82, height: 0.17, speed: -12, parallax: 0.16 }] },
    rays: { color: 0x9bbdd5, alpha: 0.08, count: 3, angle: 56, spread: 0.3, sway: 0.3, origin: { x: 0.73, y: 0.12 } },
    particles: [{ name: 'rain_streak', high: 42, low: 22, mode: 'fall', life: [900, 1800], speedY: [220, 360], windX: [-25, 16], alpha: [0.18, 0.55] }, { name: 'storm_mist', high: 13, low: 6, mode: 'drift', life: [2800, 5200], speedX: [18, 42], speedY: [-4, 4], alpha: [0.08, 0.35] }],
    recolor: { ramp: [0x1d2b3c, 0x455b70, 0x8097a4, 0xc0d4d9], mix: 0.88, sky: { top: 0x17263b, bottom: 0x667f96, mix: 0.94 } },
    props: { baseMix: 0.4, procedural: ['reed'] }, extraLayer: { kind: 'clouds', density: 26 }, ambientSound: 'lluvia', lightning: { color: 0xa9d7ff }, liquid: { color: 0x315e80, glow: 0x8fc7e8, foam: 0xb9d3dc },
  },
};

const biomeByScene: Record<Hd2d2SceneId, BiomeId> = {
  moss: 'musgo', creek: 'arroyo', dust: 'desierto', frost: 'hielo',
};

export function biomeForLevel(level: LevelDef, override: string = 'auto'): BiomeDef {
  if (override !== 'auto' && override !== 'random') return biomes[override as BiomeId] ?? biomeForLevel(level);
  return (level.biome ? biomes[level.biome as BiomeId] : undefined) ?? biomes[biomeByScene[sceneForLevel(level)]]!;
}

export function resolveBiomeForLevel(level: LevelDef, choice: BiomeChoice, seed: number): BiomeDef {
  if (choice === 'random') {
    const index = Math.floor(matchRandom(seed, 0, 0x42494f4d)() * BIOME_IDS.length);
    return biomes[BIOME_IDS[index]!]!;
  }
  return biomeForLevel(level, choice);
}