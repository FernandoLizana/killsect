import type { Vec2 } from './types';

export interface RayTarget { id: string; pos: Vec2; alive: boolean }
export type RayHit = { pos: Vec2; targetId?: string; normal?: Vec2 };

export function hitscan(start: Vec2, direction: Vec2, length: number, solid: (pos: Vec2) => boolean, normal: (pos: Vec2) => Vec2, targets: RayTarget[]): RayHit | null {
  for (let distance = 0; distance <= length; distance += 2) {
    const pos = { x: start.x + direction.x * distance, y: start.y + direction.y * distance };
    if (solid(pos)) return { pos, normal: normal(pos) };
    const target = targets.find((item) => item.alive && Math.hypot(item.pos.x - pos.x, item.pos.y - pos.y) <= 14);
    if (target) return { pos, targetId: target.id };
  }
  return null;
}