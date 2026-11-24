import Phaser from 'phaser';
import type { PlanetPreset } from '../config/matchConfig';
import { baseRadius, surfaceRadius } from '../planet';
import type { Vec2 } from '../weapons/types';
import { presets } from './presets';

let textureId = 0;

export class TerrainBitmap {
  private readonly size: number;
  private readonly cellSize: number;
  private readonly left: number;
  private readonly top: number;
  private readonly coreRadius: number;
  private readonly cells: Uint8Array;
  private readonly texture: Phaser.Textures.CanvasTexture;
  readonly image: Phaser.GameObjects.Image;
  readonly carves: { x: number; y: number; radius: number }[] = [];

  constructor(scene: Phaser.Scene, private readonly center: Vec2, private readonly seed: number, private readonly preset: PlanetPreset, scale = 1, resolution = 1) {
    this.coreRadius = baseRadius[preset] * 0.25;
    const half = baseRadius[preset] + 40;
    this.size = Math.ceil((half * 2 + 1) * resolution);
    this.cellSize = (half * 2 + 1) / this.size;
    this.left = center.x - half;
    this.top = center.y - half;
    this.cells = new Uint8Array(this.size * this.size);
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const dx = x * this.cellSize - half; const dy = y * this.cellSize - half;
        const distance = Math.hypot(dx, dy);
        const surface = surfaceRadius(Math.atan2(dy, dx), seed, preset);
        const noise = (Math.sin(dx * 0.025 + seed) * Math.sin(dy * 0.026 - seed * 0.7) + Math.sin(dx * 0.047 + dy * 0.034 + seed * 0.3)) / 2;
        const cave = distance > this.coreRadius + 10 && distance < surface - 45 && noise > presets[preset].caves;
        if (distance <= surface && !cave) this.cells[y * this.size + x] = 1;
      }
    }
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
        const surface = surfaceRadius(Math.atan2(dy, dx), this.seed, this.preset);
        const noise = (Math.sin(dx * 0.025 + this.seed) * Math.sin(dy * 0.026 - this.seed * 0.7) + Math.sin(dx * 0.047 + dy * 0.034 + this.seed * 0.3)) / 2;
        const cave = distance > this.coreRadius + 10 && distance < surface - 45 && noise > presets[this.preset].caves;
        this.cells[y * this.size + x] = distance <= surface && !cave ? 1 : 0;
      }
    }
    this.carves.length = 0;
    this.redraw(0, 0, this.size - 1, this.size - 1);
    for (const carve of carves) this.carve(carve, carve.radius);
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
        image.data[i + 3] = 255;
      }
    }
    this.texture.context.putImageData(image, minX, minY);
    this.texture.refresh();
  }
}