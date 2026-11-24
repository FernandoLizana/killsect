import { ballistic } from './behaviours';
import { blast } from './effects';
import type { WeaponDef } from './types';

export const bazooka: WeaponDef = {
  id: 'bazooka', nameKey: 'bazooka', kind: 'projectile', ammo: 'infinite', delayTurns: 0, endsTurn: true, windFactor: 1,
  minPower: 220, maxPower: 620, chargeTimeMs: 900, aimMode: 'arc',
  projectile: {
    id: 'rocket', radius: 5, maxLifetimeMs: 6000, armAfterMs: 100,
    trail: true, behaviour: ballistic,
    onImpact: blast({ carveRadius: 34, damageRadius: 48, maxDamage: 45 }),
  },
};