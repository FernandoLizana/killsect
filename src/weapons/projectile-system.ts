import { integrate } from '../physics';
import type { ImpactContext, ProjectileBody, StepContext, Vec2, WeaponDef } from './types';

export class ProjectileSystem {
  private projectiles: { body: ProjectileBody; weapon: WeaponDef }[] = [];
  private nextId = 0;

  constructor(
    private context: Omit<StepContext, 'dt'>,
    private inWorld: (pos: Vec2) => boolean,
    private showBlast: (pos: Vec2, radius: number) => void,
    private terrain: ImpactContext['terrain'],
    private actors: ImpactContext['actors'],
  ) {}

  get bodies(): ProjectileBody[] { return this.projectiles.map(({ body }) => body); }

  spawn(weapon: WeaponDef, ownerId: string, pos: Vec2, vel: Vec2): void {
    const body: ProjectileBody = {
      id: String(this.nextId++), weaponId: weapon.id, ownerId,
      pos: { ...pos }, vel: { ...vel }, radius: weapon.projectile.radius,
      alive: true, ageMs: 0, armed: false, data: {},
    };
    weapon.projectile.behaviour.onSpawn?.(body);
    this.projectiles.push({ body, weapon });
  }

  step(dt: number, elapsedMs: number): void {
    for (const { body, weapon } of this.projectiles) {
      if (!body.alive) continue;
      const def = weapon.projectile;
      const previous = { ...body.pos };
      integrate(body.pos, body.vel, this.context.gravityAt(body.pos), dt);
      def.behaviour.onStep(body, { ...this.context, dt });
      body.ageMs += elapsedMs;
      body.armed = body.ageMs >= def.armAfterMs;
      const distance = Math.hypot(body.pos.x - previous.x, body.pos.y - previous.y);
      const samples = Math.max(1, Math.ceil(distance / Math.max(1, body.radius / 2)));
      let collision: Vec2 | null = null;
      for (let i = 1; i <= samples; i++) {
        const sample = {
          x: previous.x + (body.pos.x - previous.x) * i / samples,
          y: previous.y + (body.pos.y - previous.y) * i / samples,
        };
        if (this.context.solids.isSolid(sample) || (body.armed && this.context.actorHitTest(sample, body.radius))) {
          collision = sample;
          break;
        }
      }
      if (collision) {
        body.pos = collision;
        const ctx: ImpactContext = {
          position: { ...body.pos }, normal: this.context.solids.normalAt(body.pos), body,
          terrain: { carve: (pos, r) => { this.terrain.carve(pos, r); this.showBlast(pos, r); } },
          actors: this.actors,
        };
        if (def.behaviour.onCollide?.(body, ctx) !== true) {
          def.onImpact.apply(ctx);
          body.alive = false;
        }
      }
      if (body.ageMs > def.maxLifetimeMs || !this.inWorld(body.pos)) body.alive = false;
    }
    this.projectiles = this.projectiles.filter(({ body }) => body.alive);
  }
}