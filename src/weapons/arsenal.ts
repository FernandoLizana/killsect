import { ballistic } from './behaviours';
import { blast } from './effects';
import { bazooka } from './bazooka';
import type { WeaponDef } from './types';

export const gall: WeaponDef = {
  id: 'gall_grenade', nameKey: 'gall', kind: 'thrown', aimMode: 'arc', ammo: 'infinite', delayTurns: 0,
  minPower: 200, maxPower: 560, chargeTimeMs: 900, gravityFactor: 1, windFactor: 0, restitution: 0.35, friction: 0.8,
  fuse: { minMs: 1000, maxMs: 5000, selectable: true }, endsTurn: true,
  projectile: { id: 'gall', radius: 7, maxLifetimeMs: 10000, armAfterMs: 100, behaviour: ballistic, onImpact: blast({ carveRadius: 36, damageRadius: 50, maxDamage: 45 }) },
};

export const eggSac: WeaponDef = {
  ...gall, id: 'egg_sac', nameKey: 'eggSac', ammo: 3,
  fuse: { minMs: 3000, maxMs: 3000, selectable: false },
  projectile: { ...gall.projectile, id: 'egg_sac', onImpact: blast({ carveRadius: 18, damageRadius: 26, maxDamage: 15 }) },
};

export const larva: WeaponDef = {
  ...gall, id: 'larva', kind: 'projectile', fuse: undefined,
  projectile: { ...gall.projectile, id: 'larva', radius: 4, armAfterMs: 150, onImpact: blast({ carveRadius: 14, damageRadius: 22, maxDamage: 15 }) },
};

export const skip: WeaponDef = { ...bazooka, id: 'skip', nameKey: 'skip', kind: 'utility', aimMode: 'none' };