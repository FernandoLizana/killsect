import Phaser from 'phaser';
import { integrate } from '../physics';
import type { InputState } from './TurnAction';
import type { InsectActor } from './Insect';
import type { TerrainBitmap } from '../terrain/TerrainBitmap';
import type { Vec2 } from '../weapons/types';

const CENTER = { x: 960, y: 540 };
const WALK_SPEED = 220;
const surfaceResult = new Phaser.Math.Vector2();
const surfaceNormal = new Phaser.Math.Vector2();

export function findSurface(pos: Vec2, up: Phaser.Math.Vector2, above: number, below: number, terrain: TerrainBitmap): Phaser.Math.Vector2 | null {
  for (let distance = above; distance >= -below; distance -= 0.5) {
    const x = pos.x + up.x * distance; const y = pos.y + up.y * distance;
    if (terrain.isSolidAt(x, y)) return surfaceResult.set(x + up.x * 0.5, y + up.y * 0.5);
  }
  return null;
}

export function updateInsectLocalUp(actor: InsectActor, terrain: TerrainBitmap): void {
  if (actor.grounded) terrain.normalAt(actor.position, actor.localUp);
  else actor.localUp.set(actor.position.x - CENTER.x, actor.position.y - CENTER.y).normalize();
}

export function stepInsect(
  actor: InsectActor,
  input: Pick<InputState, 'walk'>,
  terrain: TerrainBitmap,
  gravityAt: (pos: Vec2) => Vec2,
  dt: number,
): void {
  const { position, velocity } = actor;
  updateInsectLocalUp(actor, terrain);
  if (actor.grounded) {
    const normal = actor.localUp;
    const radialUp = position.clone().subtract(CENTER).normalize();
    if (normal.dot(radialUp) >= 0) {
      const support = findSurface(position, normal, 2, 3, terrain);
      if (support) {
        const tangent = new Phaser.Math.Vector2(-normal.y, normal.x);
        if (!input.walk) { position.copy(support); return; }
        const next = support.clone().add(tangent.clone().scale(input.walk * WALK_SPEED * dt));
        const surface = findSurface(next, normal, 8, 8, terrain);
        if (surface) {
          const surfaceUp = terrain.normalAt(surface, surfaceNormal);
          const surfaceRadialUp = surface.clone().subtract(CENTER).normalize();
          if (surfaceUp.dot(surfaceRadialUp) >= Math.cos(70 * Math.PI / 180)) { position.copy(surface); return; }
        }
        velocity.copy(tangent).scale(input.walk * WALK_SPEED);
      }
    }
    actor.grounded = false;
  }
  const previous = position.clone();
  integrate(position, velocity, gravityAt(position), dt);
  const movement = position.clone().subtract(previous);
  const steps = Math.max(1, Math.ceil(movement.length() * 2));
  for (let i = 1; i <= steps; i++) {
    const sample = previous.clone().add(movement.clone().scale(i / steps));
    if (terrain.isSolid(sample)) {
      position.copy(previous.add(movement.scale((i - 1) / steps)));
      velocity.set(0, 0); actor.grounded = true; break;
    }
  }
}