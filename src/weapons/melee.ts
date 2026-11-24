import type { Vec2 } from './types';

export function meleeContains(start: Vec2, direction: Vec2, target: Vec2, range: number, radius: number): boolean {
  const x = target.x - start.x, y = target.y - start.y;
  const along = x * direction.x + y * direction.y;
  return along >= 0 && along <= range + radius && Math.abs(x * direction.y - y * direction.x) <= radius;
}