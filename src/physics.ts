import type { Vec2 } from './weapons/types';

export function integrate(pos: Vec2, vel: Vec2, gravity: Vec2, dt: number): void {
  vel.x += gravity.x * dt;
  vel.y += gravity.y * dt;
  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
}