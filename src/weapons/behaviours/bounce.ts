import type { Vec2 } from '../types';

export function bounce(velocity: Vec2, normal: Vec2, restitution: number, friction: number): void {
  const normalSpeed = velocity.x * normal.x + velocity.y * normal.y;
  if (normalSpeed >= 0) return;
  const tangentX = velocity.x - normal.x * normalSpeed;
  const tangentY = velocity.y - normal.y * normalSpeed;
  velocity.x = tangentX * friction - normal.x * normalSpeed * restitution;
  velocity.y = tangentY * friction - normal.y * normalSpeed * restitution;
}