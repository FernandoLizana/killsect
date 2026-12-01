import Phaser from 'phaser';
import { integrate } from '../physics';
import type { InputState } from './TurnAction';
import type { InsectActor } from './Insect';
import type { TerrainBitmap } from '../terrain/TerrainBitmap';
import type { TerrainWorld } from '../terrain/TerrainWorld';
import type { Vec2 } from '../weapons/types';

const WALK_SPEED = 220;
const surfaceResult = new Phaser.Math.Vector2();
const surfaceNormal = new Phaser.Math.Vector2();

export function findSurface(pos: Vec2, up: Phaser.Math.Vector2, above: number, below: number, terrain: TerrainBitmap | TerrainWorld): Phaser.Math.Vector2 | null {
  for (let distance = above; distance >= -below; distance -= 0.5) {
    const x = pos.x + up.x * distance; const y = pos.y + up.y * distance;
    if (terrain.isSolidAt(x, y)) return surfaceResult.set(x + up.x * 0.5, y + up.y * 0.5);
  }
  return null;
}

export function updateInsectLocalUp(actor: InsectActor, terrain: TerrainWorld): void {
  actor.planetIndex = terrain.nearestPlanetIndex(actor.position, actor.planetIndex);
  const planet = terrain.planets[actor.planetIndex];
  if (!planet) return;
  if (terrain.isFlat && !actor.grounded) actor.localUp.set(0, -1);
  else if (actor.grounded) planet.normalAt(actor.position, actor.localUp);
  else if (planet.shape.kind === 'round') actor.localUp.set(actor.position.x - planet.center.x, actor.position.y - planet.center.y).normalize();
  else planet.outwardAt(actor.position, actor.localUp);
}

export function stepInsect(
  actor: InsectActor,
  input: Pick<InputState, 'walk'> & { chilled?: boolean; jump?: boolean; aim?: number; gravityScale?: number; walkSpeedScale?: number; silkLine?: { anchor: Vec2; length: number; attached: boolean } },
  terrain: TerrainWorld,
  gravityAt: (pos: Vec2) => Vec2,
  dt: number,
): void {
  const { position, velocity } = actor;
  updateInsectLocalUp(actor, terrain);
  if (actor.grounded) {
    const planet = terrain.planets[actor.planetIndex];
    if (!planet) { actor.grounded = false; return; }
    const normal = actor.localUp;
    const radialUp = terrain.isFlat ? new Phaser.Math.Vector2(0, -1) : planet.shape.kind === 'round' ? position.clone().subtract(planet.center).normalize() : planet.outwardAt(position);
    const walkableSurface = terrain.isFlat ? normal.dot(radialUp) >= Math.cos(70 * Math.PI / 180) : planet.shape.kind !== 'round' || normal.dot(radialUp) >= 0;
    if (walkableSurface) {
      const support = findSurface(position, normal, 2, 3, planet);
      if (support) {
        const tangent = new Phaser.Math.Vector2(-normal.y, normal.x);
        const icySupport = planet.isIceAt(support.x - normal.x * 1.5, support.y - normal.y * 1.5);
        let walkSpeed = input.walk * WALK_SPEED * (input.chilled ? 0.5 : 1) * (input.walkSpeedScale ?? 1);
        if (icySupport) {
          const currentSpeed = velocity.dot(tangent);
          walkSpeed = currentSpeed + (walkSpeed - currentSpeed) * Math.min(1, dt * 5);
          velocity.copy(tangent).scale(walkSpeed);
          if (!input.walk && Math.abs(walkSpeed) < 1) { velocity.set(0, 0); position.copy(support); return; }
        } else if (!input.walk) { position.copy(support); return; }
        const next = support.clone().add(tangent.clone().scale(walkSpeed * dt));
        const surface = findSurface(next, normal, 8, 8, planet);
        if (surface) {
          const surfaceUp = planet.normalAt(surface, surfaceNormal);
          const surfaceRadialUp = terrain.isFlat ? radialUp : planet.shape.kind === 'round' ? surface.clone().subtract(planet.center).normalize() : planet.outwardAt(surface);
          if (terrain.isFlat ? surfaceUp.dot(surfaceRadialUp) >= Math.cos(70 * Math.PI / 180) : planet.shape.kind !== 'round' || surfaceUp.dot(surfaceRadialUp) >= Math.cos(70 * Math.PI / 180)) { position.copy(surface); return; }
        }
        velocity.copy(tangent).scale(walkSpeed);
      }
    }
    actor.grounded = false;
  }
  const silkLine = input.silkLine;
  if (silkLine?.attached && !actor.grounded) {
    const shortening = input.jump || (input.aim ?? 0) < 0;
    const lengthening = !shortening && (input.aim ?? 0) > 0;
    silkLine.length = Phaser.Math.Clamp(silkLine.length + (lengthening ? 24 : shortening ? -24 : 0) * dt, 40, 360);
    const radial = position.clone().subtract(silkLine.anchor);
    const distance = radial.length();
    if (distance > 0) {
      radial.scale(1 / distance);
      const ropeTangent = new Phaser.Math.Vector2(-radial.y, radial.x);
      const localTangent = new Phaser.Math.Vector2(-actor.localUp.y, actor.localUp.x);
      const orientation = Math.sign(ropeTangent.dot(localTangent)) || 1;
      velocity.add(ropeTangent.scale(input.walk * orientation * 260 * dt));
    }
  }
  const previous = position.clone();
  const gravity = gravityAt(position);
  integrate(position, velocity, { x: gravity.x * (input.gravityScale ?? 1), y: gravity.y * (input.gravityScale ?? 1) }, dt);
  const movement = position.clone().subtract(previous);
  const steps = Math.max(1, Math.ceil(movement.length() * 2));
  for (let i = 1; i <= steps; i++) {
    const sample = previous.clone().add(movement.clone().scale(i / steps));
    const planetIndex = terrain.planets.findIndex((planet) => planet.isSolid(sample));
    if (planetIndex >= 0) {
      position.copy(previous.add(movement.scale((i - 1) / steps)));
      actor.planetIndex = planetIndex;
      terrain.planets[planetIndex]?.normalAt(position, actor.localUp);
      if (terrain.isFlat && actor.localUp.y > -Math.cos(70 * Math.PI / 180)) {
        const normal = actor.localUp;
        const intoWall = velocity.dot(normal);
        if (intoWall < 0) velocity.subtract(normal.clone().scale(intoWall));
        actor.grounded = false;
        break;
      }
      velocity.set(0, 0); actor.grounded = true; break;
    }
  }
  if (silkLine?.attached) {
    if (actor.grounded) { silkLine.attached = false; return; }
    const radial = position.clone().subtract(silkLine.anchor);
    const distance = radial.length();
    if (distance > silkLine.length && distance > 0) {
      radial.scale(1 / distance);
      position.set(silkLine.anchor.x + radial.x * silkLine.length, silkLine.anchor.y + radial.y * silkLine.length);
      const outwardSpeed = velocity.dot(radial);
      if (outwardSpeed > 0) velocity.subtract(radial.scale(outwardSpeed));
    }
  }
}