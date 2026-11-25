import type { PlanetPreset } from '../config/matchConfig';
import { baseRadius, surfaceRadius } from '../planet';
import { presets } from './presets';
import type { Vec2 } from '../weapons/types';

export type PlanetShape =
  | { kind: 'round' }
  | { kind: 'ellipse'; aspect: number; rotation?: number }
  | { kind: 'lobed'; lobes: 2 | 3 | 4; depth: number; phase?: number }
  | { kind: 'bitten'; angle: number; radius: number; depth: number }
  | { kind: 'capsule'; length: number; rotation?: number };

export interface ShapeCore { a: Vec2; b: Vec2 }
export interface ShapeBounds { halfWidth: number; halfHeight: number; radius: number }

export function coreForShape(shape: PlanetShape, center: Vec2, radius: number): ShapeCore {
  if (shape.kind === 'ellipse') {
    const aspect = Math.max(1, shape.aspect);
    const major = radius * Math.sqrt(aspect);
    const minor = radius / Math.sqrt(aspect);
    const focus = Math.sqrt(Math.max(0, major * major - minor * minor));
    if (focus === 0) return { a: center, b: center };
    const rotation = shape.rotation ?? 0;
    const dx = Math.cos(rotation) * focus;
    const dy = Math.sin(rotation) * focus;
    return { a: { x: center.x - dx, y: center.y - dy }, b: { x: center.x + dx, y: center.y + dy } };
  }
  if (shape.kind === 'capsule') {
    if (shape.length === 0) return { a: center, b: center };
    const rotation = shape.rotation ?? 0;
    const dx = Math.cos(rotation) * shape.length / 2;
    const dy = Math.sin(rotation) * shape.length / 2;
    return { a: { x: center.x - dx, y: center.y - dy }, b: { x: center.x + dx, y: center.y + dy } };
  }
  return { a: center, b: center };
}

export function boundsForShape(shape: PlanetShape, radius: number, radiusScale: number): ShapeBounds {
  if (shape.kind === 'ellipse') {
    const aspect = Math.max(1, shape.aspect);
    const major = radius * radiusScale * Math.sqrt(aspect);
    const minor = radius * radiusScale / Math.sqrt(aspect);
    const rotation = shape.rotation ?? 0;
    const halfWidth = Math.sqrt(major * major * Math.cos(rotation) ** 2 + minor * minor * Math.sin(rotation) ** 2);
    const halfHeight = Math.sqrt(major * major * Math.sin(rotation) ** 2 + minor * minor * Math.cos(rotation) ** 2);
    const margin = 72 * radiusScale;
    return { halfWidth: halfWidth + margin, halfHeight: halfHeight + margin, radius: major + margin };
  }
  if (shape.kind === 'capsule') {
    const capsuleRadius = radius * radiusScale + 40 * radiusScale;
    const rotation = shape.rotation ?? 0;
    const halfLength = shape.length / 2;
    const halfWidth = Math.abs(Math.cos(rotation)) * halfLength + capsuleRadius;
    const halfHeight = Math.abs(Math.sin(rotation)) * halfLength + capsuleRadius;
    return { halfWidth, halfHeight, radius: halfLength + capsuleRadius };
  }
  const maxShapeFactor = shape.kind === 'lobed' ? 1 + shape.depth : 1;
  const margin = shape.kind === 'lobed' ? 72 : 40;
  const outer = radius * radiusScale * maxShapeFactor + margin * radiusScale;
  return { halfWidth: outer, halfHeight: outer, radius: outer };
}

export function closestCorePoint(core: ShapeCore, pos: Vec2, center: Vec2): Vec2 {
  if (core.a === core.b) return center;
  const dx = core.b.x - core.a.x;
  const dy = core.b.y - core.a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return center;
  const t = Math.max(0, Math.min(1, ((pos.x - core.a.x) * dx + (pos.y - core.a.y) * dy) / lengthSquared));
  return { x: core.a.x + dx * t, y: core.a.y + dy * t };
}

export function capsuleRadius(t: number, seed: number, preset: PlanetPreset, radiusScale: number): number {
  const along = (t - 0.5) * Math.PI * 2;
  const noise = presets[preset].noise;
  return (baseRadius[preset] + noise * (14 * Math.sin(3 * along + seed) + 8 * Math.sin(7 * along + seed * 0.7) + 4 * Math.sin(13 * along + seed * 1.3))) * radiusScale;
}

export function polarShapeRadius(angle: number, seed: number, preset: PlanetPreset, radiusScale: number, shape: PlanetShape): number {
  const base = surfaceRadius(angle, seed, preset, radiusScale);
  if (shape.kind === 'ellipse') {
    const rotation = shape.rotation ?? 0;
    const localAngle = angle - rotation;
    const aspect = Math.max(1, shape.aspect);
    const factor = 1 / Math.sqrt((Math.cos(localAngle) / Math.sqrt(aspect)) ** 2 + (Math.sin(localAngle) * Math.sqrt(aspect)) ** 2);
    return base * factor;
  }
  if (shape.kind === 'lobed') return base * (1 + shape.depth * Math.cos(shape.lobes * (angle - (shape.phase ?? 0))));
  return base;
}

export function isInsideBite(pos: Vec2, center: Vec2, shape: Extract<PlanetShape, { kind: 'bitten' }>, radius: number, radiusScale: number): boolean {
  return isInsideBiteAt(pos.x, pos.y, center, shape, radius, radiusScale);
}

export function isInsideBiteAt(xPos: number, yPos: number, center: Vec2, shape: Extract<PlanetShape, { kind: 'bitten' }>, radius: number, radiusScale: number): boolean {
  const biteCenterDistance = radius * radiusScale * (1 + shape.radius - shape.depth);
  const biteRadius = radius * radiusScale * shape.radius;
  const x = center.x + Math.cos(shape.angle) * biteCenterDistance;
  const y = center.y + Math.sin(shape.angle) * biteCenterDistance;
  return (xPos - x) ** 2 + (yPos - y) ** 2 <= biteRadius * biteRadius;
}

export function shapeSurfaceRadius(angle: number, seed: number, preset: PlanetPreset, radiusScale: number, shape: PlanetShape): number {
  return shape.kind === 'round' ? surfaceRadius(angle, seed, preset, radiusScale) : polarShapeRadius(angle, seed, preset, radiusScale, shape);
}