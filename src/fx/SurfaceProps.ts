import Phaser from 'phaser';
import { surfaceRadius } from '../planet';
import type { TerrainBitmap } from '../terrain/TerrainBitmap';
import { flatBendOffset, type FlatTerrainDef } from '../terrain/flat';
import type { Vec2 } from '../weapons/types';
import type { LightRig } from './LightRig';
import type { BiomeDef } from './biomes';
import { biomeTextureId } from './biomeDerive';

type PropFrame = { pivot?: { x: number; y: number } };
type PropsData = { frames?: Record<string, PropFrame> };
type ProtectedPosition = Vec2 & { planetIndex?: number };
type GlowSource = { id: string; pos: Vec2 };
type SurfaceProp = {
  planet: TerrainBitmap;
  planetIndex: number;
  angle: number;
  ground: Vec2;
  up: Vec2;
  image: Phaser.GameObjects.Image;
  emissive: Phaser.GameObjects.Image | null;
  glow: GlowSource | null;
  floating: boolean;
  offset: number;
  phase: number;
  hidden: boolean;
  falling: boolean;
  fallTime: number;
};

const TAU = Math.PI * 2;
const RESERVED_ANGLE = 6 * Math.PI / 180;

function randomForSeed(seed: number): () => number {
  let state = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function angleDistance(a: number, b: number): number {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

export class SurfaceProps {
  readonly glowSources: GlowSource[] = [];
  private readonly props: SurfaceProp[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly worldLayer: Phaser.GameObjects.Layer,
    planets: readonly TerrainBitmap[],
    private readonly lightRig: LightRig,
    protectedPositions: readonly ProtectedPosition[] = [],
    waterLevel?: number,
    biome?: BiomeDef,
  ) {
    planets.forEach((planet, planetIndex) => this.createPlanetProps(planet, planetIndex, protectedPositions, waterLevel, biome));
  }

  private createPlanetProps(planet: TerrainBitmap, planetIndex: number, protectedPositions: readonly ProtectedPosition[], waterLevel?: number, biome?: BiomeDef): void {
    const sceneId = biome ? biomeTextureId(biome) : planet.artScene;
    const key = `hd2d2-${sceneId}-props`;
    const data = this.scene.registry.get(`hd2d2-${sceneId}-props-data`) as PropsData | undefined;
    if (!this.scene.textures.exists(key) || !data?.frames) return;
    const frames = Object.keys(data.frames);
    if (frames.length === 0) return;
    const baseFrames = frames.filter((frame) => !frame.startsWith('proc_'));
    const proceduralFrames = frames.filter((frame) => frame.startsWith('proc_'));
    const random = randomForSeed(planet.seed);
    const surfaceSamples = planet.isFlat ? planet.surfaceSamples(360, planet.seed, waterLevel)
      : planet.shape.kind === 'round' ? null : planet.surfaceSamples(360, planet.seed);
    const targetCount = 6 + Math.floor(random() * 7);
    const emissiveKey = `hd2d2-${sceneId}-props-emissive`;
    const canGlow = this.scene.textures.exists(emissiveKey);
    let placed = 0;
    let attempts = 0;

    while (placed < targetCount && attempts < targetCount * 12) {
      let angle = random() * TAU;
      attempts++;
      const sample = surfaceSamples?.[Math.floor(angle / TAU * surfaceSamples.length)];
      if (planet.isFlat && !sample) continue;
      if (sample) {
        const corePoint = planet.closestCorePoint(sample.point);
        angle = Math.atan2(sample.point.y - corePoint.y, sample.point.x - corePoint.x);
      }
      if (!planet.isFlat && this.isReservedAngle(planet, angle, protectedPositions)) continue;
      if (planet.isFlat && sample && protectedPositions.some((position) => Math.hypot(position.x - sample.point.x, position.y - sample.point.y) < 70)) continue;
      const chooseProcedural = proceduralFrames.length > 0 && random() > (biome?.props?.baseMix ?? 1);
      const availableFrames = chooseProcedural ? proceduralFrames : baseFrames.length ? baseFrames : frames;
      const frameName = availableFrames[Math.floor(random() * availableFrames.length)]!;
      const floating = frameName.startsWith('floating_') || frameName.includes('leaf') || frameName.includes('drop');
      let ground: Vec2;
      if (planet.isFlat) {
        ground = sample?.point ?? planet.center;
      } else if (planet.shape.kind === 'round') {
        const radius = surfaceRadius(angle, planet.seed, planet.preset, planet.radiusScale);
        const groundRadius = Math.max(planet.coreRadius + 2, radius - 4);
        ground = { x: planet.center.x + Math.cos(angle) * groundRadius, y: planet.center.y + Math.sin(angle) * groundRadius };
      } else {
        const point = sample?.point ?? planet.center;
        const sampleUp = sample?.up ?? { x: 0, y: -1 };
        ground = { x: point.x - sampleUp.x * 4, y: point.y - sampleUp.y * 4 };
      }
      const up = planet.isFlat ? new Phaser.Math.Vector2(0, -1) : planet.normalAt(ground, new Phaser.Math.Vector2());
      const offset = floating ? 20 + random() * 40 : 0;
      const x = ground.x + up.x * offset;
      const y = ground.y + up.y * offset;
      const pivot = data.frames[frameName]?.pivot;
      const originX = pivot?.x ?? 0.5;
      const originY = pivot?.y ?? (floating ? 0.5 : 1);
      const rotation = Math.atan2(up.y, up.x) + Math.PI / 2;
      const image = this.scene.add.image(x, y, key, frameName).setOrigin(originX, originY).setScale(1.5).setRotation(rotation);
      image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.worldLayer.add(image);
      this.lightRig.apply(image);

      let emissive: Phaser.GameObjects.Image | null = null;
      if (canGlow) {
        emissive = this.scene.add.image(x, y, emissiveKey, frameName).setOrigin(originX, originY).setScale(1.5)
          .setRotation(rotation).setBlendMode(Phaser.BlendModes.ADD);
        emissive.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
        this.worldLayer.add(emissive);
      }
      const likelyGlow = /mushroom|lantern|crystal|glow|firefly|seed/i.test(frameName);
      const glow = likelyGlow && canGlow ? { id: `prop-${planet.seed}-${placed}`, pos: { x, y } } : null;
      if (glow) this.glowSources.push(glow);
      this.props.push({
        planet, planetIndex, angle, ground, up: { x: up.x, y: up.y }, image, emissive, glow, floating, offset,
        phase: random() * TAU, hidden: false, falling: false, fallTime: 0,
      });
      placed++;
    }
  }

  private isReservedAngle(planet: TerrainBitmap, angle: number, positions: readonly ProtectedPosition[]): boolean {
    for (const position of positions) {
      const corePoint = planet.shape.kind === 'round' ? planet.center : planet.closestCorePoint(position);
      const dx = position.x - corePoint.x;
      const dy = position.y - corePoint.y;
      const radialDistance = Math.hypot(dx, dy);
      if (radialDistance < planet.coreRadius || radialDistance > planet.gravityRadius + 240) continue;
      if (angleDistance(angle, Math.atan2(dy, dx)) < RESERVED_ANGLE) return true;
    }
    return false;
  }

  excludePositions(positions: readonly ProtectedPosition[]): void {
    for (const prop of this.props) {
      for (const position of positions) {
        if (position.planetIndex !== undefined && position.planetIndex !== prop.planetIndex) continue;
        if (prop.planet.isFlat) {
          if (Math.hypot(position.x - prop.ground.x, position.y - prop.ground.y) >= 70) continue;
          prop.hidden = true;
          prop.image.setVisible(false);
          prop.emissive?.setVisible(false);
          if (prop.glow) { prop.glow.pos.x = -10000; prop.glow.pos.y = -10000; }
          break;
        }
        const corePoint = prop.planet.shape.kind === 'round' ? prop.planet.center : prop.planet.closestCorePoint(position);
        const dx = position.x - corePoint.x;
        const dy = position.y - corePoint.y;
        const distance = Math.hypot(dx, dy);
        if (distance < prop.planet.coreRadius || distance > prop.planet.gravityRadius + 240) continue;
        if (angleDistance(prop.angle, Math.atan2(dy, dx)) >= RESERVED_ANGLE) continue;
        prop.hidden = true;
        prop.image.setVisible(false);
        prop.emissive?.setVisible(false);
        if (prop.glow) { prop.glow.pos.x = -10000; prop.glow.pos.y = -10000; }
        break;
      }
    }
  }

  translatePlanet(planetIndex: number, dx: number, dy: number): void {
    for (const prop of this.props) {
      if (prop.planetIndex !== planetIndex) continue;
      prop.ground.x += dx; prop.ground.y += dy;
      prop.image.x += dx; prop.image.y += dy;
      if (prop.emissive) { prop.emissive.x += dx; prop.emissive.y += dy; }
      if (prop.glow && !prop.hidden) { prop.glow.pos.x += dx; prop.glow.pos.y += dy; }
    }
  }

  bendFlat(previous: FlatTerrainDef['bend'], next: FlatTerrainDef['bend']): void {
    for (const prop of this.props) {
      const bounds = prop.planet.flatBounds;
      if (!bounds) continue;
      const dy = flatBendOffset(prop.ground.x, next, bounds.left) - flatBendOffset(prop.ground.x, previous, bounds.left);
      prop.ground.y += dy;
      prop.image.y += dy;
      if (prop.emissive) prop.emissive.y += dy;
      if (prop.glow && !prop.hidden) prop.glow.pos.y += dy;
    }
  }

  update(delta: number, time: number): void {
    for (const prop of this.props) {
      if (prop.hidden) continue;
      if (!prop.falling && !prop.planet.isSolidAt(prop.ground.x, prop.ground.y)) prop.falling = true;
      if (prop.falling) prop.fallTime += delta;
      const fallDistance = prop.falling ? prop.fallTime * 0.06 : 0;
      const bob = prop.floating && !prop.falling ? Math.sin(time * 0.001 + prop.phase) * 4 : 0;
      const x = prop.ground.x + prop.up.x * (prop.offset + bob - fallDistance);
      const y = prop.ground.y + prop.up.y * (prop.offset + bob - fallDistance);
      const alpha = prop.falling ? Phaser.Math.Clamp(1 - prop.fallTime / 200, 0, 1) : 1;
      prop.image.setPosition(x, y).setAlpha(alpha);
      prop.emissive?.setPosition(x, y).setAlpha(alpha);
      if (prop.glow) { prop.glow.pos.x = x; prop.glow.pos.y = y; }
      if (prop.falling && prop.fallTime >= 200) {
        prop.hidden = true;
        prop.image.setVisible(false);
        prop.emissive?.setVisible(false);
        if (prop.glow) { prop.glow.pos.x = -10000; prop.glow.pos.y = -10000; }
      }
    }
  }
}