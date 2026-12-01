import Phaser from 'phaser';
import { effectiveQuality, state } from '../config/matchConfig';
import type { BiomeDef, BiomeOverlaySpec, FogBand, ParticleSpec, RaySpec } from './biomes';
import type { Hd2d2SceneId } from './hd2d2Scenes';
import { biomeParticleSheet, biomeTextureId, prepareBiomeAssets } from './biomeDerive';
import { viewRandom } from './viewRandom';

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

function attachNormalMap(scene: Phaser.Scene, sceneId: string, spec: LayerSpec, texture: Phaser.Textures.Texture, high: boolean): void {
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

type SheetSpec = { name: string; width: number; height: number; frames: number; frameRate: number; additive?: boolean };
type CloudSpec = { name: string; width: number; height: number };
type OverlaySpec = BiomeOverlaySpec;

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
  private readonly backgroundLayer: Phaser.GameObjects.Layer;
  private front: Phaser.GameObjects.TileSprite | null = null;
  private extraLayer: Phaser.GameObjects.TileSprite | null = null;
  private readonly clouds: Cloud[] = [];
  private readonly animated: AnimatedSprite[] = [];
  private readonly overlays: Overlay[] = [];
  private readonly emissive: EmissiveOverlay[] = [];
  private readonly particles: AmbientParticle[] = [];
  private readonly fogLayers: FogLayer[] = [];
  private readonly godRays: GodRay[] = [];
  private stormFlash: Phaser.GameObjects.Rectangle | null = null;
  private stormFlashNextAt = 0;
  private stormFlashUntil = 0;
  private grass: { image: Phaser.GameObjects.TileSprite; sheet: SheetSpec; frame: number } | null = null;
  private aurora: { image: Phaser.GameObjects.TileSprite; sheet: SheetSpec; frame: number } | null = null;
  private readonly biome: BiomeDef;
  private readonly sceneId: Hd2d2SceneId;
  private readonly textureId: string;
  private readonly lightingEnabled: boolean;
  private parallaxEnabled = true;
  private particleDensity = 100;
  private qualityParticleScale = 1;

  constructor(
    private readonly scene: Phaser.Scene,
    biome: BiomeDef,
    backgroundLayer: Phaser.GameObjects.Layer,
    foregroundLayer: Phaser.GameObjects.Layer,
    lighting = true,
  ) {
    this.biome = biome;
    this.sceneId = biome.base;
    this.textureId = biomeTextureId(biome);
    this.backgroundLayer = backgroundLayer;
    this.lightingEnabled = lighting;
    this.available = layerSpecs.every(({ name }) => scene.textures.exists(this.layerTextureKey(name)) || scene.textures.exists(`hd2d2-${this.sceneId}-${name}`));
    this.high = effectiveQuality(scene.game) === 'high';
    if (!this.available) return;

    const high = this.high;
    for (const spec of layerSpecs) {
      const key = this.layerTextureKey(spec.name);
      const texture = scene.textures.get(key);
      if (lighting) attachNormalMap(scene, this.normalSceneId(spec.name), spec, texture, high);
      const tile = scene.add.tileSprite(-BACKDROP_OVERSCAN / spec.scale, spec.anchor === null ? 0 : HEIGHT * spec.anchor,
        spec.width + BACKDROP_OVERSCAN * 2 / spec.scale, spec.height, key)
        .setOrigin(0, spec.anchor === null ? 0 : 1)
        .setScale(spec.scale)
        .setTint(!high ? ambientTint(this.biome.lighting.ambient) : spec.name === 'far' ? this.biome.farTint : 0xffffff);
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
      if (spec.name === 'mid2') this.createExtraLayer(backgroundLayer, high);
    }
    this.createEmissive(backgroundLayer, this.sceneId);
    this.createAnimatedLayers(backgroundLayer, this.sceneId, high);
  }

  private layerTextureKey(layer: LayerName): string {
    const derivedKey = `hd2d2-${this.textureId}-${layer}`;
    return this.scene.textures.exists(derivedKey) ? derivedKey : `hd2d2-${this.sceneId}-${layer}`;
  }

  private normalSceneId(layer: LayerName): string {
    const biomeNormal = `hd2d2-${this.textureId}-${layer}-normal`;
    return this.scene.textures.exists(biomeNormal) ? this.textureId : this.sceneId;
  }

  private fxKey(name: string): string {
    const derived = `hd2d2-${this.textureId}-fx-${name}`;
    return this.scene.textures.exists(derived) ? derived : `hd2d2-${this.sceneId}-fx-${name}`;
  }

  private fxSheet(name: string): SheetSpec | undefined {
    return biomeParticleSheet(this.biome, name) ?? backdropAssets[this.sceneId].sheets.find((sheet) => sheet.name === name);
  }

  private createExtraLayer(backgroundLayer: Phaser.GameObjects.Layer, high: boolean): void {
    if (!high || !this.biome.extraLayer) return;
    if (this.extraLayer) { this.extraLayer.setVisible(true); return; }
    const key = `hd2d2-${this.textureId}-extra`;
    if (!this.scene.textures.exists(key)) return;
    const tile = this.scene.add.tileSprite(-BACKDROP_OVERSCAN / 2, HEIGHT * 1.13,
      960 + BACKDROP_OVERSCAN, 540, key).setOrigin(0, 1).setScale(2);
    tile.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    if (this.lightingEnabled && this.scene.game.renderer.type === Phaser.WEBGL) tile.setPipeline('Light2D');
    backgroundLayer.addAt(tile, backgroundLayer.getIndex(this.layers.get('mid2')!) + 1);
    this.extraLayer = tile;
  }

  applyLowTint(highlightTint: number): void {
    if (!this.available) return;
    const ambient = ambientTint(this.biome.lighting.ambient);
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
    if (high && this.biome.extraLayer && !this.extraLayer) {
      void prepareBiomeAssets(this.scene, this.biome, true).then(() => {
        if (this.high && this.scene.sys.isActive()) this.createExtraLayer(this.backgroundLayer, true);
      });
    }
    this.qualityParticleScale = high ? 1 : 0.5;
    for (const spec of layerSpecs) {
      const layer = this.layers.get(spec.name);
      if (!layer) continue;
      if (high) {
        attachNormalMap(this.scene, this.normalSceneId(spec.name), spec, layer.texture, this.lightingEnabled);
        layer.setTint(spec.name === 'far' ? this.biome.farTint : 0xffffff);
        if (this.lightingEnabled && spec.lit && this.scene.game.renderer.type === Phaser.WEBGL) layer.setPipeline('Light2D');
      } else layer.resetPipeline();
    }
    if (!high) this.applyLowTint(this.biome.lighting.grade.highlightTint);
    this.godRays.forEach((ray) => ray.image.setVisible(high));
    this.fogLayers.forEach((fog, index) => {
      fog.image.setVisible(high || index === 0);
      fog.image.setAlpha(this.biome.fog.alpha * (high ? 1 : index === 0 ? 0.5 : 0));
    });
    this.updateParticleVisibility();
    this.aurora?.image.setVisible(high);
    this.extraLayer?.setVisible(high);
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
    for (const pulse of this.biome.pulses ?? []) {
      const base = this.layers.get(pulse.layer);
      const biomeKey = `hd2d2-${this.textureId}-${pulse.layer}-emissive`;
      const baseKey = `hd2d2-${sceneId}-${pulse.layer}-emissive`;
      const key = this.scene.textures.exists(biomeKey) ? biomeKey : baseKey;
      if (!base || !this.scene.textures.exists(key)) continue;
      const spec = layerSpecs.find((layer) => layer.name === pulse.layer)!;
      const image = this.scene.add.tileSprite(-BACKDROP_OVERSCAN / spec.scale, base.y,
        spec.width + BACKDROP_OVERSCAN * 2 / spec.scale, spec.height, key).setOrigin(0, 1).setScale(spec.scale)
        .setBlendMode(Phaser.BlendModes.ADD);
      if (this.textureId !== this.sceneId && key === baseKey) image.setTint(this.biome.lighting.glow);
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
      const derivedKey = `hd2d2-${this.textureId}-fx-${cloud.name}`;
      const key = this.scene.textures.exists(derivedKey) ? derivedKey : `hd2d2-${sceneId}-fx-${cloud.name}`;
      if (!this.scene.textures.exists(key)) return;
      const x = index * 650 - cloud.width;
      const image = this.scene.add.image(x, HEIGHT * (0.1 + index * 0.09), key).setOrigin(0, 0.5).setScale(2).setAlpha(0.85);
      if (this.textureId !== sceneId && key !== derivedKey) image.setTint(this.biome.farTint);
      image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      backgroundLayer.addAt(image, Math.max(1, backgroundLayer.getIndex(this.layers.get('far')!) - 1));
      this.clouds.push({ image, x, width: cloud.width * 2, speed: 4 + index * 3 });
    });

    if (sceneId === 'frost') {
      const key = this.fxKey('aurora');
      const sheet = this.fxSheet('aurora');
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
    const grassSpec = this.fxSheet(grassName);
    const grassKey = this.fxKey(grassName);
    if (grassSpec && this.scene.textures.exists(grassKey)) {
      const image = this.scene.add.tileSprite(-BACKDROP_OVERSCAN / 2, HEIGHT * 0.99,
        960 + BACKDROP_OVERSCAN, grassSpec.height, grassKey)
        .setOrigin(0, 1).setScale(2);
      if (this.textureId !== sceneId && grassKey === `hd2d2-${sceneId}-fx-${grassName}`) image.setTint(this.biome.farTint);
      image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.addAfter(backgroundLayer, 'near', image);
      this.grass = { image, sheet: grassSpec, frame: 0 };
    }

    for (const spec of this.biome.overlays ?? []) {
      if (spec.ripples && !high) continue;
      const sheet = this.fxSheet(spec.name);
      const key = this.fxKey(spec.name);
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
    for (const spec of this.biome.critters ?? []) {
      if (!high && lowCritterCreated) continue;
      const count = high ? spec.count : Math.min(1, spec.count);
      const sheet = this.fxSheet(spec.name);
      const key = this.fxKey(spec.name);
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

    for (const spec of this.biome.decorativeSprites ?? []) {
      const sheet = this.fxSheet(spec.name);
      const key = this.fxKey(spec.name);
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
      const key = this.fxKey('lantern_flicker');
      const sheet = this.fxSheet('lantern_flicker');
      if (sheet && this.scene.textures.exists(key)) {
        const x = 736 * 2;
        const y = HEIGHT * 1.13 - 540 * 2 + 359 * 2;
        const image = this.scene.add.sprite(x, y, key, 0).setScale(2).setBlendMode(Phaser.BlendModes.ADD);
        image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
        this.addAfter(backgroundLayer, 'mid2', image);
        this.animated.push({ image, name: 'lantern_flicker', layer: 'mid2', x, y, speed: 0, phase: 0, hop: false, sheet, frame: 0 });
      }
    }

    const floaterCount = this.biome.floaters ?? 0;
    const floaterSpec = this.fxSheet('floating_rock_bob');
    const floaterKey = this.fxKey('floating_rock_bob');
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
    for (const spec of this.biome.particles) {
      const sheet = backdropAssets[this.sceneId].sheets.find((item) => item.name === spec.name);
      const key = `hd2d2-${this.textureId}-fx-${spec.name}`;
      const fallbackKey = `hd2d2-${this.sceneId}-fx-${spec.name}`;
      const particleSheet = biomeParticleSheet(this.biome, spec.name);
      const textureKey = this.scene.textures.exists(key) ? key : fallbackKey;
      const sheetData = particleSheet ?? sheet;
      if (!sheetData || !this.scene.textures.exists(textureKey)) continue;
      const count = high ? spec.high : spec.low;
      for (let index = 0; index < count; index++) {
        const image = this.scene.add.sprite(0, 0, textureKey, 0).setScale(2);
        image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
        if (sheetData.additive) image.setBlendMode(Phaser.BlendModes.ADD);
        this.addAfter(backgroundLayer, 'mid2', image);
        const particle: AmbientParticle = {
          image, spec, sheet: sheetData, frame: 0,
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
    const fog = this.biome.fog;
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

    if (this.biome.lightning) {
      this.stormFlash = this.scene.add.rectangle(0, 0, WORLD_WIDTH, HEIGHT, this.biome.lightning.color, 1)
        .setOrigin(0).setAlpha(0).setVisible(false).setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD);
      backgroundLayer.add(this.stormFlash);
      this.stormFlashNextAt = this.scene.time.now + 8000 + viewRandom() * 7000;
    }
    if (!high || !this.scene.textures.exists('hd2d2-common-godray')) return;
    const spec = this.biome.rays;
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
    if (this.extraLayer) {
      const parallax = 0.22 * (this.reducedMotion ? 0.5 : 1) * (this.parallaxEnabled ? 1 : 0);
      this.extraLayer.tilePositionX = Math.round(camera.scrollX * parallax / 2);
      this.extraLayer.y = HEIGHT * 1.13 + this.verticalOffset('mid2');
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
      const windDrift = wind.x * 0.15;
      if (spec.mode === 'drift') particle.x += (Math.abs(particle.vx) * (wind.x ? Math.sign(wind.x) : 1) + windDrift) * step;
      else particle.x += (particle.vx + (spec.windX || spec.mode === 'fall' ? windDrift : 0)) * step;
      particle.y += particle.vy * step;
      if (spec.name === 'rain_streak') image.setRotation(-Math.atan2(windDrift, particle.vy));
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
    this.updateStormFlash(time);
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

  private updateStormFlash(time: number): void {
    if (!this.stormFlash) return;
    if (this.reducedMotion || state.settings.flashReduction) {
      this.stormFlash.setVisible(false);
      this.stormFlashUntil = 0;
      this.stormFlashNextAt = time + 8000 + viewRandom() * 7000;
      return;
    }
    if (this.stormFlashUntil && time >= this.stormFlashUntil) {
      this.stormFlash.setVisible(false);
      this.stormFlashUntil = 0;
    }
    if (time >= this.stormFlashNextAt) {
      this.stormFlash.setAlpha(0.1).setVisible(true);
      this.stormFlashUntil = time + 95;
      this.stormFlashNextAt = time + 8000 + viewRandom() * 7000;
    }
  }
}