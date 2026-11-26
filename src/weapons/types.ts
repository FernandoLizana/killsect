export interface Vec2 { x: number; y: number }

export type WeaponKind = 'projectile' | 'thrown' | 'hitscan' | 'spray' | 'melee' | 'placed' | 'walker' | 'strike' | 'tool' | 'utility';
export interface WeaponDef {
  id: string;
  nameKey: import('../i18n').TextKey;
  kind: WeaponKind;
  ammo: number | 'infinite';
  delayTurns: number;
  shotsPerTurn?: number;
  fuse?: { minMs: number; maxMs: number; selectable: boolean };
  windFactor?: number;
  gravityFactor?: number;
  restitution?: number;
  friction?: number;
  endsTurn?: boolean;
  retreatMs?: number;
  minPower: number;
  maxPower: number;
  chargeTimeMs: number;
  aimMode: 'arc' | 'point' | 'actor' | 'none';
  projectile: ProjectileDef;
}

export interface ProjectileDef {
  id: string;
  radius: number;
  maxLifetimeMs: number;
  armAfterMs: number;
  trail?: boolean;
  behaviour: ProjectileBehaviour;
  onImpact: ImpactEffect;
}

export interface ProjectileBody {
  id: string;
  weaponId: string;
  ownerId: string;
  pos: Vec2;
  vel: Vec2;
  radius: number;
  alive: boolean;
  ageMs: number;
  armed: boolean;
  data: Record<string, unknown>;
}

export interface ProjectileBehaviour {
  onSpawn?: (body: ProjectileBody) => void;
  onStep: (body: ProjectileBody, ctx: StepContext) => void;
  onCollide?: (body: ProjectileBody, ctx: ImpactContext) => boolean | void;
}

export interface ImpactEffect { apply: (ctx: ImpactContext) => void; damageRadius?: number; maxDamage?: number }

export interface StepContext {
  dt: number;
  gravityAt: (pos: Vec2) => Vec2;
  solids: { isSolid: (pos: Vec2) => boolean; normalAt: (pos: Vec2) => Vec2 };
  actorHitTest: (pos: Vec2, projectileRadius: number) => boolean;
  hazardAt?: (pos: Vec2, radius: number) => Vec2 | null;
}

export interface ImpactContext {
  position: Vec2;
  normal: Vec2;
  body: ProjectileBody;
  terrain: { carve: (pos: Vec2, r: number) => void };
  actors: { damageInRadius: (pos: Vec2, r: number, max: number, ownerId?: string) => void };
}