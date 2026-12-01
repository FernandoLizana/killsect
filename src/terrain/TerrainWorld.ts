import Phaser from 'phaser';
import { surfaceRadius } from '../planet';
import type { Vec2 } from '../weapons/types';
import { TerrainBitmap } from './TerrainBitmap';

export type TerrainCarve = { planetIndex: number; x: number; y: number; radius: number };
export interface GravityWellSource { center: Vec2; radius: number; gravityStrength: number; softening: number }
export interface FlatWorldState {
  bounds: { left: number; top: number; width: number; height: number };
  waterLevel: number;
  gravityStrength: number;
}

export class TerrainWorld {
  constructor(readonly planets: TerrainBitmap[], readonly gravityWells: GravityWellSource[] = [], readonly flatWorld: FlatWorldState | null = null) {}

  get isFlat(): boolean { return this.flatWorld !== null; }
  get waterLevel(): number | undefined { return this.flatWorld?.waterLevel; }
  set waterLevel(value: number) {
    if (this.flatWorld) this.flatWorld.waterLevel = Math.min(this.flatWorld.bounds.top + this.flatWorld.bounds.height, value);
  }

  get carves(): TerrainCarve[] {
    return this.planets.flatMap((planet, planetIndex) => planet.carves.map((carve) => ({ planetIndex, ...carve })));
  }

  isSolid(pos: Vec2): boolean { return this.planets.some((planet) => planet.isSolid(pos)); }
  isSolidAt(x: number, y: number): boolean { return this.isSolid({ x, y }); }
  isHookableAt(pos: Vec2): boolean { return this.planets.some((planet) => planet.isHookableAt(pos.x, pos.y)); }

  planetIndexAt(pos: Vec2, preferredIndex?: number): number {
    if (this.flatWorld) return 0;
    let hasSolid = false;
    for (let index = 0; index < this.planets.length; index++) {
      if (this.planets[index].isSolid(pos)) {
        if (index === preferredIndex) return index;
        hasSolid = true;
      }
    }
    let bestIndex = 0;
    let bestDistance = Infinity;
    for (let index = 0; index < this.planets.length; index++) {
      const planet = this.planets[index];
      if (hasSolid && !planet.isSolid(pos)) continue;
      let distance: number;
      if (planet.shape.kind === 'round') {
        const dx = pos.x - planet.center.x;
        const dy = pos.y - planet.center.y;
        const expected = surfaceRadius(Math.atan2(dy, dx), planet.seed, planet.preset, planet.radiusScale);
        distance = Math.abs(Math.hypot(dx, dy) - expected);
      } else {
        const corePoint = planet.closestCorePoint(pos);
        distance = Math.abs(Math.hypot(pos.x - corePoint.x, pos.y - corePoint.y) - planet.expectedSurfaceDistance(pos));
      }
      if (distance < bestDistance) { bestDistance = distance; bestIndex = index; }
    }
    return bestIndex;
  }

  nearestPlanetIndex(pos: Vec2, preferredIndex?: number): number {
    return this.planetIndexAt(pos, preferredIndex);
  }

  normalAt(pos: Vec2, out = new Phaser.Math.Vector2()): Phaser.Math.Vector2 {
    const planet = this.planets[this.planetIndexAt(pos)];
    return planet ? planet.normalAt(pos, out) : out.set(0, -1);
  }

  outwardAt(_pos: Vec2, out = new Phaser.Math.Vector2()): Phaser.Math.Vector2 {
    if (this.flatWorld) return out.set(0, -1);
    const planet = this.planets[this.planetIndexAt(_pos)];
    return planet ? planet.outwardAt(_pos, out) : out.set(0, -1);
  }

  surfaceSamples(count: number, seed: number): { point: Vec2; up: Vec2; planetIndex: number }[] {
    return this.planets.flatMap((planet, planetIndex) => planet.surfaceSamples(count, seed, this.flatWorld?.waterLevel)
      .map((sample) => ({ ...sample, planetIndex })));
  }

  carve(pos: Vec2, radius: number): void {
    const planet = this.planets[this.planetIndexAt(pos)];
    planet?.carve(pos, radius);
  }

  restoreCarves(carves: { x: number; y: number; radius: number; planetIndex?: number }[]): void {
    this.planets.forEach((planet, index) => {
      planet.restoreCarves(carves.filter((carve) => (carve.planetIndex ?? 0) === index));
    });
  }

  gravityAt(pos: Vec2): Vec2 {
    let x = 0;
    let y = this.flatWorld?.gravityStrength ?? 0;
    if (!this.flatWorld) for (const planet of this.planets) {
      if (planet.shape.kind === 'round') {
        const dx = planet.center.x - pos.x;
        const dy = planet.center.y - pos.y;
        const radius = planet.gravityRadius;
        const softening = Math.max(8, radius * 0.18);
        const distanceSquared = dx * dx + dy * dy;
        const softenedSquared = distanceSquared + softening * softening;
        const softenedRadiusSquared = radius * radius + softening * softening;
        const scale = planet.gravityStrength * softenedRadiusSquared * Math.sqrt(softenedRadiusSquared) /
          (radius * softenedSquared * Math.sqrt(softenedSquared));
        x += dx * scale;
        y += dy * scale;
        continue;
      }
      const corePoint = planet.closestCorePoint(pos);
      const dx = corePoint.x - pos.x;
      const dy = corePoint.y - pos.y;
      const radius = planet.gravityRadius;
      const softening = Math.max(8, radius * 0.18);
      const distanceSquared = dx * dx + dy * dy;
      const softenedSquared = distanceSquared + softening * softening;
      const softenedRadiusSquared = radius * radius + softening * softening;
      const scale = planet.gravityStrength * softenedRadiusSquared * Math.sqrt(softenedRadiusSquared) /
        (radius * softenedSquared * Math.sqrt(softenedSquared));
      x += dx * scale;
      y += dy * scale;
    }
    for (const well of this.gravityWells) {
      const dx = well.center.x - pos.x;
      const dy = well.center.y - pos.y;
      const distanceSquared = dx * dx + dy * dy;
      const softenedSquared = distanceSquared + well.softening * well.softening;
      const softenedRadiusSquared = well.radius * well.radius + well.softening * well.softening;
      const scale = well.gravityStrength * softenedRadiusSquared * Math.sqrt(softenedRadiusSquared) /
        (well.radius * softenedSquared * Math.sqrt(softenedSquared));
      x += dx * scale;
      y += dy * scale;
    }
    return { x, y };
  }
}