import type { WeaponDef } from './types';

export class WeaponRegistry {
  private weapons = new Map<string, WeaponDef>();

  register(weapon: WeaponDef): void { this.weapons.set(weapon.id, weapon); }
  get(id: string): WeaponDef | undefined { return this.weapons.get(id); }
  all(): WeaponDef[] { return [...this.weapons.values()]; }
}