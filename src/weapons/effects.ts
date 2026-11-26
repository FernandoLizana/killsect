import type { ImpactEffect } from './types';

export function blast({ carveRadius, damageRadius, maxDamage }: {
  carveRadius: number; damageRadius: number; maxDamage: number;
}): ImpactEffect {
  return {
    damageRadius, maxDamage,
    apply(ctx) {
      ctx.terrain.carve(ctx.position, carveRadius);
      ctx.actors.damageInRadius(ctx.position, damageRadius, maxDamage, ctx.body.ownerId);
    },
  };
}