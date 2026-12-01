import Phaser from 'phaser';
import { effectiveQuality, type PlanetPreset } from '../config/matchConfig';
import { baseRadius, surfaceRadius } from '../planet';
import { matchRandom } from '../game/Random';
import type { Vec2 } from '../weapons/types';
import { hd2d2Scenes, sceneForPreset, type Hd2d2SceneId } from '../fx/hd2d2Scenes';
import type { BiomeDef } from '../fx/biomes';
import { biomeTextureId } from '../fx/biomeDerive';
import { presets } from './presets';
import { boundsForShape, capsuleRadius, closestCorePoint, coreForShape, shapeSurfaceRadius, type PlanetShape, type ShapeBounds, type ShapeCore } from './shapes';
import { flatBendOffset, flatSurfaceAt, offsetFlatLand, rasterizeFlatTerrain, type FlatTerrainDef } from './flat';

type TexturePixels = { data: Uint8ClampedArray; width: number; height: number };
type TerrainArt = { inner: TexturePixels; crust: TexturePixels; innerNormal: TexturePixels | null; crustNormal: TexturePixels | null };

const MATERIAL_EMPTY = 0;
const MATERIAL_DIRT = 1;
const MATERIAL_PACKED = 2;
const MATERIAL_ICE = 3;
const MATERIAL_METAL = 4;
const PACKED_CARVE_THRESHOLD = 34;
const ICE_CARVE_BONUS = 1.16;

const texturePixels = new WeakMap<Phaser.Textures.Texture, TexturePixels>();
let textureId = 0;

function pixelsForTexture(scene: Phaser.Scene, key: string): TexturePixels | null {
  if (!scene.textures.exists(key)) return null;
  const texture = scene.textures.get(key);
  const cached = texturePixels.get(texture);
  if (cached) return cached;
  try {
    const source = texture.getSourceImage();
    if (!(source instanceof HTMLImageElement) && !(source instanceof HTMLCanvasElement)) return null;
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(source, 0, 0);
    const image = context.getImageData(0, 0, source.width, source.height);
    const pixels = { data: image.data, width: source.width, height: source.height };
    texturePixels.set(texture, pixels);
    return pixels;
  } catch {
    return null;
  }
}

function wrapped(value: number, size: number): number {
  return ((value % size) + size) % size;
}

function wrappedIndex(value: number, size: number): number {
  return (size & (size - 1)) === 0 ? value & (size - 1) : wrapped(value, size);
}

export class TerrainBitmap {
  private readonly size: number;
  private readonly height: number;
  private readonly cellSize: number;
  private left: number;
  private top: number;
  readonly coreRadius: number;
  readonly gravityRadius: number;
  readonly gravityStrength: number;
  readonly caveDensity: number;
  readonly cavePocket?: number;
  readonly radiusScale: number;
  readonly shape: PlanetShape;
  readonly core: ShapeCore;
  readonly shapeBounds: ShapeBounds;
  private readonly boundsRadius: number;
  private readonly coreDx: number;
  private readonly coreDy: number;
  private readonly coreLengthSquared: number;
  private biteCenterX: number;
  private biteCenterY: number;
  private readonly biteRadiusSquared: number;
  private readonly flatTerrain: FlatTerrainDef | null;
  private readonly cells: Uint8Array;
  private readonly details: Uint8Array;
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly terrainArt: TerrainArt | null;
  readonly artScene: Hd2d2SceneId;
  readonly biome: BiomeDef | undefined;
  private readonly normalCanvas: HTMLCanvasElement | null;
  private readonly normalContext: CanvasRenderingContext2D | null;
  private readonly surfaceByDegree: Float32Array;
  readonly image: Phaser.GameObjects.Image;
  readonly carves: { x: number; y: number; radius: number }[] = [];

  get isFlat(): boolean { return this.flatTerrain !== null; }
  get flatBounds(): { left: number; top: number; width: number; height: number } | null {
    return this.flatTerrain ? { left: this.left, top: this.top, width: this.flatTerrain.bounds.width, height: this.flatTerrain.bounds.height } : null;
  }

  constructor(scene: Phaser.Scene, readonly center: Vec2, readonly seed: number, readonly preset: PlanetPreset, scale = 1, resolution = 1, options: { gravityStrength?: number; caveDensity?: number; cavePocket?: number; radiusScale?: number; shape?: PlanetShape; flat?: FlatTerrainDef; biome?: BiomeDef } = {}) {
    this.biome = options.biome;
    this.flatTerrain = options.flat ? {
      ...options.flat,
      pieces: offsetFlatLand(options.flat.pieces, center.x - options.flat.bounds.width / 2, center.y - options.flat.bounds.height / 2),
    } : null;
    this.radiusScale = options.radiusScale ?? 1;
    this.shape = options.shape ?? { kind: 'round' };
    this.coreRadius = this.flatTerrain ? 0 : baseRadius[preset] * this.radiusScale * 0.25;
    this.gravityRadius = this.flatTerrain ? Math.max(this.flatTerrain.bounds.width, this.flatTerrain.bounds.height) / 2 : this.shape.kind === 'ellipse' ? baseRadius[preset] * this.radiusScale / Math.sqrt(Math.max(1, this.shape.aspect)) : baseRadius[preset] * this.radiusScale;
    this.core = this.flatTerrain ? { a: center, b: center } : coreForShape(this.shape, center, baseRadius[preset] * this.radiusScale);
    this.coreDx = this.core.b.x - this.core.a.x;
    this.coreDy = this.core.b.y - this.core.a.y;
    this.coreLengthSquared = this.coreDx * this.coreDx + this.coreDy * this.coreDy;
    if (this.shape.kind === 'bitten') {
      const biteCenterDistance = baseRadius[preset] * this.radiusScale * (1 + this.shape.radius - this.shape.depth);
      const biteRadius = baseRadius[preset] * this.radiusScale * this.shape.radius;
      this.biteCenterX = center.x + Math.cos(this.shape.angle) * biteCenterDistance;
      this.biteCenterY = center.y + Math.sin(this.shape.angle) * biteCenterDistance;
      this.biteRadiusSquared = biteRadius * biteRadius;
    } else {
      this.biteCenterX = center.x;
      this.biteCenterY = center.y;
      this.biteRadiusSquared = 0;
    }
    const shapeBounds = this.flatTerrain ? {
      halfWidth: this.flatTerrain.bounds.width / 2,
      halfHeight: this.flatTerrain.bounds.height / 2,
      radius: Math.hypot(this.flatTerrain.bounds.width, this.flatTerrain.bounds.height) / 2,
    } : boundsForShape(this.shape, baseRadius[preset], this.radiusScale);
    this.shapeBounds = shapeBounds;
    this.boundsRadius = shapeBounds.radius;
    this.gravityStrength = options.gravityStrength ?? presets[preset].gravityStrength;
    this.caveDensity = options.caveDensity ?? presets[preset].caves;
    this.cavePocket = options.cavePocket;
    this.surfaceByDegree = new Float32Array(360);
    if (this.shape.kind === 'round') {
      for (let degree = 0; degree < this.surfaceByDegree.length; degree++) {
        this.surfaceByDegree[degree] = surfaceRadius(degree * Math.PI / 180, seed, preset, this.radiusScale);
      }
    }
    let half = 0;
    if (this.flatTerrain) {
      this.cellSize = Math.max(1 / resolution, this.flatTerrain.bounds.width / 2048, this.flatTerrain.bounds.height / 2048);
      this.size = Math.min(2048, Math.max(1, Math.ceil(this.flatTerrain.bounds.width / this.cellSize)));
      this.height = Math.min(2048, Math.max(1, Math.ceil(this.flatTerrain.bounds.height / this.cellSize)));
      this.left = center.x - this.flatTerrain.bounds.width / 2;
      this.top = center.y - this.flatTerrain.bounds.height / 2;
    } else {
      half = this.shape.kind === 'round' ? this.gravityRadius + Math.max(12, 40 * this.radiusScale) : Math.max(shapeBounds.halfWidth, shapeBounds.halfHeight);
      this.size = Math.min(2048, Math.ceil((half * 2 + 1) * resolution));
      this.height = this.size;
      this.cellSize = (half * 2 + 1) / this.size;
      this.left = center.x - half;
      this.top = center.y - half;
    }
    this.cells = new Uint8Array(this.size * this.height);
    this.details = new Uint8Array(this.cells.length);
    if (this.flatTerrain) {
      rasterizeFlatTerrain(this.cells, this.size, this.height, this.left, this.top, this.cellSize, this.flatTerrain.pieces, seed, this.flatTerrain.bend);
    } else {
      for (let y = 0; y < this.size; y++) {
        const dy = y * this.cellSize - half;
        const caveRowNoise = Math.sin(dy * 0.026 - seed * 0.7);
        for (let x = 0; x < this.size; x++) {
          const dx = x * this.cellSize - half;
          const distance = Math.hypot(dx, dy);
          const surface = this.shape.kind === 'round' ? surfaceRadius(Math.atan2(dy, dx), seed, preset, this.radiusScale) : this.shape.kind === 'capsule' ? this.capsuleSurfaceAt(center.x + dx, center.y + dy) : shapeSurfaceRadius(Math.atan2(dy, dx), seed, preset, this.radiusScale, this.shape);
          const pointX = center.x + dx;
          const pointY = center.y + dy;
          const coreT = this.shape.kind === 'round' ? 0 : this.coreTAt(pointX, pointY);
          const coreX = this.shape.kind === 'round' ? center.x : this.core.a.x + this.coreDx * coreT;
          const coreY = this.shape.kind === 'round' ? center.y : this.core.a.y + this.coreDy * coreT;
          const coreDistance = this.shape.kind === 'round' ? distance : Math.hypot(pointX - coreX, pointY - coreY);
          const shapeDistance = this.shape.kind === 'capsule' ? coreDistance : distance;
          const noise = (Math.sin(dx * 0.025 + seed) * caveRowNoise + Math.sin(dx * 0.047 + dy * 0.034 + seed * 0.3)) / 2;
          const cave = coreDistance > this.coreRadius + 10 * this.radiusScale && coreDistance < surface - 45 * this.radiusScale && noise > this.caveDensity;
          const centralCave = this.cavePocket !== undefined && distance <= baseRadius[preset] * this.radiusScale * this.cavePocket;
          const bite = this.shape.kind === 'bitten' && this.isInsideBiteAt(pointX, pointY);
          if (shapeDistance <= surface && !cave && !centralCave && !bite) this.cells[y * this.size + x] = 1;
        }
      }
    }
    this.paintMaterials();
    if (!this.flatTerrain) this.makeSurfaceDetails();
    const sceneId = options.biome?.base ?? sceneForPreset(preset);
    const artTextureId = options.biome ? biomeTextureId(options.biome) : sceneId;
    this.artScene = sceneId;
    const inner = resolution === 1 ? pixelsForTexture(scene, `hd2d2-terrain-${artTextureId}-inner`) : null;
    const crust = resolution === 1 ? pixelsForTexture(scene, `hd2d2-terrain-${artTextureId}-crust`) : null;
    this.terrainArt = inner && crust ? {
      inner, crust,
      innerNormal: pixelsForTexture(scene, `hd2d2-terrain-${artTextureId}-inner-n`),
      crustNormal: pixelsForTexture(scene, `hd2d2-terrain-${artTextureId}-crust-n`),
    } : null;
    let normalCanvas: HTMLCanvasElement | null = null;
    let normalContext: CanvasRenderingContext2D | null = null;
    if (this.terrainArt?.innerNormal && this.terrainArt.crustNormal && effectiveQuality(scene.game) === 'high') {
      normalCanvas = document.createElement('canvas');
      normalCanvas.width = this.size;
      normalCanvas.height = this.height;
      normalContext = normalCanvas.getContext('2d', { willReadFrequently: true });
      if (!normalContext) normalCanvas = null;
    }
    this.normalCanvas = normalCanvas;
    this.normalContext = normalCanvas ? normalContext : null;
    const key = `terrain-${textureId++}`;
    this.texture = scene.textures.createCanvas(key, this.size, this.height)!;
    if (this.normalCanvas) this.texture.setDataSource(this.normalCanvas);
    this.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.redraw(0, 0, this.size - 1, this.height - 1);
    const displayHalfWidth = this.flatTerrain ? this.flatTerrain.bounds.width / 2 : half;
    const displayHalfHeight = this.flatTerrain ? this.flatTerrain.bounds.height / 2 : half;
    this.image = scene.add.image(center.x - displayHalfWidth * scale, center.y - displayHalfHeight * scale, key).setOrigin(0).setScale(scale * this.cellSize);
    this.image.once('destroy', () => scene.textures.remove(key));
  }

  isSolid(pos: Vec2): boolean {
    return this.isSolidAt(pos.x, pos.y);
  }

  translate(dx: number, dy: number): void {
    this.left += dx; this.top += dy;
    if (this.core.a !== this.center) { this.core.a.x += dx; this.core.a.y += dy; }
    if (this.core.b !== this.center && this.core.b !== this.core.a) { this.core.b.x += dx; this.core.b.y += dy; }
    this.center.x += dx; this.center.y += dy;
    this.biteCenterX += dx; this.biteCenterY += dy;
    for (const carve of this.carves) { carve.x += dx; carve.y += dy; }
    this.image.x += dx; this.image.y += dy;
  }

  setFlatBend(bend: FlatTerrainDef['bend']): void {
    if (!this.flatTerrain) return;
    const previous = this.flatTerrain.bend;
    if (previous?.amplitude === bend?.amplitude && previous?.wavelength === bend?.wavelength && previous?.phase === bend?.phase) return;
    const carves = this.carves.map((carve) => ({
      ...carve,
      y: carve.y + flatBendOffset(carve.x, bend, this.left) - flatBendOffset(carve.x, previous, this.left),
    }));
    this.flatTerrain.bend = bend ? { ...bend } : undefined;
    rasterizeFlatTerrain(this.cells, this.size, this.height, this.left, this.top, this.cellSize, this.flatTerrain.pieces, this.seed, this.flatTerrain.bend);
    this.paintMaterials();
    this.carves.length = 0;
    this.redraw(0, 0, this.size - 1, this.height - 1);
    for (const carve of carves) this.carve({ x: carve.x, y: carve.y }, carve.radius);
  }

  isSolidAt(x: number, y: number): boolean {
    const cellX = Math.floor((x - this.left) / this.cellSize); const cellY = Math.floor((y - this.top) / this.cellSize);
    return cellX >= 0 && cellY >= 0 && cellX < this.size && cellY < this.height && this.cells[cellY * this.size + cellX] !== MATERIAL_EMPTY;
  }

  isIceAt(x: number, y: number): boolean {
    const cellX = Math.floor((x - this.left) / this.cellSize); const cellY = Math.floor((y - this.top) / this.cellSize);
    return cellX >= 0 && cellY >= 0 && cellX < this.size && cellY < this.height && this.cells[cellY * this.size + cellX] === MATERIAL_ICE;
  }

  isHookableAt(x: number, y: number): boolean {
    const cellX = Math.floor((x - this.left) / this.cellSize); const cellY = Math.floor((y - this.top) / this.cellSize);
    if (cellX < 0 || cellY < 0 || cellX >= this.size || cellY >= this.height) return false;
    const material = this.cells[cellY * this.size + cellX];
    if (material === MATERIAL_EMPTY || material === MATERIAL_METAL) return false;
    if (this.flatTerrain) return true;
    const cellXWorld = this.left + cellX * this.cellSize;
    const cellYWorld = this.top + cellY * this.cellSize;
    const corePoint = this.shape.kind === 'round' ? this.center : this.closestCorePoint({ x: cellXWorld, y: cellYWorld });
    return (cellXWorld - corePoint.x) ** 2 + (cellYWorld - corePoint.y) ** 2 > this.coreRadius ** 2;
  }

  closestCorePoint(pos: Vec2): Vec2 {
    return closestCorePoint(this.core, pos, this.center);
  }

  outwardAt(pos: Vec2, out = new Phaser.Math.Vector2()): Phaser.Math.Vector2 {
    if (this.flatTerrain) return out.set(0, -1);
    const corePoint = this.closestCorePoint(pos);
    const dx = pos.x - corePoint.x;
    const dy = pos.y - corePoint.y;
    const length = Math.hypot(dx, dy);
    return length ? out.set(dx / length, dy / length) : out.set(0, -1);
  }

  expectedSurfaceDistance(pos: Vec2): number {
    if (this.shape.kind === 'round') {
      const dx = pos.x - this.center.x;
      const dy = pos.y - this.center.y;
      return surfaceRadius(Math.atan2(dy, dx), this.seed, this.preset, this.radiusScale);
    }
    const corePoint = this.closestCorePoint(pos);
    if (this.shape.kind === 'capsule') return this.capsuleSurfaceAt(pos.x, pos.y);
    if (this.shape.kind === 'ellipse') {
      const outward = this.outwardAt(pos);
      const limit = this.boundsRadius + Math.hypot(this.core.b.x - this.core.a.x, this.core.b.y - this.core.a.y);
      let low = 0;
      let high = limit;
      for (let iteration = 0; iteration < 14; iteration++) {
        const distance = (low + high) / 2;
        const x = corePoint.x + outward.x * distance - this.center.x;
        const y = corePoint.y + outward.y * distance - this.center.y;
        const radius = Math.hypot(x, y);
        const surface = shapeSurfaceRadius(Math.atan2(y, x), this.seed, this.preset, this.radiusScale, this.shape);
        if (radius <= surface) low = distance;
        else high = distance;
      }
      return low;
    }
    const dx = pos.x - this.center.x;
    const dy = pos.y - this.center.y;
    const angle = Math.atan2(dy, dx);
    const surface = shapeSurfaceRadius(angle, this.seed, this.preset, this.radiusScale, this.shape);
    if (this.shape.kind === 'bitten') {
      const biteCenterDistance = baseRadius[this.preset] * this.radiusScale * (1 + this.shape.radius - this.shape.depth);
      const biteRadius = baseRadius[this.preset] * this.radiusScale * this.shape.radius;
      const along = biteCenterDistance * Math.cos(angle - this.shape.angle);
      const across = biteCenterDistance * Math.sin(angle - this.shape.angle);
      const discriminant = biteRadius * biteRadius - across * across;
      if (discriminant >= 0) {
        const biteEntry = along - Math.sqrt(discriminant);
        if (biteEntry > 0) return Math.min(surface, biteEntry);
      }
      return surface;
    }
    const radialX = Math.cos(angle);
    const radialY = Math.sin(angle);
    const coreProjection = (corePoint.x - this.center.x) * radialX + (corePoint.y - this.center.y) * radialY;
    return Math.max(0, surface - coreProjection);
  }

  surfaceSamples(count: number, seed: number, waterLevel = Number.POSITIVE_INFINITY): { point: Vec2; up: Vec2 }[] {
    const samples: { point: Vec2; up: Vec2 }[] = [];
    const step = Math.max(0.5, this.cellSize);
    if (this.flatTerrain) {
      for (let index = 0; index < count; index++) {
        const x = this.left + (index + 0.5) / count * this.flatTerrain.bounds.width;
        for (let y = this.top + step / 2; y <= Math.min(this.top + this.flatTerrain.bounds.height, waterLevel); y += step) {
          if (!this.isSolid({ x, y })) continue;
          samples.push({ point: { x, y }, up: { x: 0, y: -1 } });
          break;
        }
      }
      return samples;
    }
    const startDistance = this.boundsRadius + 2 * step;
    const coreLength = Math.hypot(this.core.b.x - this.core.a.x, this.core.b.y - this.core.a.y);
    for (let index = 0; index < count; index++) {
      const angle = seed + index / count * Math.PI * 2;
      const direction = { x: Math.cos(angle), y: Math.sin(angle) };
      const start = { x: this.center.x + direction.x * startDistance, y: this.center.y + direction.y * startDistance };
      const outward = this.outwardAt(start);
      let point: Vec2 | null = null;
      for (let distance = 0; distance <= startDistance + coreLength; distance += step) {
        const candidate = { x: start.x - outward.x * distance, y: start.y - outward.y * distance };
        if (this.isSolid(candidate)) { point = candidate; break; }
      }
      if (point) {
        const up = this.normalAt(point);
        samples.push({ point, up: { x: up.x, y: up.y } });
      }
    }
    return samples;
  }

  private capsuleSurfaceAt(x: number, y: number): number {
    const t = this.coreTAt(x, y);
    return capsuleRadius(t, this.seed, this.preset, this.radiusScale);
  }

  private coreTAt(x: number, y: number): number {
    return this.coreLengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((x - this.core.a.x) * this.coreDx + (y - this.core.a.y) * this.coreDy) / this.coreLengthSquared));
  }

  private isInsideBiteAt(x: number, y: number): boolean {
    return (x - this.biteCenterX) ** 2 + (y - this.biteCenterY) ** 2 <= this.biteRadiusSquared;
  }

  private surfaceDistanceForArt(x: number, y: number, coreX: number, coreY: number): number {
    if (this.shape.kind === 'capsule') return this.capsuleSurfaceAt(x, y);
    const dx = x - this.center.x;
    const dy = y - this.center.y;
    const angle = Math.atan2(dy, dx);
    const surface = shapeSurfaceRadius(angle, this.seed, this.preset, this.radiusScale, this.shape);
    if (this.shape.kind === 'bitten') {
      const distance = Math.hypot(dx, dy);
      const along = distance ? ((this.biteCenterX - this.center.x) * dx + (this.biteCenterY - this.center.y) * dy) / distance : 0;
      const biteCenterDistanceSquared = (this.biteCenterX - this.center.x) ** 2 + (this.biteCenterY - this.center.y) ** 2;
      const discriminant = this.biteRadiusSquared - (biteCenterDistanceSquared - along * along);
      if (discriminant >= 0) {
        const biteEntry = along - Math.sqrt(discriminant);
        if (biteEntry > 0) return Math.min(surface, biteEntry);
      }
      return surface;
    }
    if (this.shape.kind === 'ellipse') {
      const coreProjection = (coreX - this.center.x) * Math.cos(angle) + (coreY - this.center.y) * Math.sin(angle);
      return Math.max(0, surface - coreProjection);
    }
    return surface;
  }


  normalAt(pos: Vec2, out = new Phaser.Math.Vector2()): Phaser.Math.Vector2 {
    let dx = 0; let dy = 0;
    for (let y = -5; y <= 5; y++) {
      for (let x = -5; x <= 5; x++) {
        if (this.isSolidAt(pos.x + x, pos.y + y)) { dx -= x; dy -= y; }
      }
    }
    if (dx === 0 && dy === 0) {
      if (this.flatTerrain) return out.set(0, -1);
      if (this.shape.kind === 'round') { dx = pos.x - this.center.x; dy = pos.y - this.center.y; }
      else { const outward = this.outwardAt(pos); dx = outward.x; dy = outward.y; }
    }
    const length = Math.hypot(dx, dy);
    return length ? out.set(dx / length, dy / length) : out.set(0, -1);
  }

  carve(pos: Vec2, radius: number): void {
    const maxRadius = radius * ICE_CARVE_BONUS;
    const minX = Math.max(0, Math.floor((pos.x - maxRadius - this.left) / this.cellSize));
    const maxX = Math.min(this.size - 1, Math.ceil((pos.x + maxRadius - this.left) / this.cellSize));
    const minY = Math.max(0, Math.floor((pos.y - maxRadius - this.top) / this.cellSize));
    const maxY = Math.min(this.height - 1, Math.ceil((pos.y + maxRadius - this.top) / this.cellSize));
    if (minX > maxX || minY > maxY) return;
    let changed = false;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const wx = this.left + x * this.cellSize; const wy = this.top + y * this.cellSize;
        const corePoint = this.shape.kind === 'round' ? this.center : this.closestCorePoint({ x: wx, y: wy });
        const index = y * this.size + x;
        const material = this.cells[index]!;
        if (material === MATERIAL_EMPTY || material === MATERIAL_METAL || (material === MATERIAL_PACKED && radius < PACKED_CARVE_THRESHOLD)) continue;
        const effectiveRadius = material === MATERIAL_ICE ? radius * ICE_CARVE_BONUS : radius;
        const inCarve = (wx - pos.x) ** 2 + (wy - pos.y) ** 2 <= effectiveRadius ** 2;
        const outsideCore = this.flatTerrain || (wx - corePoint.x) ** 2 + (wy - corePoint.y) ** 2 > this.coreRadius ** 2;
        if (inCarve && outsideCore) { this.cells[index] = MATERIAL_EMPTY; changed = true; }
      }
    }
    if (changed) {
      this.carves.push({ x: pos.x, y: pos.y, radius });
      const rim = Math.ceil(6 / this.cellSize);
      this.redraw(Math.max(0, minX - rim), Math.max(0, minY - rim), Math.min(this.size - 1, maxX + rim), Math.min(this.height - 1, maxY + rim));
    }
  }

  restoreCarves(carves: { x: number; y: number; radius: number }[]): void {
    if (this.flatTerrain) {
      rasterizeFlatTerrain(this.cells, this.size, this.height, this.left, this.top, this.cellSize, this.flatTerrain.pieces, this.seed, this.flatTerrain.bend);
      this.paintMaterials();
      this.carves.length = 0;
      this.redraw(0, 0, this.size - 1, this.height - 1);
      for (const carve of carves) this.carve(carve, carve.radius);
      return;
    }
    const half = (this.size * this.cellSize - 1) / 2;
    if (this.shape.kind === 'round') {
      for (let y = 0; y < this.size; y++) {
        const dy = y * this.cellSize - half;
        const caveRowNoise = Math.sin(dy * 0.026 - this.seed * 0.7);
        for (let x = 0; x < this.size; x++) {
          const dx = x * this.cellSize - half;
          const distance = Math.hypot(dx, dy);
          const surface = surfaceRadius(Math.atan2(dy, dx), this.seed, this.preset, this.radiusScale);
          const noise = (Math.sin(dx * 0.025 + this.seed) * caveRowNoise + Math.sin(dx * 0.047 + dy * 0.034 + this.seed * 0.3)) / 2;
          const cave = distance > this.coreRadius + 10 * this.radiusScale && distance < surface - 45 * this.radiusScale && noise > this.caveDensity;
          this.cells[y * this.size + x] = distance <= surface && !cave ? 1 : 0;
        }
      }
    } else {
      for (let y = 0; y < this.size; y++) {
        const dy = y * this.cellSize - half;
        const caveRowNoise = Math.sin(dy * 0.026 - this.seed * 0.7);
        for (let x = 0; x < this.size; x++) {
          const dx = x * this.cellSize - half;
          const pointX = this.center.x + dx;
          const pointY = this.center.y + dy;
          const distance = Math.hypot(dx, dy);
          const coreT = this.coreTAt(pointX, pointY);
          const coreX = this.core.a.x + this.coreDx * coreT;
          const coreY = this.core.a.y + this.coreDy * coreT;
          const coreDistance = Math.hypot(pointX - coreX, pointY - coreY);
          const surface = this.shape.kind === 'capsule' ? this.capsuleSurfaceAt(pointX, pointY) : shapeSurfaceRadius(Math.atan2(dy, dx), this.seed, this.preset, this.radiusScale, this.shape);
          const shapeDistance = this.shape.kind === 'capsule' ? coreDistance : distance;
          const noise = (Math.sin(dx * 0.025 + this.seed) * caveRowNoise + Math.sin(dx * 0.047 + dy * 0.034 + this.seed * 0.3)) / 2;
          const cave = coreDistance > this.coreRadius + 10 * this.radiusScale && coreDistance < surface - 45 * this.radiusScale && noise > this.caveDensity;
          const centralCave = this.cavePocket !== undefined && distance <= baseRadius[this.preset] * this.radiusScale * this.cavePocket;
          const bite = this.shape.kind === 'bitten' && this.isInsideBiteAt(pointX, pointY);
          this.cells[y * this.size + x] = shapeDistance <= surface && !cave && !centralCave && !bite ? 1 : 0;
        }
      }
    }
    this.paintMaterials();
    this.carves.length = 0;
    this.redraw(0, 0, this.size - 1, this.size - 1);
    for (const carve of carves) this.carve(carve, carve.radius);
  }

  private paintMaterials(): void {
    const biomeId = this.biome?.id;
    const icyBiome = biomeId === 'hielo' || biomeId === 'colmena-helada' || biomeId === 'geoda-cristal';
    const packedBiome = biomeId === 'volcan-hormiguero' || biomeId === 'desierto-vidrio';
    const scrapBiome = biomeId === 'chatarreria';
    if (!icyBiome && !packedBiome && !scrapBiome) return;

    const hash = (x: number, y: number): number => {
      const value = Math.sin(x * 127.1 + y * 311.7 + this.seed * 74.7) * 43758.5453;
      return value - Math.floor(value);
    };
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.size; x++) {
        const index = y * this.size + x;
        if (this.cells[index] === MATERIAL_EMPTY) continue;
        this.cells[index] = MATERIAL_DIRT;
        const worldX = this.left + x * this.cellSize;
        const worldY = this.top + y * this.cellSize;
        let depth: number;
        if (this.flatTerrain) {
          const surface = flatSurfaceAt(this.flatTerrain.pieces, worldX, this.seed, this.left, this.flatTerrain.bend) ?? worldY;
          depth = worldY - surface;
        } else {
          const dx = worldX - this.center.x;
          const dy = worldY - this.center.y;
          const distance = Math.hypot(dx, dy);
          const coreT = this.shape.kind === 'round' ? 0 : this.coreTAt(worldX, worldY);
          const coreX = this.shape.kind === 'round' ? this.center.x : this.core.a.x + this.coreDx * coreT;
          const coreY = this.shape.kind === 'round' ? this.center.y : this.core.a.y + this.coreDy * coreT;
          const surface = this.shape.kind === 'round'
            ? this.surfaceForAngle(Math.atan2(dy, dx))
            : this.surfaceDistanceForArt(worldX, worldY, coreX, coreY);
          depth = surface - (this.shape.kind === 'round' ? distance : Math.hypot(worldX - coreX, worldY - coreY));
        }
        if (depth < 0 || depth > 80) continue;
        const patch = (Math.sin((worldX + this.seed * 19) * 0.035) * Math.sin((worldY - this.seed * 11) * 0.043) + 1) / 2;
        const variation = patch * 0.55 + hash(Math.floor(worldX / 8), Math.floor(worldY / 8)) * 0.45;
        if (icyBiome && depth <= 54 && variation > 0.25) this.cells[index] = MATERIAL_ICE;
        else if (packedBiome && depth <= 38 && variation > 0.4) this.cells[index] = MATERIAL_PACKED;
        else if (scrapBiome && depth <= 76 && variation > 0.992) this.cells[index] = MATERIAL_METAL;
      }
    }
  }

  private tintMaterial(data: Uint8ClampedArray, index: number, material: number): void {
    if (material === MATERIAL_ICE) {
      data[index] = data[index]! * 0.84 + 150 * 0.16;
      data[index + 1] = data[index + 1]! * 0.84 + 205 * 0.16;
      data[index + 2] = data[index + 2]! * 0.84 + 240 * 0.16;
    } else if (material === MATERIAL_PACKED) {
      data[index] = data[index]! * 0.88;
      data[index + 1] = data[index + 1]! * 0.88;
      data[index + 2] = data[index + 2]! * 0.88;
    } else if (material === MATERIAL_METAL) {
      data[index] = data[index]! * 0.88 + 190 * 0.12;
      data[index + 1] = data[index + 1]! * 0.88 + 198 * 0.12;
      data[index + 2] = data[index + 2]! * 0.88 + 205 * 0.12;
    }
  }

  private makeSurfaceDetails(): void {
    const random = matchRandom(this.seed, 0, 61);
    const count = Math.max(12, Math.round(32 * this.radiusScale));
    for (let detail = 0; detail < count; detail++) {
      const angle = random() * Math.PI * 2;
      const inset = (5 + random() * 12) * this.radiusScale;
      let point: Vec2;
      if (this.shape.kind === 'round') {
        const radial = surfaceRadius(angle, this.seed, this.preset, this.radiusScale) - inset;
        point = { x: this.center.x + Math.cos(angle) * radial, y: this.center.y + Math.sin(angle) * radial };
      } else {
        const outside = { x: this.center.x + Math.cos(angle) * this.boundsRadius, y: this.center.y + Math.sin(angle) * this.boundsRadius };
        const corePoint = this.closestCorePoint(outside);
        const outward = this.outwardAt(outside);
        const radial = Math.max(0, this.expectedSurfaceDistance(outside) - inset);
        point = { x: corePoint.x + outward.x * radial, y: corePoint.y + outward.y * radial };
      }
      const cx = (point.x - this.left) / this.cellSize;
      const cy = (point.y - this.top) / this.cellSize;
      const radius = Math.max(1, (3 + random() * 5) * this.radiusScale / this.cellSize);
      const variants = this.preset === 'medium' ? [1, 3, 3, 4] : this.preset === 'large' ? [1, 1, 2, 4] : [1, 2, 2, 4];
      const kind = variants[Math.floor(random() * variants.length)];
      for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(this.size - 1, Math.ceil(cy + radius)); y++) {
        for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(this.size - 1, Math.ceil(cx + radius)); x++) {
          const dx = (x - cx) / radius; const dy = (y - cy) / radius;
          const across = dx * -Math.sin(angle) + dy * Math.cos(angle);
          const along = dx * Math.cos(angle) + dy * Math.sin(angle);
          const inside = kind === 2 ? Math.abs(across) + Math.abs(along) < 1 : kind === 3 ? Math.abs(across) < 0.65 && Math.abs(along) < 1 - Math.abs(across) * 0.6 : across * across + along * along < 1;
          if (inside) this.details[y * this.size + x] = kind;
        }
      }
    }
  }

  private surfaceForAngle(angle: number): number {
    const degree = wrapped(Math.floor(angle * 180 / Math.PI), this.surfaceByDegree.length);
    return this.surfaceByDegree[degree] ?? this.gravityRadius;
  }

  private isInsideCarve(x: number, y: number): boolean {
    return this.carves.some((carve) => (x - carve.x) ** 2 + (y - carve.y) ** 2 <= carve.radius ** 2);
  }

  private craterEdgeDistance(x: number, y: number): number {
    let nearest = Infinity;
    for (const carve of this.carves) {
      const edge = Math.hypot(x - carve.x, y - carve.y) - carve.radius;
      if (edge >= 0 && edge < nearest) nearest = edge;
    }
    return nearest;
  }

  private blendDetail(data: Uint8ClampedArray, index: number, detail: number, opacity: number): void {
    if (detail === 1 || detail === 2 || detail === 3) {
      const red = detail === 1 ? 105 : detail === 2 ? 145 : 102;
      const green = detail === 1 ? 100 : detail === 2 ? 205 : 165;
      const blue = detail === 1 ? 95 : detail === 2 ? 210 : 96;
      data[index] = data[index]! * (1 - opacity) + red * opacity;
      data[index + 1] = data[index + 1]! * (1 - opacity) + green * opacity;
      data[index + 2] = data[index + 2]! * (1 - opacity) + blue * opacity;
    } else if (detail === 4) {
      const shade = 1 - opacity * 0.3;
      data[index] = data[index]! * shade; data[index + 1] = data[index + 1]! * shade; data[index + 2] = data[index + 2]! * shade;
    }
  }

  private uploadDirtyRect(textureSource: unknown, image: ImageData, x: number, y: number): boolean {
    const source = textureSource as {
      renderer?: { gl?: WebGLRenderingContext | WebGL2RenderingContext };
      glTexture?: { webGLTexture?: WebGLTexture | null; pma?: boolean; flipY?: boolean };
      flipY?: boolean;
      width?: number;
      height?: number;
    } | undefined;
    const gl = source?.renderer?.gl;
    const webGLTexture = source?.glTexture?.webGLTexture;
    if (!gl || !webGLTexture || gl.isContextLost() || source.glTexture?.flipY || source.flipY) return false;
    if (source.glTexture?.pma ?? true) {
      for (let index = 3; index < image.data.length; index += 4) {
        const alpha = image.data[index];
        if (alpha !== 0 && alpha !== 255) return false;
      }
    }

    let previousTexture: WebGLTexture | null = null;
    let previousPremultiply = false;
    let previousFlipY = false;
    let stateCaptured = false;
    try {
      previousTexture = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
      previousPremultiply = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL) as boolean;
      previousFlipY = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as boolean;
      stateCaptured = true;
      gl.bindTexture(gl.TEXTURE_2D, webGLTexture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, Number(source.glTexture?.pma ?? true));
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, Number(source.glTexture?.flipY ?? source.flipY ?? false));
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, image);
      const width = source.width ?? 0; const height = source.height ?? 0;
      if (width > 0 && height > 0 && (width & (width - 1)) === 0 && (height & (height - 1)) === 0) gl.generateMipmap(gl.TEXTURE_2D);
      return true;
    } catch {
      return false;
    } finally {
      if (stateCaptured) {
        try {
          gl.bindTexture(gl.TEXTURE_2D, previousTexture);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, Number(previousPremultiply));
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, Number(previousFlipY));
        } catch {
          // A lost context will be repaired by the next full texture refresh.
        }
      }
    }
  }

  private redraw(minX: number, minY: number, maxX: number, maxY: number): void {
    const width = maxX - minX + 1; const height = maxY - minY + 1;
    const image = this.texture.context.createImageData(width, height);
    const normalImage = this.normalCanvas ? this.normalContext?.createImageData(width, height) ?? null : null;
    const sceneId = this.artScene;
    const sceneArt = this.terrainArt;
    const crustRows = this.biome?.lighting.terrain ?? hd2d2Scenes[sceneId].terrain;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const worldX = this.left + x * this.cellSize; const worldY = this.top + y * this.cellSize;
        const dx = worldX - this.center.x; const dy = worldY - this.center.y;
        const distance = Math.hypot(dx, dy);
        const round = this.shape.kind === 'round';
        const coreT = round ? 0 : this.coreTAt(worldX, worldY);
        const coreX = round ? this.center.x : this.core.a.x + this.coreDx * coreT;
        const coreY = round ? this.center.y : this.core.a.y + this.coreDy * coreT;
        const outwardX = worldX - coreX;
        const outwardY = worldY - coreY;
        const outwardLength = Math.hypot(outwardX, outwardY);
        const angle = round ? Math.atan2(dy, dx) : Math.atan2(outwardLength ? outwardY / outwardLength : -1, outwardLength ? outwardX / outwardLength : 0);
        const i = ((y - minY) * width + x - minX) * 4;
        const solid = this.cells[y * this.size + x] !== 0;
        if (this.flatTerrain) {
          if (!solid) continue;
          const surface = flatSurfaceAt(this.flatTerrain.pieces, worldX, this.seed, this.left, this.flatTerrain.bend) ?? worldY;
          const depth = Math.max(0, worldY - surface);
          if (this.biome?.recolor && depth <= 48 && sceneArt) {
            const crustX = wrappedIndex(Math.floor(worldX), sceneArt.crust.width);
            const crustY = wrappedIndex(Math.floor(depth) + crustRows.surfaceRow, sceneArt.crust.height);
            const sourceIndex = (crustY * sceneArt.crust.width + crustX) * 4;
            if (sceneArt.crust.data[sourceIndex + 3]) {
              image.data[i] = sceneArt.crust.data[sourceIndex]!;
              image.data[i + 1] = sceneArt.crust.data[sourceIndex + 1]!;
              image.data[i + 2] = sceneArt.crust.data[sourceIndex + 2]!;
            } else {
              const innerX = wrappedIndex(Math.floor(worldX), sceneArt.inner.width);
              const innerY = wrappedIndex(Math.floor(depth), sceneArt.inner.height);
              const innerIndex = (innerY * sceneArt.inner.width + innerX) * 4;
              image.data[i] = sceneArt.inner.data[innerIndex]!;
              image.data[i + 1] = sceneArt.inner.data[innerIndex + 1]!;
              image.data[i + 2] = sceneArt.inner.data[innerIndex + 2]!;
            }
          } else if (depth <= 7) {
            const variation = 0.88 + 0.12 * (0.5 + 0.5 * Math.sin(worldX * 0.09 + this.seed));
            image.data[i] = 91 * variation;
            image.data[i + 1] = 137 * variation;
            image.data[i + 2] = 67 * variation;
          } else if (depth <= 48) {
            const variation = 0.86 + 0.14 * (0.5 + 0.5 * Math.sin(worldX * 0.037 + worldY * 0.029 + this.seed));
            image.data[i] = 112 * variation;
            image.data[i + 1] = 76 * variation;
            image.data[i + 2] = 54 * variation;
          } else if (sceneArt) {
            const innerX = wrappedIndex(Math.floor(worldX), sceneArt.inner.width);
            const innerY = wrappedIndex(Math.floor(depth), sceneArt.inner.height);
            const sourceIndex = (innerY * sceneArt.inner.width + innerX) * 4;
            image.data[i] = sceneArt.inner.data[sourceIndex]!;
            image.data[i + 1] = sceneArt.inner.data[sourceIndex + 1]!;
            image.data[i + 2] = sceneArt.inner.data[sourceIndex + 2]!;
          } else {
            const rock = presets[this.preset].palette;
            image.data[i] = rock[0]; image.data[i + 1] = rock[1]; image.data[i + 2] = rock[2];
          }
          if (this.biome?.recolor && !sceneArt) {
            const ramp = this.biome.terrainRecolor?.ramp ?? this.biome.recolor.ramp;
            const color = ramp[depth <= 7 ? 3 : depth <= 48 ? 2 : 1];
            image.data[i] = (color >> 16) & 255; image.data[i + 1] = (color >> 8) & 255; image.data[i + 2] = color & 255;
          }
          image.data[i + 3] = 255;
          if (normalImage) {
            const normalSource = depth <= 7 ? sceneArt?.crustNormal : sceneArt?.innerNormal;
            if (normalSource) {
              const normalX = wrappedIndex(Math.floor(worldX), normalSource.width);
              const normalY = wrappedIndex(Math.floor(depth), normalSource.height);
              const normalIndex = (normalY * normalSource.width + normalX) * 4;
              normalImage.data[i] = normalSource.data[normalIndex]!;
              normalImage.data[i + 1] = normalSource.data[normalIndex + 1]!;
              normalImage.data[i + 2] = normalSource.data[normalIndex + 2]!;
            } else {
              const normal = this.normalAt({ x: worldX, y: worldY });
              normalImage.data[i] = normal.x * 127 + 128;
              normalImage.data[i + 1] = normal.y * 127 + 128;
              normalImage.data[i + 2] = 128;
            }
            normalImage.data[i + 3] = 255;
          }
          this.tintMaterial(image.data, i, this.cells[y * this.size + x]!);
          continue;
        }
        if (!sceneArt) {
          if (!solid) continue;
          const shade = Math.min(1, distance / (this.size / 2));
          if (distance <= this.coreRadius) { image.data[i] = 112; image.data[i + 1] = 69; image.data[i + 2] = 54; }
          else {
            const color = presets[this.preset].palette;
            image.data[i] = color[0] * (0.65 + 0.35 * shade); image.data[i + 1] = color[1] * (0.65 + 0.35 * shade); image.data[i + 2] = color[2] * (0.65 + 0.35 * shade);
          }
          const detail = this.details[y * this.size + x];
          if (detail === 1) { image.data[i] = 105; image.data[i + 1] = 100; image.data[i + 2] = 95; }
          else if (detail === 2) { image.data[i] = 145; image.data[i + 1] = 205; image.data[i + 2] = 210; }
          else if (detail === 3) { image.data[i] = 102; image.data[i + 1] = 165; image.data[i + 2] = 96; }
          else if (detail === 4) { image.data[i] *= 0.7; image.data[i + 1] *= 0.7; image.data[i + 2] *= 0.7; }
          if (this.biome?.recolor) {
            const ramp = this.biome.terrainRecolor?.ramp ?? this.biome.recolor.ramp;
            const color = ramp[distance <= this.coreRadius ? 0 : detail ? 3 : 1];
            image.data[i] = (color >> 16) & 255; image.data[i + 1] = (color >> 8) & 255; image.data[i + 2] = color & 255;
          }
          this.tintMaterial(image.data, i, this.cells[y * this.size + x]!);
          image.data[i + 3] = 255;
          continue;
        }

        const surface = round ? this.surfaceForAngle(angle) : this.surfaceDistanceForArt(worldX, worldY, coreX, coreY);
        const surfaceDistance = round ? distance : outwardLength;
        const depth = surface - surfaceDistance;
        const insideCrater = this.isInsideCarve(worldX, worldY);
        const u = Math.floor(angle * surface);
        let drawn = false;
        let nx = 0; let ny = 0; let nz = 1;
        if (solid) {
          const innerX = wrappedIndex(u, sceneArt.inner.width);
          const innerY = wrappedIndex(Math.floor(depth), sceneArt.inner.height);
          const sourceIndex = (innerY * sceneArt.inner.width + innerX) * 4;
          const depthShade = Math.max(0.6, 1 - Math.min(420, Math.max(0, depth)) * 0.4 / 420);
          image.data[i] = sceneArt.inner.data[sourceIndex]! * depthShade;
          image.data[i + 1] = sceneArt.inner.data[sourceIndex + 1]! * depthShade;
          image.data[i + 2] = sceneArt.inner.data[sourceIndex + 2]! * depthShade;
          image.data[i + 3] = 255;
          drawn = true;
          if (normalImage && sceneArt.innerNormal) {
            const normalX = wrappedIndex(u, sceneArt.innerNormal.width);
            const normalY = wrappedIndex(Math.floor(depth), sceneArt.innerNormal.height);
            const normalIndex = (normalY * sceneArt.innerNormal.width + normalX) * 4;
            nx = (sceneArt.innerNormal.data[normalIndex]! - 128) / 127;
            ny = (sceneArt.innerNormal.data[normalIndex + 1]! - 128) / 127;
            nz = sceneArt.innerNormal.data[normalIndex + 2]! / 127 - 1;
          }
        }

        const crustRow = Math.floor(depth) + crustRows.surfaceRow;
        if (!insideCrater && crustRow >= 0 && crustRow <= crustRows.solidTo && (solid || depth < 0)) {
          const crustX = wrappedIndex(u, sceneArt.crust.width);
          const crustY = wrappedIndex(crustRow, sceneArt.crust.height);
          const sourceIndex = (crustY * sceneArt.crust.width + crustX) * 4;
          const alpha = sceneArt.crust.data[sourceIndex + 3]! / 255;
          if (alpha > 0) {
            if (drawn) {
              image.data[i] = sceneArt.crust.data[sourceIndex]! * alpha + image.data[i]! * (1 - alpha);
              image.data[i + 1] = sceneArt.crust.data[sourceIndex + 1]! * alpha + image.data[i + 1]! * (1 - alpha);
              image.data[i + 2] = sceneArt.crust.data[sourceIndex + 2]! * alpha + image.data[i + 2]! * (1 - alpha);
            } else {
              image.data[i] = sceneArt.crust.data[sourceIndex]!;
              image.data[i + 1] = sceneArt.crust.data[sourceIndex + 1]!;
              image.data[i + 2] = sceneArt.crust.data[sourceIndex + 2]!;
              image.data[i + 3] = alpha * 255;
              drawn = true;
            }
            if (normalImage && sceneArt.crustNormal) {
              const normalX = wrappedIndex(u, sceneArt.crustNormal.width);
              const normalY = wrappedIndex(crustRow, sceneArt.crustNormal.height);
              const normalIndex = (normalY * sceneArt.crustNormal.width + normalX) * 4;
              const crustNx = (sceneArt.crustNormal.data[normalIndex]! - 128) / 127;
              const crustNy = (sceneArt.crustNormal.data[normalIndex + 1]! - 128) / 127;
              const crustNz = sceneArt.crustNormal.data[normalIndex + 2]! / 127 - 1;
              nx = nx * (1 - alpha) + crustNx * alpha;
              ny = ny * (1 - alpha) + crustNy * alpha;
              nz = nz * (1 - alpha) + crustNz * alpha;
            }
          }
        }
        if (!drawn) continue;
        this.blendDetail(image.data, i, this.details[y * this.size + x] ?? 0, 0.3);
        const rim = this.craterEdgeDistance(worldX, worldY);
        if (rim <= 2) { image.data[i] = 42; image.data[i + 1] = 27; image.data[i + 2] = 24; }
        else if (rim <= 5) { image.data[i] *= 0.55; image.data[i + 1] *= 0.55; image.data[i + 2] *= 0.55; }
        this.tintMaterial(image.data, i, this.cells[y * this.size + x]!);
        if (normalImage) {
          const rotatedX = nx * Math.cos(angle) - ny * Math.sin(angle);
          const rotatedY = nx * Math.sin(angle) + ny * Math.cos(angle);
          const length = Math.hypot(rotatedX, rotatedY, nz) || 1;
          normalImage.data[i] = (rotatedX / length * 127 + 128);
          normalImage.data[i + 1] = (rotatedY / length * 127 + 128);
          normalImage.data[i + 2] = (nz / length * 127 + 128);
          normalImage.data[i + 3] = 255;
        }
      }
    }
    this.texture.context.putImageData(image, minX, minY);
    if (!this.uploadDirtyRect(this.texture.source[0], image, minX, minY)) this.texture.refresh();
    if (normalImage && this.normalContext) {
      this.normalContext.putImageData(normalImage, minX, minY);
      if (!this.uploadDirtyRect(this.texture.dataSource[0], normalImage, minX, minY)) this.texture.dataSource[0]?.update();
    }
  }
}