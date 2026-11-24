import type { Vec2 } from '../weapons/types';
import { bounce } from '../weapons/behaviours/bounce';

export interface WorldObject {
  id: number; kind: 'blast_cocoon' | 'antlion_pit'; pos: Vec2; vel: Vec2;
  armed: boolean; fuseMs: number; ownerId: string; data: { placedTurn: number; triggered: boolean };
}
export interface WorldObjectsSnapshot { nextId: number; bodies: WorldObject[] }

export class WorldObjects {
  readonly bodies: WorldObject[] = [];
  private nextId = 0;

  spawn(kind: WorldObject['kind'], pos: Vec2, ownerId: string, turn: number): boolean {
    if (this.bodies.length >= 128) return false;
    this.bodies.push({ id: this.nextId++, kind, pos: { ...pos }, vel: { x: 0, y: 0 }, armed: false, fuseMs: kind === 'blast_cocoon' ? 5000 : 0, ownerId, data: { placedTurn: turn, triggered: false } });
    return true;
  }

  snapshot(): WorldObjectsSnapshot { return { nextId: this.nextId, bodies: structuredClone(this.bodies) }; }

  restore(snapshot: WorldObjectsSnapshot): void {
    this.nextId = snapshot.nextId;
    this.bodies.splice(0, this.bodies.length, ...structuredClone(snapshot.bodies));
  }

  step(dt: number, elapsed: number, turn: number, gravity: (pos: Vec2) => Vec2, solid: (pos: Vec2) => boolean, normal: (pos: Vec2) => Vec2, targets: Vec2[], explode: (body: WorldObject) => void): void {
    for (const body of this.bodies) {
      const g = gravity(body.pos);
      body.vel.x += g.x * dt; body.vel.y += g.y * dt;
      const next = { x: body.pos.x + body.vel.x * dt, y: body.pos.y + body.vel.y * dt };
      if (solid(next)) bounce(body.vel, normal(next), body.kind === 'blast_cocoon' ? 0.2 : 0, 0.8);
      else body.pos = next;
      if (body.kind === 'antlion_pit' && turn > body.data.placedTurn) body.armed = true;
      if (body.armed && !body.data.triggered && targets.some((pos) => Math.hypot(pos.x - body.pos.x, pos.y - body.pos.y) <= 28)) { body.data.triggered = true; body.fuseMs = 1000; }
      if (body.kind === 'blast_cocoon' || body.data.triggered) body.fuseMs -= elapsed;
      if ((body.kind === 'blast_cocoon' || body.data.triggered) && body.fuseMs <= 0) explode(body);
    }
    for (let i = this.bodies.length - 1; i >= 0; i--) if ((this.bodies[i].kind === 'blast_cocoon' || this.bodies[i].data.triggered) && this.bodies[i].fuseMs <= 0) this.bodies.splice(i, 1);
  }
}