import Phaser from 'phaser';
import { effectiveQuality } from '../config/matchConfig';
import type { Hd2d2SceneId } from './hd2d2Scenes';
import { hd2d2Scenes } from './hd2d2Scenes';

const HEIGHT = 1080;
const WORLD_WIDTH = 1920;
const BACKDROP_OVERSCAN = 16;
const MAX_VERTICAL_SHIFT = 40;
const DEFAULT_PARTICLE_ALPHA: [number, number] = [0.55, 1];

type LayerName = 'sky' | 'far' | 'mid1' | 'mid2' | 'near' | 'front';
type LayerSpec = { name: LayerName; width: number; height: number; scale: number; parallax: number; anchor: number | null; lit?: boolean };

const layerSpecs: LayerSpec[] = [
  { name: 'sky', width: 640, height: 360, scale: 3, parallax: 0.02, anchor: null },
  { name: 'far', width: 640, height: 360, scale: 3, parallax: 0.04, anchor: 0.8 },
  { name: 'mid1', width: 960, height: 540, scale: 2, parallax: 0.1, anchor: 0.97, lit: true },
  { name: 'mid2', width: 960, height: 540, scale: 2, parallax: 0.18, anchor: 1.13, lit: true },
  { name: 'near', width: 960, height: 540, scale: 2, parallax: 0.3, anchor: 1.3, lit: true },
  { name: 'front', width: 960, height: 540, scale: 2, parallax: 0.55, anchor: 1, lit: true },
];

const normalMappedTextures = new WeakSet<Phaser.Textures.Texture>();

function attachNormalMap(scene: Phaser.Scene, sceneId: Hd2d2SceneId, spec: LayerSpec, texture: Phaser.Textures.Texture, high: boolean): void {
  const normalKey = `hd2d2-${sceneId}-${spec.name}-normal`;
  if (!high || scene.game.renderer.type !== Phaser.WEBGL || !spec.lit || normalMappedTextures.has(texture) || !scene.textures.exists(normalKey)) return;
  try {
    texture.setDataSource(scene.textures.get(normalKey).getSourceImage() as HTMLImageElement);
    normalMappedTextures.add(texture);
  } catch {
    // The base layer remains usable when its optional normal map is unavailable.
  }
}

export function prepareBackdropNormalMaps(scene: Phaser.Scene): void {
  if (effectiveQuality(scene.game) !== 'high') return;
  for (const sceneId of ['moss', 'creek', 'dust', 'frost'] as const) {
    for (const spec of layerSpecs) {
      if (!spec.lit) continue;
      const key = `hd2d2-${sceneId}-${spec.name}`;
      if (scene.textures.exists(key)) attachNormalMap(scene, sceneId, spec, scene.textures.get(key), true);
    }
  }
}

const farTints: Record<Hd2d2SceneId, number> = {
  moss: 0xb8c890,
  creek: 0xc8dce6,
  dust: 0xd8a8b8,
  frost: 0xa8b8e0,
};

type SheetSpec = { name: string; width: number; height: number; frames: number; frameRate: number; additive?: boolean };
type CloudSpec = { name: string; width: number; height: number };
type OverlaySpec = { name: string; layer: 'mid1' | 'mid2'; x: number; y: number; ripples?: boolean };
type SpriteSpec = { name: string; layer: 'mid1' | 'mid2' | 'near'; count: number; y: number; speed: number; hop?: boolean };

export const backdropAssets: Record<Hd2d2SceneId, { sheets: SheetSpec[]; clouds: CloudSpec[] }> = {
  moss: {
    sheets: [
      { name: 'grass_sway', width: 128, height: 32, frames: 8, frameRate: 8 },
      { name: 'leaf_fall', width: 16, height: 16, frames: 8, frameRate: 10 },
      { name: 'leaf_fall_gold', width: 16, height: 16, frames: 8, frameRate: 10 },
      { name: 'firefly', width: 9, height: 9, frames: 8, frameRate: 8, additive: true },
      { name: 'spore', width: 7, height: 7, frames: 8, frameRate: 8, additive: true },
      { name: 'snail', width: 34, height: 20, frames: 8, frameRate: 6 },
      { name: 'floating_rock_bob', width: 73, height: 101, frames: 8, frameRate: 6 },
    ],
    clouds: [{ name: 'cloud0', width: 96, height: 40 }, { name: 'cloud1', width: 72, height: 30 }, { name: 'cloud2', width: 120, height: 44 }],
  },
  creek: {
    sheets: [
      { name: 'reed_sway', width: 128, height: 48, frames: 8, frameRate: 7 },
      { name: 'grass_sway', width: 128, height: 32, frames: 8, frameRate: 8 },
      { name: 'leaf_fall', width: 16, height: 16, frames: 8, frameRate: 10 },
      { name: 'strider', width: 28, height: 12, frames: 8, frameRate: 8 },
      { name: 'water_glint', width: 7, height: 7, frames: 8, frameRate: 12, additive: true },
      { name: 'bubble', width: 6, height: 6, frames: 6, frameRate: 10 },
      { name: 'mid1_waterfall_a', width: 106, height: 104, frames: 8, frameRate: 12 },
      { name: 'mid1_waterfall_b', width: 72, height: 58, frames: 8, frameRate: 12 },
      { name: 'mid1_pond_ripple', width: 810, height: 116, frames: 8, frameRate: 6 },
      { name: 'mid2_stream_ripple', width: 960, height: 55, frames: 8, frameRate: 6 },
    ],
    clouds: [{ name: 'cloud0', width: 104, height: 42 }, { name: 'cloud1', width: 80, height: 32 }, { name: 'cloud2', width: 128, height: 48 }],
  },
  dust: {
    sheets: [
      { name: 'dry_grass_sway', width: 128, height: 32, frames: 8, frameRate: 7 },
      { name: 'dust_devil', width: 32, height: 64, frames: 8, frameRate: 12 },
      { name: 'tumbleweed_roll', width: 82, height: 82, frames: 8, frameRate: 12 },
      { name: 'pillbug', width: 30, height: 15, frames: 8, frameRate: 8 },
      { name: 'floating_rock_bob', width: 73, height: 98, frames: 8, frameRate: 6 },
      { name: 'sand_glint', width: 5, height: 5, frames: 8, frameRate: 10, additive: true },
      { name: 'sand_streak', width: 24, height: 5, frames: 16, frameRate: 16 },
    ],
    clouds: [{ name: 'cloud0', width: 112, height: 34 }, { name: 'cloud1', width: 84, height: 28 }, { name: 'cloud2', width: 136, height: 40 }],
  },
  frost: {
    sheets: [
      { name: 'snowflake0', width: 7, height: 7, frames: 6, frameRate: 6 },
      { name: 'snowflake1', width: 7, height: 7, frames: 6, frameRate: 6 },
      { name: 'snowflake2', width: 7, height: 7, frames: 6, frameRate: 6 },
      { name: 'snowflake3', width: 7, height: 7, frames: 6, frameRate: 6 },
      { name: 'ice_glint', width: 9, height: 9, frames: 8, frameRate: 12, additive: true },
      { name: 'frost_grass_sway', width: 128, height: 32, frames: 8, frameRate: 6 },
      { name: 'aurora', width: 256, height: 96, frames: 8, frameRate: 6, additive: true },
      { name: 'snow_flea', width: 14, height: 14, frames: 8, frameRate: 10 },
      { name: 'floating_rock_bob', width: 66, height: 96, frames: 8, frameRate: 6 },
      { name: 'lantern_flicker', width: 11, height: 11, frames: 8, frameRate: 10, additive: true },
    ],
    clouds: [{ name: 'cloud0', width: 112, height: 36 }, { name: 'cloud1', width: 88, height: 30 }, { name: 'cloud2', width: 140, height: 44 }],
  },
};

const overlays: Partial<Record<Hd2d2SceneId, OverlaySpec[]>> = {
  creek: [
    { name: 'mid1_waterfall_a', layer: 'mid1', x: 394, y: 300 },
    { name: 'mid1_waterfall_b', layer: 'mid1', x: 594, y: 356 },
    { name: 'mid1_pond_ripple', layer: 'mid1', x: 150, y: 404, ripples: true },
    { name: 'mid2_stream_ripple', layer: 'mid2', x: 0, y: 470, ripples: true },
  ],
};

const critters: Partial<Record<Hd2d2SceneId, SpriteSpec[]>> = {
  moss: [{ name: 'snail', layer: 'near', count: 1, y: 0.955, speed: 6 }],
  creek: [{ name: 'strider', layer: 'mid1', count: 2, y: 0.86, speed: 14 }],
  dust: [
    { name: 'tumbleweed_roll', layer: 'near', count: 1, y: 0.95, speed: 40, hop: true },
    { name: 'pillbug', layer: 'near', count: 1, y: 0.97, speed: 8 },
  ],
  frost: [{ name: 'snow_flea', layer: 'near', count: 2, y: 0.95, speed: 0, hop: true }],
};

const decorativeSprites: Partial<Record<Hd2d2SceneId, SpriteSpec[]>> = {
  dust: [{ name: 'dust_devil', layer: 'mid2', count: 1, y: 0.8, speed: 10 }],
};

const floaterCounts: Partial<Record<Hd2d2SceneId, number>> = { moss: 2, dust: 3, frost: 2 };
const emissivePulses: Partial<Record<Hd2d2SceneId, { layer: 'mid1' | 'mid2'; min: number; max: number; period: number }[]>> = {
  moss: [{ layer: 'mid1', min: 0.55, max: 1, period: 2600 }],
  frost: [{ layer: 'mid1', min: 0.6, max: 1, period: 3200 }, { layer: 'mid2', min: 0.7, max: 1, period: 180 }],
};

type ParticleMode = 'fall' | 'rise' | 'drift' | 'twinkle' | 'wander';
type ParticleSpec = { name: string; high: number; low: number; mode: ParticleMode; life: [number, number]; speedY?: [number, number]; speedX?: [number, number]; windX?: [number, number]; yRange?: [number, number]; alpha?: [number, number] };
type FogBand = { y: number; height: number; speed: number; parallax: number };
type RaySpec = { color: number; alpha: number; count: number; angle: number; spread: number; sway: number; origin: { x: number; y: number } };

const particleSpecs: Record<Hd2d2SceneId, ParticleSpec[]> = {
  moss: [
    { name: 'firefly', high: 18, low: 6, mode: 'wander', life: [4000, 8000], speedX: [-10, 10], speedY: [-10, 10], alpha: [0.2, 1] },
    { name: 'spore', high: 22, low: 8, mode: 'rise', life: [5000, 9000], speedY: [-8, -3] },
    { name: 'leaf_fall', high: 6, low: 2, mode: 'fall', life: [9000, 14000], speedY: [18, 34], windX: [6, 20] },
    { name: 'leaf_fall_gold', high: 4, low: 1, mode: 'fall', life: [9000, 14000], speedY: [18, 30], windX: [6, 20] },
  ],
  creek: [
    { name: 'water_glint', high: 14, low: 5, mode: 'twinkle', life: [500, 900], yRange: [0.8, 0.94], alpha: [0.15, 0.9] },
    { name: 'leaf_fall', high: 5, low: 2, mode: 'fall', life: [9000, 14000], speedY: [16, 28], windX: [4, 14] },
    { name: 'bubble', high: 6, low: 2, mode: 'rise', life: [600, 900], speedY: [-6, -3], yRange: [0.84, 0.94] },
  ],
  dust: [
    { name: 'sand_streak', high: 30, low: 10, mode: 'drift', life: [1500, 3000], speedX: [120, 220], speedY: [-6, 6], alpha: [0.3, 0.8] },
    { name: 'sand_glint', high: 10, low: 4, mode: 'twinkle', life: [500, 900], alpha: [0.1, 0.8] },
  ],
  frost: [
    { name: 'snowflake0', high: 14, low: 5, mode: 'fall', life: [10000, 16000], speedY: [16, 30], windX: [-8, 8] },
    { name: 'snowflake1', high: 10, low: 4, mode: 'fall', life: [10000, 16000], speedY: [14, 26], windX: [-8, 8] },
    { name: 'snowflake2', high: 12, low: 4, mode: 'fall', life: [8000, 12000], speedY: [20, 36], windX: [-8, 8] },
    { name: 'snowflake3', high: 20, low: 6, mode: 'fall', life: [7000, 10000], speedY: [24, 44], windX: [-10, 10] },
    { name: 'ice_glint', high: 10, low: 4, mode: 'twinkle', life: [500, 900], alpha: [0.1, 0.9] },
  ],
};

const fogSpecs: Record<Hd2d2SceneId, { color: number; alpha: number; bands: FogBand[] }> = {
  moss: { color: 0xa9b878, alpha: 0.22, bands: [{ y: 0.7, height: 0.16, speed: 6, parallax: 0.12 }, { y: 0.86, height: 0.14, speed: -10, parallax: 0.25 }] },
  creek: { color: 0xd6eaf2, alpha: 0.12, bands: [{ y: 0.74, height: 0.12, speed: 8, parallax: 0.12 }] },
  dust: { color: 0xe8a070, alpha: 0.2, bands: [{ y: 0.66, height: 0.14, speed: 14, parallax: 0.08 }, { y: 0.84, height: 0.12, speed: 22, parallax: 0.2 }] },
  frost: { color: 0x8ca2d4, alpha: 0.18, bands: [{ y: 0.72, height: 0.14, speed: 5, parallax: 0.12 }, { y: 0.88, height: 0.12, speed: -8, parallax: 0.25 }] },
};

const raySpecs: Record<Hd2d2SceneId, RaySpec> = {
  moss: { color: 0xffe2a0, alpha: 0.18, count: 5, angle: 18, spread: 0.35, sway: 2.5, origin: { x: 0.867, y: 0.728 } },
  creek: { color: 0xfffbe8, alpha: 0.12, count: 4, angle: -24, spread: 0.3, sway: 1.5, origin: { x: 0.286, y: 0.231 } },
  dust: { color: 0xffb070, alpha: 0.14, count: 4, angle: 62, spread: 0.25, sway: 1, origin: { x: 0.417, y: 0.806 } },
  frost: { color: 0xb8d0ff, alpha: 0.1, count: 3, angle: -30, spread: 0.25, sway: 1, origin: { x: 0.892, y: 0.347 } },
};

type Cloud = { image: Phaser.GameObjects.Image; x: number; width: number; speed: number };
type AnimatedSprite = { image: Phaser.GameObjects.Sprite; name: string; layer: LayerName; x: number; y: number; speed: number; phase: number; hop: boolean; sheet: SheetSpec; frame: number };
type Overlay = { sprites: [Phaser.GameObjects.Sprite, Phaser.GameObjects.Sprite]; spec: OverlaySpec; layerSpec: LayerSpec; sheet: SheetSpec; frame: number };
type EmissiveOverlay = { image: Phaser.GameObjects.TileSprite; layer: 'mid1' | 'mid2'; min: number; max: number; period: number };
type AmbientParticle = { image: Phaser.GameObjects.Sprite; spec: ParticleSpec; sheet: SheetSpec; frame: number; x: number; y: number; vx: number; vy: number; age: number; life: number; phase: number };
type FogLayer = { image: Phaser.GameObjects.TileSprite; band: FogBand; layer: 'mid1' | 'mid2'; y: number };
type GodRay = { image: Phaser.GameObjects.Image; spec: RaySpec; index: number };

function ambientTint(color: number): number {
  const red = Math.min(255, Math.round(((color >> 16) & 0xff) * 1.25));
  const green = Math.min(255, Math.round(((color >> 8) & 0xff) * 1.25));
  const blue = Math.min(255, Math.round((color & 0xff) * 1.25));
  return (red << 16) | (green << 8) | blue;
}

export class Backdrop {
  readonly available: boolean;
  private high: boolean;
  private reducedMotion = false;
  private readonly layers = new Map<LayerName, Phaser.GameObjects.TileSprite>();
  private readonly verticalOffsets = new Map<LayerName, number>();
  private front: Phaser.GameObjects.TileSprite | null = null;
  private readonly clouds: Cloud[] = [];
  private readonly animated: AnimatedSprite[] = [];
  private readonly overlays: Overlay[] = [];
  private readonly emissive: EmissiveOverlay[] = [];
  private readonly particles: AmbientParticle[] = [];
  private readonly fogLayers: FogLayer[] = [];
  private readonly godRays: GodRay[] = [];
  private grass: { image: Phaser.GameObjects.TileSprite; sheet: SheetSpec; frame: number } | null = null;
  private aurora: { image: Phaser.GameObjects.TileSprite; sheet: SheetSpec; frame: number } | null = null;
  private readonly sceneId: Hd2d2SceneId;
  private readonly lightingEnabled: boolean;
  private parallaxEnabled = true;
  private particleDensity = 100;
  private qualityParticleScale = 1;

  constructor(
    private readonly scene: Phaser.Scene,
    sceneId: Hd2d2SceneId,
    backgroundLayer: Phaser.GameObjects.Layer,
    foregroundLayer: Phaser.GameObjects.Layer,
    lighting = true,
  ) {
    this.sceneId = sceneId;
    this.lightingEnabled = lighting;
    this.available = layerSpecs.every(({ name }) => scene.textures.exists(`hd2d2-${sceneId}-${name}`));
    this.high = effectiveQuality(scene.game) === 'high';
    if (!this.available) return;

    const high = this.high;
    for (const spec of layerSpecs) {
      const key = `hd2d2-${sceneId}-${spec.name}`;
      const texture = scene.textures.get(key);
      if (lighting) attachNormalMap(scene, sceneId, spec, texture, high);
      const tile = scene.add.tileSprite(-BACKDROP_OVERSCAN / spec.scale, spec.anchor === null ? 0 : HEIGHT * spec.anchor,
        spec.width + BACKDROP_OVERSCAN * 2 / spec.scale, spec.height, key)
        .setOrigin(0, spec.anchor === null ? 0 : 1)
        .setScale(spec.scale)
        .setTint(!high ? ambientTint(hd2d2Scenes[sceneId].ambient) : spec.name === 'far' ? farTints[sceneId] : 0xffffff);
      tile.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      if (lighting && high && spec.lit) tile.setPipeline('Light2D');
      if (spec.name === 'front') {
        foregroundLayer.add(tile);
        this.front = tile;
      } else {
        backgroundLayer.add(tile);
      }
      this.layers.set(spec.name, tile);
      this.verticalOffsets.set(spec.name, 0);
    }
    this.createEmissive(backgroundLayer, sceneId);
    this.createAnimatedLayers(backgroundLayer, sceneId, high);
  }

  applyLowTint(highlightTint: number): void {
    if (!this.available) return;
    const ambient = ambientTint(hd2d2Scenes[this.sceneId].ambient);
    const tint = (channel: number): number => Math.round(((ambient >> channel) & 0xff) * 0.88 + ((highlightTint >> channel) & 0xff) * 0.12);
    const color = (tint(16) << 16) | (tint(8) << 8) | tint(0);
    for (const layer of this.layers.values()) layer.setTint(color);
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  setParallaxEnabled(enabled: boolean): void { this.parallaxEnabled = enabled; }

  setParticleDensity(density: 25 | 50 | 100): void {
    this.particleDensity = density;
    this.updateParticleVisibility();
  }

  setQuality(high: boolean): void {
    if (this.high === high) return;
    this.high = high;
    if (!this.available) return;
    this.qualityParticleScale = high ? 1 : 0.5;
    for (const spec of layerSpecs) {
      const layer = this.layers.get(spec.name);
      if (!layer) continue;
      if (high) {
        attachNormalMap(this.scene, this.sceneId, spec, layer.texture, this.lightingEnabled);
        layer.setTint(spec.name === 'far' ? farTints[this.sceneId] : 0xffffff);
        if (this.lightingEnabled && spec.lit && this.scene.game.renderer.type === Phaser.WEBGL) layer.setPipeline('Light2D');
      } else layer.resetPipeline();
    }
    if (!high) this.applyLowTint(hd2d2Scenes[this.sceneId].grade.highlightTint);
    this.godRays.forEach((ray) => ray.image.setVisible(high));
    this.fogLayers.forEach((fog, index) => {
      fog.image.setVisible(high || index === 0);
      fog.image.setAlpha(fogSpecs[this.sceneId].alpha * (high ? 1 : index === 0 ? 0.5 : 0));
    });
    this.updateParticleVisibility();
    this.aurora?.image.setVisible(high);
    if (this.aurora && this.aurora.frame !== 0) {
      this.aurora.image.setFrame(0);
      this.aurora.frame = 0;
    }
  }

  private updateParticleVisibility(): void {
    const visibleCount = Math.ceil(this.particles.length * this.qualityParticleScale * this.particleDensity / 100);
    this.particles.forEach((particle, index) => particle.image.setVisible(index < visibleCount));
  }

  private createEmissive(backgroundLayer: Phaser.GameObjects.Layer, sceneId: Hd2d2SceneId): void {
    for (const pulse of emissivePulses[sceneId] ?? []) {
      const base = this.layers.get(pulse.layer);
      const key = `hd2d2-${sceneId}-${pulse.layer}-emissive`;
      if (!base || !this.scene.textures.exists(key)) continue;
      const spec = layerSpecs.find((layer) => layer.name === pulse.layer)!;
      const image = this.scene.add.tileSprite(-BACKDROP_OVERSCAN / spec.scale, base.y,
        spec.width + BACKDROP_OVERSCAN * 2 / spec.scale, spec.height, key).setOrigin(0, 1).setScale(spec.scale)
        .setBlendMode(Phaser.BlendModes.ADD);
      image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.addAfter(backgroundLayer, pulse.layer, image);
      this.emissive.push({ image, layer: pulse.layer, min: pulse.min, max: pulse.max, period: pulse.period });
    }
  }

  private addAfter(backgroundLayer: Phaser.GameObjects.Layer, layer: LayerName, object: Phaser.GameObjects.GameObject): void {
    const target = this.layers.get(layer);
    if (!target) return;
    backgroundLayer.addAt(object, backgroundLayer.getIndex(target) + 1);
  }

  private createAnimatedLayers(backgroundLayer: Phaser.GameObjects.Layer, sceneId: Hd2d2SceneId, high: boolean): void {
    const sceneSpec = backdropAssets[sceneId];
    sceneSpec.clouds.forEach((cloud, index) => {
      const key = `hd2d2-${sceneId}-fx-${cloud.name}`;
      if (!this.scene.textures.exists(key)) return;
      const x = index * 650 - cloud.width;
      const image = this.scene.add.image(x, HEIGHT * (0.1 + index * 0.09), key).setOrigin(0, 0.5).setScale(2).setAlpha(0.85);
      image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      backgroundLayer.addAt(image, Math.max(1, backgroundLayer.getIndex(this.layers.get('far')!) - 1));
      this.clouds.push({ image, x, width: cloud.width * 2, speed: 4 + index * 3 });
    });

    if (sceneId === 'frost') {
      const key = `hd2d2-${sceneId}-fx-aurora`;
      const sheet = sceneSpec.sheets.find((item) => item.name === 'aurora');
      if (sheet && this.scene.textures.exists(key)) {
        const image = this.scene.add.tileSprite(-BACKDROP_OVERSCAN / 3, HEIGHT * 0.02,
          640 + BACKDROP_OVERSCAN * 2 / 3, 96, key).setOrigin(0, 0).setScale(3)
          .setBlendMode(Phaser.BlendModes.ADD).setAlpha(high ? 0.7 : 0.45).setFrame(0);
        image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
        backgroundLayer.addAt(image, backgroundLayer.getIndex(this.layers.get('far')!));
        this.aurora = { image, sheet, frame: 0 };
      }
    }

    const grassName = ({ moss: 'grass_sway', creek: 'reed_sway', dust: 'dry_grass_sway', frost: 'frost_grass_sway' } as const)[sceneId];
    const grassSpec = sceneSpec.sheets.find((sheet) => sheet.name === grassName);
    if (grassSpec && this.scene.textures.exists(`hd2d2-${sceneId}-fx-${grassName}`)) {
      const image = this.scene.add.tileSprite(-BACKDROP_OVERSCAN / 2, HEIGHT * 0.99,
        960 + BACKDROP_OVERSCAN, grassSpec.height, `hd2d2-${sceneId}-fx-${grassName}`)
        .setOrigin(0, 1).setScale(2);
      image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.addAfter(backgroundLayer, 'near', image);
      this.grass = { image, sheet: grassSpec, frame: 0 };
    }

    for (const spec of overlays[sceneId] ?? []) {
      if (spec.ripples && !high) continue;
      const sheet = sceneSpec.sheets.find((item) => item.name === spec.name);
      const key = `hd2d2-${sceneId}-fx-${spec.name}`;
      const layer = this.layers.get(spec.layer);
      const layerSpec = layerSpecs.find((item) => item.name === spec.layer);
      if (!sheet || !layer || !layerSpec || !this.scene.textures.exists(key)) continue;
      const position = this.overlayPosition(spec, layerSpec);
      const first = this.scene.add.sprite(position.x, position.y, key, 0).setOrigin(0).setScale(2);
      const second = this.scene.add.sprite(position.x + WORLD_WIDTH, position.y, key, 0).setOrigin(0).setScale(2);
      first.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.addAfter(backgroundLayer, spec.layer, first);
      this.addAfter(backgroundLayer, spec.layer, second);
      this.overlays.push({ sprites: [first, second], spec, layerSpec, sheet, frame: 0 });
    }

    let lowCritterCreated = false;
    for (const spec of critters[sceneId] ?? []) {
      if (!high && lowCritterCreated) continue;
      const count = high ? spec.count : Math.min(1, spec.count);
      const sheet = sceneSpec.sheets.find((item) => item.name === spec.name);
      const key = `hd2d2-${sceneId}-fx-${spec.name}`;
      const layer = this.layers.get(spec.layer);
      if (!sheet || !layer || !this.scene.textures.exists(key)) continue;
      if (!high) lowCritterCreated = true;
      for (let index = 0; index < count; index++) {
        const x = index * (WORLD_WIDTH / count) + 80;
        const y = HEIGHT * spec.y;
        const image = this.scene.add.sprite(x, y, key, 0).setScale(2);
        image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
        if (sheet.additive) image.setBlendMode(Phaser.BlendModes.ADD);
        this.addAfter(backgroundLayer, spec.layer, image);
        this.animated.push({ image, name: spec.name, layer: spec.layer, x, y, speed: spec.speed, phase: Math.random() * Math.PI * 2, hop: spec.hop ?? false, sheet, frame: 0 });
      }
    }

    for (const spec of decorativeSprites[sceneId] ?? []) {
      const sheet = sceneSpec.sheets.find((item) => item.name === spec.name);
      const key = `hd2d2-${sceneId}-fx-${spec.name}`;
      if (!sheet || !this.scene.textures.exists(key)) continue;
      for (let index = 0; index < spec.count; index++) {
        const x = index * (WORLD_WIDTH / spec.count) + 80;
        const y = HEIGHT * spec.y;
        const image = this.scene.add.sprite(x, y, key, 0).setScale(2);
        image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
        this.addAfter(backgroundLayer, spec.layer, image);
        this.animated.push({ image, name: spec.name, layer: spec.layer, x, y, speed: spec.speed, phase: Math.random() * Math.PI * 2, hop: false, sheet, frame: 0 });
      }
    }

    if (sceneId === 'frost') {
      const key = 'hd2d2-frost-fx-lantern_flicker';
      const sheet = sceneSpec.sheets.find((item) => item.name === 'lantern_flicker');
      if (sheet && this.scene.textures.exists(key)) {
        const x = 736 * 2;
        const y = HEIGHT * 1.13 - 540 * 2 + 359 * 2;
        const image = this.scene.add.sprite(x, y, key, 0).setScale(2).setBlendMode(Phaser.BlendModes.ADD);
        image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
        this.addAfter(backgroundLayer, 'mid2', image);
        this.animated.push({ image, name: 'lantern_flicker', layer: 'mid2', x, y, speed: 0, phase: 0, hop: false, sheet, frame: 0 });
      }
    }

    const floaterCount = floaterCounts[sceneId] ?? 0;
    const floaterSpec = sceneSpec.sheets.find((item) => item.name === 'floating_rock_bob');
    const floaterKey = `hd2d2-${sceneId}-fx-floating_rock_bob`;
    if (floaterSpec && this.scene.textures.exists(floaterKey)) {
      for (let index = 0; index < floaterCount; index++) {
        const x = (index + 0.5) * WORLD_WIDTH / floaterCount;
        const y = HEIGHT * (0.36 + index * 0.07);
        const image = this.scene.add.sprite(x, y, floaterKey, 0).setScale(2);
        image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
        this.addAfter(backgroundLayer, 'mid1', image);
        this.animated.push({ image, name: 'floating_rock_bob', layer: 'mid1', x, y, speed: 0, phase: Math.random() * Math.PI * 2, hop: false, sheet: floaterSpec, frame: 0 });
      }
    }
    this.createParticles(backgroundLayer, high);
    this.createAtmosphere(backgroundLayer, high);
  }

  private createParticles(backgroundLayer: Phaser.GameObjects.Layer, high: boolean): void {
    for (const spec of particleSpecs[this.sceneId]) {
      const sheet = backdropAssets[this.sceneId].sheets.find((item) => item.name === spec.name);
      const key = `hd2d2-${this.sceneId}-fx-${spec.name}`;
      if (!sheet || !this.scene.textures.exists(key)) continue;
      const count = high ? spec.high : spec.low;
      for (let index = 0; index < count; index++) {
        const image = this.scene.add.sprite(0, 0, key, 0).setScale(2);
        image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
        if (sheet.additive) image.setBlendMode(Phaser.BlendModes.ADD);
        this.addAfter(backgroundLayer, 'mid2', image);
        const particle: AmbientParticle = {
          image, spec, sheet, frame: 0,
          x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 0, phase: 0,
        };
        this.resetParticle(particle, false);
        this.particles.push(particle);
      }
    }
  }

  private resetParticle(particle: AmbientParticle, entering: boolean): void {
    const { spec } = particle;
    particle.x = Math.random() * WORLD_WIDTH;
    particle.y = spec.yRange
      ? HEIGHT * (spec.yRange[0] + Math.random() * (spec.yRange[1] - spec.yRange[0]))
      : entering && spec.mode === 'fall' ? -20 : entering && spec.mode === 'rise' ? HEIGHT + 20 : Math.random() * HEIGHT;
    particle.vx = spec.speedX ? spec.speedX[0] + Math.random() * (spec.speedX[1] - spec.speedX[0]) : 0;
    particle.vy = spec.speedY ? spec.speedY[0] + Math.random() * (spec.speedY[1] - spec.speedY[0]) : 0;
    if (spec.windX) particle.vx += spec.windX[0] + Math.random() * (spec.windX[1] - spec.windX[0]);
    particle.age = 0;
    particle.life = spec.life[0] + Math.random() * (spec.life[1] - spec.life[0]);
    particle.phase = Math.random() * Math.PI * 2;
    particle.image.setAlpha(spec.alpha?.[1] ?? 1).setPosition(particle.x, particle.y);
    if (particle.frame !== 0) {
      particle.image.setFrame(0);
      particle.frame = 0;
    }
  }

  private createAtmosphere(backgroundLayer: Phaser.GameObjects.Layer, high: boolean): void {
    const fog = fogSpecs[this.sceneId];
    const bands = high ? fog.bands : fog.bands.slice(0, 1);
    if (this.scene.textures.exists('hd2d2-common-fog')) {
      for (let index = 0; index < bands.length; index++) {
        const band = bands[index]!;
        const image = this.scene.add.tileSprite(-BACKDROP_OVERSCAN, HEIGHT * band.y,
          WORLD_WIDTH + BACKDROP_OVERSCAN * 2, HEIGHT * band.height, 'hd2d2-common-fog')
          .setOrigin(0, 0).setTint(fog.color).setAlpha(high ? fog.alpha : fog.alpha * 0.5);
        const target = index === 0 ? 'mid1' : 'mid2';
        this.addAfter(backgroundLayer, target, image);
        this.fogLayers.push({ image, band, layer: target, y: HEIGHT * band.y });
      }
    }

    if (!high || !this.scene.textures.exists('hd2d2-common-godray')) return;
    const spec = raySpecs[this.sceneId];
    const sunX = WORLD_WIDTH * spec.origin.x;
    const sunY = HEIGHT * spec.origin.y;
    for (let index = 0; index < spec.count; index++) {
      const image = this.scene.add.image(sunX, sunY, 'hd2d2-common-godray').setOrigin(0, 0.5).setScale(3)
        .setBlendMode(Phaser.BlendModes.ADD).setTint(spec.color).setAlpha(spec.alpha);
      image.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
      image.setAngle(spec.angle + (index - (spec.count - 1) / 2) * spec.spread * 25);
      this.addAfter(backgroundLayer, 'far', image);
      this.godRays.push({ image, spec, index });
    }
  }

  private overlayPosition(spec: OverlaySpec, layerSpec: LayerSpec): { x: number; y: number } {
    const scroll = this.layers.get(spec.layer)?.tilePositionX ?? 0;
    const left = this.wrap(spec.x * 2 - scroll * 2, WORLD_WIDTH);
    const top = HEIGHT * layerSpec.anchor! - layerSpec.height * layerSpec.scale;
    return { x: left, y: top + spec.y * 2 + this.verticalOffset(spec.layer) };
  }

  private verticalOffset(layer: LayerName): number {
    return this.verticalOffsets.get(layer) ?? 0;
  }

  private wrap(value: number, size: number): number {
    return ((value % size) + size) % size;
  }

  update(camera: Phaser.Cameras.Scene2D.Camera, actors: readonly { position: { x: number; y: number }; hp: number }[], delta: number, time: number, wind: { x: number; y: number }): void {
    for (const spec of layerSpecs) {
      const tile = this.layers.get(spec.name);
      if (!tile) continue;
      const parallax = spec.parallax * (this.reducedMotion ? 0.5 : 1) * (this.parallaxEnabled ? 1 : 0);
      tile.tilePositionX = Math.round(camera.scrollX * parallax / spec.scale);
      tile.tilePositionY = 0;
      const baseY = spec.anchor === null ? 0 : HEIGHT * spec.anchor;
      const verticalShift = spec.anchor === null ? 0 : Math.max(-MAX_VERTICAL_SHIFT,
        Math.min(MAX_VERTICAL_SHIFT, -camera.scrollY * parallax * 0.15));
      tile.y = baseY + verticalShift;
      this.verticalOffsets.set(spec.name, verticalShift);
    }
    for (let index = 0; index < this.clouds.length; index++) {
      const cloud = this.clouds[index]!;
      const parallax = this.parallaxEnabled ? this.reducedMotion ? 0.01 : 0.02 : 0;
      cloud.image.x = this.wrap(cloud.x + cloud.speed * time / 1000 - camera.scrollX * parallax, WORLD_WIDTH + cloud.width) - cloud.width;
    }
    if (this.grass) {
      this.grass.image.y = HEIGHT * 0.99 + this.verticalOffset('near');
      const frame = Math.floor(time * this.grass.sheet.frameRate / 1000) % this.grass.sheet.frames;
      if (frame !== this.grass.frame) {
        this.grass.image.setFrame(frame);
        this.grass.frame = frame;
      }
    }
    if (this.aurora && this.sceneId === 'frost' && this.high) {
      const motionScale = this.reducedMotion ? 0.5 : 1;
      const frame = Math.floor(time * this.aurora.sheet.frameRate * motionScale / 1000) % this.aurora.sheet.frames;
      if (frame !== this.aurora.frame) {
        this.aurora.image.setFrame(frame);
        this.aurora.frame = frame;
      }
      this.aurora.image.tilePositionX = Math.round(camera.scrollX * 0.01 * motionScale * (this.parallaxEnabled ? 1 : 0) / 3);
    }
    for (const overlay of this.overlays) {
      const position = this.overlayPosition(overlay.spec, overlay.layerSpec);
      const secondX = position.x < WORLD_WIDTH / 2 ? position.x + WORLD_WIDTH : position.x - WORLD_WIDTH;
      const frame = Math.floor(time * overlay.sheet.frameRate / 1000) % overlay.sheet.frames;
      if (frame !== overlay.frame) {
        overlay.sprites.forEach((sprite) => sprite.setFrame(frame));
        overlay.frame = frame;
      }
      for (let index = 0; index < overlay.sprites.length; index++) {
        const sprite = overlay.sprites[index]!;
        sprite.setPosition(index === 0 ? position.x : secondX, position.y);
      }
    }
    for (const item of this.emissive) {
      const layer = this.layers.get(item.layer);
      if (!layer) continue;
      item.image.tilePositionX = layer.tilePositionX;
      item.image.tilePositionY = 0;
      item.image.y = layer.y;
      const pulse = (Math.sin(time * Math.PI * 2 / item.period) + 1) / 2;
      item.image.setAlpha(item.min + (item.max - item.min) * pulse);
    }
    const step = Math.min(delta, 100) / 1000;
    for (const particle of this.particles) {
      if (!particle.image.visible) continue;
      const { spec, image } = particle;
      particle.age += delta;
      if (particle.age >= particle.life) {
        this.resetParticle(particle, true);
        continue;
      }
      if (spec.mode === 'drift') particle.x += Math.abs(particle.vx) * (wind.x ? Math.sign(wind.x) : 1) * step;
      else particle.x += (particle.vx + (spec.windX ? wind.x * 0.15 : 0)) * step;
      particle.y += particle.vy * step;
      if (spec.mode === 'fall') particle.x += Math.sin(time * 0.002 + particle.phase) * 12 * step;
      if (spec.mode === 'wander') {
        particle.x += Math.sin(time * 0.001 + particle.phase) * 8 * step;
        particle.y += Math.cos(time * 0.0013 + particle.phase) * 6 * step;
      }
      if (spec.mode === 'wander') {
        particle.x = this.wrap(particle.x, WORLD_WIDTH);
        particle.y = this.wrap(particle.y, HEIGHT);
      }
      if (particle.y < -32 || particle.y > HEIGHT + 32 || particle.x < -48 || particle.x > WORLD_WIDTH + 48) {
        this.resetParticle(particle, true);
        continue;
      }
      const progress = particle.age / particle.life;
      const edgeFade = Math.min(1, progress * 5, (1 - progress) * 5);
      const alphaRange = spec.alpha ?? DEFAULT_PARTICLE_ALPHA;
      const twinkle = spec.mode === 'twinkle' || spec.mode === 'wander' ? (Math.sin(time * 0.006 + particle.phase) + 1) / 2 : 1;
      image.setPosition(particle.x, particle.y)
        .setAlpha((alphaRange[0] + (alphaRange[1] - alphaRange[0]) * twinkle) * edgeFade);
      const frame = Math.floor(time * particle.sheet.frameRate / 1000 + particle.phase) % particle.sheet.frames;
      if (frame !== particle.frame) {
        image.setFrame(frame);
        particle.frame = frame;
      }
    }
    for (const fog of this.fogLayers) {
      const motionScale = this.reducedMotion ? 0.5 : 1;
      fog.image.tilePositionX = Math.round(time * fog.band.speed * motionScale / 1000 - camera.scrollX * fog.band.parallax * motionScale * (this.parallaxEnabled ? 1 : 0));
      fog.image.y = fog.y + this.verticalOffset(fog.layer);
    }
    for (const ray of this.godRays) {
      const phase = time * 0.001 + ray.index;
      ray.image.setAngle(ray.spec.angle + (ray.index - (ray.spec.count - 1) / 2) * ray.spec.spread * 25 + Math.sin(phase) * ray.spec.sway)
        .setAlpha(ray.spec.alpha * (0.78 + 0.22 * (Math.sin(phase * 0.7) + 1) / 2));
    }
    for (const item of this.animated) {
      const tile = this.layers.get(item.layer);
      const scroll = tile ? tile.tilePositionX * 2 : 0;
      const bob = item.name === 'floating_rock_bob' ? Math.sin(time * 0.001 + item.phase) * 5 : 0;
      const hop = item.hop ? Math.max(0, Math.sin(time * 0.006 + item.phase)) * 9 : 0;
      item.image.x = this.wrap(item.x + item.speed * time / 1000 - scroll, WORLD_WIDTH);
      item.image.y = item.y + bob - hop + this.verticalOffset(item.layer);
      const frame = Math.floor(time * item.sheet.frameRate / 1000 + item.phase) % item.sheet.frames;
      if (frame !== item.frame) {
        item.image.setFrame(frame);
        item.frame = frame;
      }
      if (item.speed < 0) item.image.setFlipX(true);
    }
    if (!this.front) return;
    const behind = actors.some((actor) => actor.hp > 0 && (actor.position.y - camera.scrollY) * camera.zoom > HEIGHT * 0.74);
    this.front.setAlpha(behind ? 0.35 : 1);
  }
}