import type { Vec2 } from '../weapons/types';

export interface SimParticle {
  kind: 'gas' | 'fire'; x: number; y: number; vx: number; vy: number; lifeMs: number;
  data: { spray: number; owner: string; turn: number; hits: string[]; mushroom?: boolean };
}

export class SimParticles {
  readonly pool: (SimParticle | null)[] = Array.from({ length: 256 }, () => null);

  spawn(particle: SimParticle): void {
    const index = this.pool.indexOf(null);
    if (index >= 0) this.pool[index] = particle;
  }

  restore(particles: (SimParticle | null)[]): void {
    this.pool.splice(0, this.pool.length, ...structuredClone(particles));
  }

  step(dt: number, elapsed: number, turn: number, wind: Vec2, gravity: (pos: Vec2) => Vec2, solid: (pos: Vec2) => boolean, contact: (particle: SimParticle, solid: boolean) => void): void {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (!p) continue;
      const g = p.kind === 'fire' ? gravity(p) : { x: 0, y: 0 };
      const drag = p.kind === 'gas' ? 1.5 : 0;
      p.vx += (g.x * 0.4 + (wind.x - p.vx) * drag + (p.kind === 'fire' ? wind.x * 0.5 : 0)) * dt;
      p.vy += (g.y * 0.4 + (wind.y - p.vy) * drag + (p.kind === 'fire' ? wind.y * 0.5 : 0)) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.lifeMs -= elapsed;
      const hit = solid(p);
      contact(p, hit);
      if ((p.lifeMs <= 0 && (p.kind === 'fire' || turn > p.data.turn + 1)) || (hit && p.kind === 'fire')) this.pool[i] = null;
      else if (hit) { p.x -= p.vx * dt; p.y -= p.vy * dt; p.vx *= -0.2; p.vy *= -0.2; }
    }
  }
}