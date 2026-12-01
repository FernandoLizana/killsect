import type { Action } from './bindings';
import type { TextKey } from '../i18n';

export const weaponCategories: { action: Action; label: TextKey; weapons: string[] }[] = [
  { action: 'category1', label: 'categoryLaunchers', weapons: ['bazooka'] },
  { action: 'category2', label: 'categoryGrenades', weapons: ['gall_grenade', 'egg_sac'] },
  { action: 'category3', label: 'categoryExplosives', weapons: ['blast_cocoon', 'antlion_pit'] },
  { action: 'category4', label: 'categoryMelee', weapons: ['hopper_kick', 'formic_spit'] },
  { action: 'category5', label: 'categorySprayers', weapons: ['insecticide', 'flamethrower'] },
  { action: 'category6', label: 'categoryUtility', weapons: ['wings', 'silk_line', 'skip'] },
];