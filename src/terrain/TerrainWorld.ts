import Phaser from 'phaser';
import { surfaceRadius } from '../planet';
import type { Vec2 } from '../weapons/types';
import { TerrainBitmap } from './TerrainBitmap';

export type TerrainCarve = { planetIndex: number; x: number; y: number; radius: number };
export interface GravityWellSource { center: Vec2; radius: number; gravityStrength: number; softening: number }

export class TerrainWorld {
  constructor(readonly planets: TerrainBitmap[], readonly gravityWells: GravityWellSource[] = []) {}

  get carves(): TerrainCarve[] {
    return this.planets.flatMap((planet, planetIndex) => planet.carves.map((carve) => ({ planetIndex, ...carve })));
  }

  isSolid(pos: Vec2): boolean { return this.planets.some((planet) => planet.isSolid(pos)); }
  isSolidAt(x: number, y: number): boolean { return this.isSolid({ x, y }); }

  planetIndexAt(pos: Vec2, preferredIndex?: number): number {
    const solid = this.planets.map((planet, index) => ({ planet, index }))
      .filter(({ planet }) => planet.isSolid(pos));
    if (preferredIndex !== undefined && solid.some(({ index }) => index === preferredIndex)) return preferredIndex;
    const candidates = solid.length ? solid : this.planets.map((planet, index) => ({ planet, index }));
    let bestIndex = 0;
    let bestDistance = Infinity;
    for (const { planet, index } of candidates) {
      const dx = pos.x - planet.center.x;
      const dy = pos.y - planet.center.y;
      const expected = surfaceRadius(Math.atan2(dy, dx), planet.seed, planet.preset, planet.radiusScale);
      const distance = Math.abs(Math.hypot(dx, dy) - expected);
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
    let y = 0;
    for (const planet of this.planets) {
      const dx = planet.center.x - pos.x;
      const dy = planet.center.y - pos.y;
      const radius = planet.gravityRadius;
      const softening = Math.max(8, radius * 0.18);
      const distanceSquared = dx * dx + dy * dy;
      const softenedSquared = distanceSquared + softening * softening;
      const scale = planet.gravityStrength * Math.pow(radius * radius + softening * softening, 1.5) /
        (radius * Math.pow(softenedSquared, 1.5));
      x += dx * scale;
      y += dy * scale;
    }
    for (const well of this.gravityWells) {
      const dx = well.center.x - pos.x;
      const dy = well.center.y - pos.y;
      const distanceSquared = dx * dx + dy * dy;
      const softenedSquared = distanceSquared + well.softening * well.softening;
      const scale = well.gravityStrength * Math.pow(well.radius * well.radius + well.softening * well.softening, 1.5) /
        (well.radius * Math.pow(softenedSquared, 1.5));
      x += dx * scale;
      y += dy * scale;
    }
    return { x, y };
  }
}