import type { Vec2 } from '../types';

export function splitDirections(up: Vec2, count: number, random: () => number): Vec2[] {
  return Array.from({ length: count }, () => {
    const angle = (random() * 2 - 1) * 50 * Math.PI / 180;
    const speed = 160 + random() * 100;
    return { x: (up.x * Math.cos(angle) - up.y * Math.sin(angle)) * speed, y: (up.x * Math.sin(angle) + up.y * Math.cos(angle)) * speed };
  });
}