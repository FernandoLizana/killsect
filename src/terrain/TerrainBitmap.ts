import Phaser from 'phaser';
import type { PlanetPreset } from '../config/matchConfig';
import { baseRadius, surfaceRadius } from '../planet';
import { matchRandom } from '../game/Random';
import type { Vec2 } from '../weapons/types';
import { presets } from './presets';

let textureId = 0;

export class TerrainBitmap {
  private readonly size: number;
  private readonly cellSize: number;
  private readonly left: number;
  private readonly top: number;
  readonly coreRadius: number;
  readonly gravityRadius: number;
  readonly gravityStrength: number;
  readonly caveDensity: number;
  readonly radiusScale: number;
  private readonly cells: Uint8Array;
  private readonly details: Uint8Array;
  private readonly texture: Phaser.Textures.CanvasTexture;
  readonly image: Phaser.GameObjects.Image;
  readonly carves: { x: number; y: number; radius: number }[] = [];

  constructor(scene: Phaser.Scene, readonly center: Vec2, readonly seed: number, readonly preset: PlanetPreset, scale = 1, resolution = 1, options: { gravityStrength?: number; caveDensity?: number; radiusScale?: number } = {}) {
    this.radiusScale = options.radiusScale ?? 1;
    this.coreRadius = baseRadius[preset] * this.radiusScale * 0.25;
    this.gravityRadius = baseRadius[preset] * this.radiusScale;
    this.gravityStrength = options.gravityStrength ?? presets[preset].gravityStrength;
    this.caveDensity = options.caveDensity ?? presets[preset].caves;
    const half = this.gravityRadius + Math.max(12, 40 * this.radiusScale);
    this.size = Math.ceil((half * 2 + 1) * resolution);
    this.cellSize = (half * 2 + 1) / this.size;
    this.left = center.x - half;
    this.top = center.y - half;
    this.cells = new Uint8Array(this.size * this.size);
    this.details = new Uint8Array(this.cells.length);
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const dx = x * this.cellSize - half; const dy = y * this.cellSize - half;
        const distance = Math.hypot(dx, dy);
        const surface = surfaceRadius(Math.atan2(dy, dx), seed, preset, this.radiusScale);
        const noise = (Math.sin(dx * 0.025 + seed) * Math.sin(dy * 0.026 - seed * 0.7) + Math.sin(dx * 0.047 + dy * 0.034 + seed * 0.3)) / 2;
        const cave = distance > this.coreRadius + 10 * this.radiusScale && distance < surface - 45 * this.radiusScale && noise > this.caveDensity;
        if (distance <= surface && !cave) this.cells[y * this.size + x] = 1;
      }
    }
    this.makeSurfaceDetails();
    const key = `terrain-${textureId++}`;
    this.texture = scene.textures.createCanvas(key, this.size, this.size)!;
    this.redraw(0, 0, this.size - 1, this.size - 1);
    this.image = scene.add.image(center.x - half * scale, center.y - half * scale, key).setOrigin(0).setScale(scale * this.cellSize);
    this.image.once('destroy', () => scene.textures.remove(key));
  }

  isSolid(pos: Vec2): boolean {
    return this.isSolidAt(pos.x, pos.y);
  }

  isSolidAt(x: number, y: number): boolean {
    const cellX = Math.floor((x - this.left) / this.cellSize); const cellY = Math.floor((y - this.top) / this.cellSize);
    return cellX >= 0 && cellY >= 0 && cellX < this.size && cellY < this.size && this.cells[cellY * this.size + cellX] !== 0;
  }

  normalAt(pos: Vec2, out = new Phaser.Math.Vector2()): Phaser.Math.Vector2 {
    let dx = 0; let dy = 0;
    for (let y = -5; y <= 5; y++) {
      for (let x = -5; x <= 5; x++) {
        if (this.isSolidAt(pos.x + x, pos.y + y)) { dx -= x; dy -= y; }
      }
    }
    if (dx === 0 && dy === 0) { dx = pos.x - this.center.x; dy = pos.y - this.center.y; }
    const length = Math.hypot(dx, dy);
    return length ? out.set(dx / length, dy / length) : out.set(0, -1);
  }

  carve(pos: Vec2, radius: number): void {
    const minX = Math.max(0, Math.floor((pos.x - radius - this.left) / this.cellSize));
    const maxX = Math.min(this.size - 1, Math.ceil((pos.x + radius - this.left) / this.cellSize));
    const minY = Math.max(0, Math.floor((pos.y - radius - this.top) / this.cellSize));
    const maxY = Math.min(this.size - 1, Math.ceil((pos.y + radius - this.top) / this.cellSize));
    if (minX > maxX || minY > maxY) return;
    let changed = false;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const wx = this.left + x * this.cellSize; const wy = this.top + y * this.cellSize;
        if ((wx - pos.x) ** 2 + (wy - pos.y) ** 2 <= radius ** 2 &&
            (wx - this.center.x) ** 2 + (wy - this.center.y) ** 2 > this.coreRadius ** 2 && this.cells[y * this.size + x]) {
          this.cells[y * this.size + x] = 0; changed = true;
        }
      }
    }
    if (changed) { this.carves.push({ x: pos.x, y: pos.y, radius }); this.redraw(minX, minY, maxX, maxY); }
  }

  restoreCarves(carves: { x: number; y: number; radius: number }[]): void {
    const half = (this.size * this.cellSize - 1) / 2;
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const dx = x * this.cellSize - half; const dy = y * this.cellSize - half;
        const distance = Math.hypot(dx, dy);
        const surface = surfaceRadius(Math.atan2(dy, dx), this.seed, this.preset, this.radiusScale);
        const noise = (Math.sin(dx * 0.025 + this.seed) * Math.sin(dy * 0.026 - this.seed * 0.7) + Math.sin(dx * 0.047 + dy * 0.034 + this.seed * 0.3)) / 2;
        const cave = distance > this.coreRadius + 10 * this.radiusScale && distance < surface - 45 * this.radiusScale && noise > this.caveDensity;
        this.cells[y * this.size + x] = distance <= surface && !cave ? 1 : 0;
      }
    }
    this.carves.length = 0;
    this.redraw(0, 0, this.size - 1, this.size - 1);
    for (const carve of carves) this.carve(carve, carve.radius);
  }

  private makeSurfaceDetails(): void {
    const random = matchRandom(this.seed, 0, 61);
    const count = Math.max(12, Math.round(32 * this.radiusScale));
    for (let detail = 0; detail < count; detail++) {
      const angle = random() * Math.PI * 2;
      const radial = surfaceRadius(angle, this.seed, this.preset, this.radiusScale) - (5 + random() * 12) * this.radiusScale;
      const cx = (this.center.x + Math.cos(angle) * radial - this.left) / this.cellSize;
      const cy = (this.center.y + Math.sin(angle) * radial - this.top) / this.cellSize;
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

  private redraw(minX: number, minY: number, maxX: number, maxY: number): void {
    const width = maxX - minX + 1; const height = maxY - minY + 1;
    const image = this.texture.context.createImageData(width, height);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (!this.cells[y * this.size + x]) continue;
        const distance = Math.hypot(this.left + x * this.cellSize - this.center.x, this.top + y * this.cellSize - this.center.y);
        const i = ((y - minY) * width + x - minX) * 4;
        const shade = Math.min(1, distance / (this.size / 2));
        if (distance <= this.coreRadius) { image.data[i] = 112; image.data[i + 1] = 69; image.data[i + 2] = 54; }
        else { const color = presets[this.preset].palette; image.data[i] = color[0] * (0.65 + 0.35 * shade); image.data[i + 1] = color[1] * (0.65 + 0.35 * shade); image.data[i + 2] = color[2] * (0.65 + 0.35 * shade); }
        const detail = this.details[y * this.size + x];
        if (detail === 1) { image.data[i] = 105; image.data[i + 1] = 100; image.data[i + 2] = 95; }
        else if (detail === 2) { image.data[i] = 145; image.data[i + 1] = 205; image.data[i + 2] = 210; }
        else if (detail === 3) { image.data[i] = 102; image.data[i + 1] = 165; image.data[i + 2] = 96; }
        else if (detail === 4) { image.data[i] *= 0.7; image.data[i + 1] *= 0.7; image.data[i + 2] *= 0.7; }
        image.data[i + 3] = 255;
      }
    }
    this.texture.context.putImageData(image, minX, minY);
    this.texture.refresh();
  }
}