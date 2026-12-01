import { integrate } from '../physics';
import { bounce } from './behaviours/bounce';
import { fuseExpired } from './behaviours/fuse';
import { splitDirections } from './behaviours/split';
import { larva } from './arsenal';
import type { ImpactContext, ProjectileBody, StepContext, Vec2, WeaponDef } from './types';

export interface ProjectileSnapshot { nextId: number; bodies: ProjectileBody[] }
export interface ProjectileViewEvents {
  onBounce?: (body: ProjectileBody) => void;
  onImpact?: (body: ProjectileBody, position: Vec2) => void;
  onEnd?: (body: ProjectileBody) => void;
}

export function projectileAcceleration(gravity: Vec2, wind: Vec2, velocity: Vec2, weapon: WeaponDef, drag: number): Vec2 {
  const acceleration = { x: gravity.x * (weapon.gravityFactor ?? 1) + wind.x * (weapon.windFactor ?? 0), y: gravity.y * (weapon.gravityFactor ?? 1) + wind.y * (weapon.windFactor ?? 0) };
  if (drag !== 0) { acceleration.x -= velocity.x * drag; acceleration.y -= velocity.y * drag; }
  return acceleration;
}

export class ProjectileSystem {
  private projectiles: { body: ProjectileBody; weapon: WeaponDef }[] = [];
  private nextId = 0;

  constructor(
    private context: Omit<StepContext, 'dt'>,
    private inWorld: (pos: Vec2) => boolean,
    private showBlast: (pos: Vec2, radius: number) => void,
    private terrain: ImpactContext['terrain'],
    private actors: ImpactContext['actors'],
    private random: () => number,
    private readonly viewEvents: ProjectileViewEvents = {},
  ) {}

  get bodies(): ProjectileBody[] { return this.projectiles.map(({ body }) => body); }
  get bodyCount(): number { return this.projectiles.length; }
  bodyAt(index: number): ProjectileBody | undefined { return this.projectiles[index]?.body; }

  snapshot(): ProjectileSnapshot { return { nextId: this.nextId, bodies: structuredClone(this.bodies) }; }

  restore(snapshot: ProjectileSnapshot, getWeapon: (id: string) => WeaponDef): void {
    this.nextId = snapshot.nextId;
    this.projectiles = snapshot.bodies.map((body) => ({ body: structuredClone(body), weapon: getWeapon(body.weaponId) }));
  }

  spawn(weapon: WeaponDef, ownerId: string, pos: Vec2, vel: Vec2, params: Record<string, unknown> = {}): void {
    const body: ProjectileBody = {
      id: String(this.nextId++), weaponId: weapon.id, ownerId,
      pos: { ...pos }, vel: { ...vel }, radius: weapon.projectile.radius,
      alive: true, ageMs: 0, armed: false, data: { ...params },
    };
    weapon.projectile.behaviour.onSpawn?.(body);
    this.projectiles.push({ body, weapon });
  }

  step(dt: number, elapsedMs: number, wind: Vec2 = { x: 0, y: 0 }, drag = 0): void {
    const children: { owner: string; pos: Vec2; vel: Vec2 }[] = [];
    for (const { body, weapon } of this.projectiles) {
      if (!body.alive) continue;
      const def = weapon.projectile;
      const previous = { ...body.pos };
      const gravity = this.context.gravityAt(body.pos);
      integrate(body.pos, body.vel, projectileAcceleration(gravity, wind, body.vel, weapon, drag), dt);
      def.behaviour.onStep(body, { ...this.context, dt });
      body.ageMs += elapsedMs;
      body.armed = body.ageMs >= def.armAfterMs;
      const distance = Math.hypot(body.pos.x - previous.x, body.pos.y - previous.y);
      const samples = Math.max(1, Math.ceil(distance / Math.max(1, body.radius / 2)));
      let collision: Vec2 | null = null;
      let hazardNormal: Vec2 | null = null;
      for (let i = 1; i <= samples; i++) {
        const sample = {
          x: previous.x + (body.pos.x - previous.x) * i / samples,
          y: previous.y + (body.pos.y - previous.y) * i / samples,
        };
        hazardNormal = this.context.hazardAt?.(sample, body.radius) ?? null;
        if (hazardNormal || this.context.solids.isSolid(sample) || (weapon.id !== 'larva' && body.armed && this.context.actorHitTest(sample, body.radius))) {
          collision = sample;
          break;
        }
      }
      const expired = fuseExpired(body, elapsedMs);
      if (collision || expired) {
        if (collision) body.pos = collision;
        const ctx: ImpactContext = {
          position: { ...body.pos }, normal: hazardNormal ?? this.context.solids.normalAt(body.pos), body,
          terrain: { carve: (pos, r) => { this.terrain.carve(pos, r); this.showBlast(pos, r); } },
          actors: this.actors,
        };
        if (hazardNormal) {
          this.showBlast(body.pos, Math.max(28, body.radius * 2));
          this.viewEvents.onImpact?.(body, body.pos);
          def.onImpact.apply(ctx);
          body.alive = false;
        } else if (!expired && collision && weapon.kind === 'thrown') {
          const normal = ctx.normal;
          bounce(body.vel, normal, body.data.bounce === 'high' ? 0.65 : weapon.restitution ?? 0.35, weapon.friction ?? 0.8);
          body.pos = { x: previous.x + normal.x, y: previous.y + normal.y };
          this.viewEvents.onBounce?.(body);
        } else if (expired || def.behaviour.onCollide?.(body, ctx) !== true) {
          if (expired && weapon.id === 'egg_sac') {
            const gravity = this.context.gravityAt(body.pos);
            const length = Math.hypot(gravity.x, gravity.y) || 1;
            const up = { x: -gravity.x / length, y: -gravity.y / length };
            for (const vel of splitDirections(up, 5, this.random)) children.push({ owner: body.ownerId, pos: { x: body.pos.x + up.x * 5, y: body.pos.y + up.y * 5 }, vel });
          }
          this.viewEvents.onImpact?.(body, body.pos);
          def.onImpact.apply(ctx);
          body.alive = false;
        }
      }
      if (body.ageMs > def.maxLifetimeMs || !this.inWorld(body.pos)) body.alive = false;
    }
    for (const { body } of this.projectiles) if (!body.alive) this.viewEvents.onEnd?.(body);
    this.projectiles = this.projectiles.filter(({ body }) => body.alive);
    children.forEach(({ owner, pos, vel }) => this.spawn(larva, owner, pos, vel));
  }
}