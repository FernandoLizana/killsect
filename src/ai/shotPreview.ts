import { integrate } from '../physics';
import { bounce } from '../weapons/behaviours/bounce';
import type { Vec2, WeaponDef } from '../weapons/types';

export interface PreviewActor { position: Vec2; radius: number; hp: number; team: number }
export interface ShotPreviewOptions {
  weapon: WeaponDef;
  origin: Vec2;
  localUp: Vec2;
  angle: number;
  power: number;
  fuseMs: number;
  bounce: 'low' | 'high';
  wind: Vec2;
  gravityAt: (position: Vec2) => Vec2;
  isSolid: (position: Vec2) => boolean;
  normalAt: (position: Vec2) => Vec2;
  hazardAt: (position: Vec2, radius: number) => Vec2 | null;
  actors: PreviewActor[];
  inWorld: (position: Vec2) => boolean;
}
export interface ShotPreview {
  point: Vec2;
  timeMs: number;
  leftWorld: boolean;
  hitActor: PreviewActor | null;
  hazard: boolean;
  detonated: boolean;
}

const STEP = 1 / 60;
const ELAPSED_MS = 1000 / 60;

export function previewShot(options: ShotPreviewOptions): ShotPreview {
  const { weapon } = options;
  const cosine = Math.cos(options.angle); const sine = Math.sin(options.angle);
  const direction = { x: options.localUp.x * cosine - options.localUp.y * sine, y: options.localUp.x * sine + options.localUp.y * cosine };
  const position = { x: options.origin.x + options.localUp.x * 30 + direction.x * 24, y: options.origin.y + options.localUp.y * 30 + direction.y * 24 };
  const velocity = { x: direction.x * options.power, y: direction.y * options.power };
  const maxTime = weapon.projectile.maxLifetimeMs;
  let timeMs = 0;
  let fuseLeft = weapon.fuse ? options.fuseMs : Number.POSITIVE_INFINITY;
  while (timeMs < maxTime) {
    const previous = { ...position };
    const gravity = options.gravityAt(position);
    integrate(position, velocity, {
      x: gravity.x * (weapon.gravityFactor ?? 1) + options.wind.x * (weapon.windFactor ?? 0),
      y: gravity.y * (weapon.gravityFactor ?? 1) + options.wind.y * (weapon.windFactor ?? 0),
    }, STEP);
    timeMs += ELAPSED_MS;
    if (Number.isFinite(fuseLeft)) fuseLeft -= ELAPSED_MS;
    const distance = Math.hypot(position.x - previous.x, position.y - previous.y);
    const samples = Math.max(1, Math.ceil(distance / Math.max(1, weapon.projectile.radius / 2)));
    let collision: Vec2 | null = null;
    let collisionNormal: Vec2 | null = null;
    let hitActor: PreviewActor | null = null;
    let hazard = false;
    const armed = timeMs >= weapon.projectile.armAfterMs;
    for (let index = 1; index <= samples; index++) {
      const sample = {
        x: previous.x + (position.x - previous.x) * index / samples,
        y: previous.y + (position.y - previous.y) * index / samples,
      };
      const hazardNormal = options.hazardAt(sample, weapon.projectile.radius);
      const actor = weapon.id === 'larva' || !armed ? null : options.actors.find((candidate) =>
        candidate.hp > 0 && Math.hypot(sample.x - candidate.position.x, sample.y - candidate.position.y) <= candidate.radius + weapon.projectile.radius) ?? null;
      if (hazardNormal || options.isSolid(sample) || actor) {
        collision = sample;
        collisionNormal = hazardNormal ?? options.normalAt(sample);
        hitActor = actor;
        hazard = Boolean(hazardNormal);
        break;
      }
    }
    const expired = fuseLeft <= 0;
    if (collision || expired) {
      if (collision) { position.x = collision.x; position.y = collision.y; }
      if (collision && weapon.kind === 'thrown' && !expired && !hazard && collisionNormal) {
        bounce(velocity, collisionNormal, options.bounce === 'high' ? 0.65 : weapon.restitution ?? 0.35, weapon.friction ?? 0.8);
        position.x = previous.x + collisionNormal.x;
        position.y = previous.y + collisionNormal.y;
        continue;
      }
      return { point: { ...position }, timeMs, leftWorld: !options.inWorld(position), hitActor, hazard, detonated: true };
    }
    if (!options.inWorld(position)) return { point: { ...position }, timeMs, leftWorld: true, hitActor: null, hazard: false, detonated: false };
  }
  return { point: { ...position }, timeMs, leftWorld: !options.inWorld(position), hitActor: null, hazard: false, detonated: false };
}

export function scoreShotLanding(preview: ShotPreview, weapon: WeaponDef, shooter: PreviewActor, actors: PreviewActor[], options: {
  waterLevel?: number;
  nearWorldEdge?: (position: Vec2) => boolean;
  retreatPoint?: Vec2;
} = {}): number {
  if (!preview.detonated) return 0;
  const radius = weapon.projectile.onImpact.damageRadius ?? 0;
  const maxDamage = weapon.projectile.onImpact.maxDamage ?? 0;
  let score = 0;
  for (const actor of actors) {
    if (actor.hp <= 0) continue;
    const distance = Math.hypot(preview.point.x - actor.position.x, preview.point.y - actor.position.y);
    const damage = radius > 0 ? maxDamage * Math.max(0, 1 - distance / radius) : 0;
    if (actor.team === shooter.team) score -= damage * 1.5;
    else {
      score += damage;
      if (damage >= actor.hp) score += 35;
      const nearWater = options.waterLevel !== undefined && actor.position.y > options.waterLevel - 70;
      if ((nearWater || options.nearWorldEdge?.(actor.position)) && damage > 0) score += 18;
      if (preview.leftWorld && damage > 0) score += 15;
    }
  }
  const retreat = options.retreatPoint ?? shooter.position;
  if ((options.waterLevel !== undefined && retreat.y > options.waterLevel - 70) || options.nearWorldEdge?.(retreat)) score -= 20;
  return score;
}