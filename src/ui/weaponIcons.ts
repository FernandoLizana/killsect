import Phaser from 'phaser';

export const weaponIconIds = [
  'bazooka', 'gall_grenade', 'egg_sac', 'skip', 'formic_spit', 'hopper_kick',
  'blast_cocoon', 'antlion_pit', 'insecticide', 'flamethrower', 'wings', 'silk_line',
] as const;

export type WeaponIconId = typeof weaponIconIds[number];

export const heldWeaponIds = [
  'bazooka', 'gall_grenade', 'egg_sac', 'formic_spit', 'blast_cocoon', 'insecticide', 'flamethrower',
] as const;

export type HeldWeaponId = typeof heldWeaponIds[number];

export const heldWeaponSpecs: Record<HeldWeaponId, { grip: { x: number; y: number }; muzzle: { x: number; y: number } }> = {
  bazooka: { grip: { x: 6, y: 9 }, muzzle: { x: 30, y: 6 } },
  gall_grenade: { grip: { x: 6, y: 10 }, muzzle: { x: 29, y: 6 } },
  egg_sac: { grip: { x: 6, y: 11 }, muzzle: { x: 28, y: 7 } },
  formic_spit: { grip: { x: 5, y: 9 }, muzzle: { x: 30, y: 7 } },
  blast_cocoon: { grip: { x: 6, y: 10 }, muzzle: { x: 29, y: 7 } },
  insecticide: { grip: { x: 7, y: 11 }, muzzle: { x: 30, y: 5 } },
  flamethrower: { grip: { x: 6, y: 10 }, muzzle: { x: 30, y: 7 } },
};

type Pixel = { x: number; y: number; w?: number; h?: number; color: number; alpha?: number };

const outline = 0x18251e;
const icons: Record<WeaponIconId, Pixel[]> = {
  bazooka: [
    { x: 13, y: 3, w: 6, h: 2, color: outline }, { x: 11, y: 5, w: 10, h: 3, color: 0x6a4328 },
    { x: 9, y: 8, w: 14, h: 3, color: 0x895a34 }, { x: 8, y: 11, w: 16, h: 11, color: 0xd4a66a },
    { x: 10, y: 22, w: 12, h: 3, color: 0xb27b4c }, { x: 12, y: 25, w: 8, h: 2, color: outline },
    { x: 12, y: 11, w: 2, h: 11, color: 0xf0cd91 }, { x: 17, y: 5, w: 1, h: 4, color: 0xb47c49 },
    { x: 19, y: 5, w: 1, h: 4, color: 0xb47c49 }, { x: 13, y: 28, w: 6, h: 2, color: 0xe87536 },
    { x: 14, y: 30, w: 4, h: 1, color: 0xffc45a },
  ],
  gall_grenade: [
    { x: 11, y: 8, w: 10, h: 2, color: outline }, { x: 8, y: 10, w: 16, h: 3, color: 0x344c25 },
    { x: 6, y: 13, w: 20, h: 11, color: 0x5c8435 }, { x: 8, y: 24, w: 16, h: 3, color: 0x3e612c },
    { x: 11, y: 27, w: 10, h: 2, color: outline }, { x: 11, y: 14, w: 3, h: 3, color: 0x93b84b },
    { x: 19, y: 17, w: 3, h: 3, color: 0x80a83d }, { x: 9, y: 20, w: 3, h: 3, color: 0x759d3c },
    { x: 16, y: 7, w: 2, h: 4, color: 0xd1a95e }, { x: 18, y: 5, w: 2, h: 2, color: 0xe87a35 },
    { x: 20, y: 3, w: 2, h: 2, color: 0xffd45e },
  ],
  egg_sac: [
    { x: 10, y: 7, w: 12, h: 2, color: 0xe1ddc2 }, { x: 7, y: 9, w: 18, h: 15, color: 0xbab79e },
    { x: 9, y: 24, w: 14, h: 3, color: outline }, { x: 8, y: 12, w: 6, h: 7, color: 0xe8e5cb },
    { x: 15, y: 10, w: 6, h: 7, color: 0xe8e5cb }, { x: 17, y: 18, w: 6, h: 6, color: 0xe8e5cb },
    { x: 10, y: 19, w: 6, h: 6, color: 0xd8d6bf }, { x: 12, y: 14, w: 4, h: 7, color: 0xf4efd7 },
    { x: 8, y: 11, w: 2, h: 2, color: 0x8d917e }, { x: 23, y: 13, w: 2, h: 3, color: 0x8d917e },
  ],
  skip: [
    { x: 7, y: 5, w: 18, h: 4, color: outline }, { x: 9, y: 9, w: 14, h: 4, color: 0x91b89a },
    { x: 11, y: 13, w: 10, h: 4, color: 0xbdd5b3 }, { x: 13, y: 17, w: 6, h: 3, color: 0x91b89a },
    { x: 11, y: 20, w: 10, h: 3, color: 0x769c82 }, { x: 9, y: 23, w: 14, h: 3, color: outline },
    { x: 7, y: 26, w: 18, h: 3, color: 0x4c755f }, { x: 8, y: 7, w: 16, h: 1, color: 0xd8e7c8 },
    { x: 10, y: 25, w: 12, h: 1, color: 0x9cc49a },
  ],
  formic_spit: [
    { x: 5, y: 17, w: 7, h: 4, color: outline }, { x: 7, y: 14, w: 5, h: 3, color: 0x5c842d },
    { x: 9, y: 12, w: 5, h: 3, color: 0xa9d044 }, { x: 12, y: 16, w: 8, h: 5, color: 0xd0df4b },
    { x: 18, y: 13, w: 7, h: 4, color: outline }, { x: 18, y: 11, w: 5, h: 3, color: 0x81b13b },
    { x: 19, y: 17, w: 6, h: 3, color: 0xc3d84a }, { x: 11, y: 21, w: 6, h: 3, color: 0x80ae35 },
    { x: 13, y: 10, w: 3, h: 3, color: 0xe4ee67 }, { x: 25, y: 15, w: 3, h: 2, color: 0xeff273 },
    { x: 4, y: 13, w: 2, h: 2, color: 0xbada46 },
  ],
  hopper_kick: [
    { x: 8, y: 4, w: 5, h: 6, color: outline }, { x: 10, y: 6, w: 4, h: 5, color: 0x5b7d36 },
    { x: 13, y: 10, w: 5, h: 5, color: 0x80a64b }, { x: 17, y: 14, w: 5, h: 6, color: outline },
    { x: 18, y: 16, w: 4, h: 5, color: 0x65893b }, { x: 21, y: 20, w: 5, h: 5, color: 0x4d7134 },
    { x: 24, y: 23, w: 5, h: 4, color: outline }, { x: 26, y: 24, w: 4, h: 2, color: 0x98724a },
    { x: 15, y: 11, w: 2, h: 2, color: 0xb6cf62 }, { x: 21, y: 17, w: 2, h: 2, color: 0xb6cf62 },
    { x: 19, y: 12, w: 2, h: 4, color: 0xd0bc65 }, { x: 22, y: 11, w: 2, h: 4, color: 0xd0bc65 },
    { x: 25, y: 10, w: 2, h: 4, color: 0xd0bc65 },
  ],
  blast_cocoon: [
    { x: 13, y: 4, w: 6, h: 2, color: outline }, { x: 10, y: 6, w: 12, h: 3, color: 0xd8c9a0 },
    { x: 8, y: 9, w: 16, h: 14, color: 0xb6a77f }, { x: 10, y: 23, w: 12, h: 3, color: 0x8a7959 },
    { x: 13, y: 26, w: 6, h: 2, color: outline }, { x: 10, y: 10, w: 3, h: 12, color: 0xeee0ba },
    { x: 15, y: 9, w: 2, h: 15, color: 0xd0bd91 }, { x: 20, y: 10, w: 2, h: 12, color: 0xdbcda5 },
    { x: 21, y: 5, w: 3, h: 3, color: 0xce453b }, { x: 24, y: 4, w: 2, h: 2, color: 0xffb84a },
  ],
  antlion_pit: [
    { x: 4, y: 10, w: 24, h: 3, color: 0x9d7950 }, { x: 7, y: 13, w: 18, h: 3, color: 0xb99764 },
    { x: 10, y: 16, w: 12, h: 3, color: 0xc9a975 }, { x: 13, y: 19, w: 6, h: 3, color: 0x806344 },
    { x: 16, y: 22, w: 3, h: 4, color: 0x46392d }, { x: 11, y: 17, w: 3, h: 3, color: outline },
    { x: 18, y: 17, w: 3, h: 3, color: outline }, { x: 12, y: 18, w: 2, h: 2, color: 0xd9c38b },
    { x: 18, y: 18, w: 2, h: 2, color: 0xd9c38b }, { x: 5, y: 8, w: 22, h: 2, color: 0x6f5539 },
    { x: 8, y: 25, w: 18, h: 2, color: 0x6e5439 },
  ],
  insecticide: [
    { x: 10, y: 13, w: 12, h: 16, color: outline }, { x: 12, y: 15, w: 8, h: 12, color: 0xd2c98e },
    { x: 12, y: 11, w: 8, h: 3, color: 0x8b9b50 }, { x: 15, y: 8, w: 4, h: 3, color: 0x6b7940 },
    { x: 18, y: 7, w: 9, h: 2, color: outline }, { x: 23, y: 9, w: 5, h: 2, color: 0x879a54 },
    { x: 23, y: 11, w: 4, h: 3, color: 0x9bb867, alpha: 0.8 }, { x: 25, y: 14, w: 4, h: 3, color: 0xb1c97a, alpha: 0.7 },
    { x: 8, y: 18, w: 4, h: 4, color: 0x758542 }, { x: 13, y: 19, w: 6, h: 3, color: 0xeee0a1 },
    { x: 14, y: 24, w: 4, h: 2, color: 0x849643 },
  ],
  flamethrower: [
    { x: 13, y: 27, w: 7, h: 2, color: outline }, { x: 10, y: 23, w: 13, h: 4, color: 0xb83229 },
    { x: 8, y: 18, w: 17, h: 6, color: 0xe4512e }, { x: 10, y: 12, w: 13, h: 7, color: 0xf18832 },
    { x: 13, y: 7, w: 9, h: 7, color: 0xffb848 }, { x: 16, y: 4, w: 5, h: 6, color: 0xffd966 },
    { x: 14, y: 15, w: 6, h: 10, color: 0xffe98a }, { x: 12, y: 22, w: 9, h: 3, color: 0xffcf51 },
    { x: 7, y: 21, w: 3, h: 3, color: 0xbd3829 }, { x: 22, y: 16, w: 3, h: 5, color: 0xc83c2a },
  ],
  wings: [
    { x: 14, y: 13, w: 4, h: 11, color: outline }, { x: 9, y: 8, w: 5, h: 3, color: 0x6daecc, alpha: 0.75 },
    { x: 5, y: 10, w: 5, h: 7, color: 0x7dc4df, alpha: 0.65 }, { x: 7, y: 17, w: 6, h: 7, color: 0x4b94bd, alpha: 0.65 },
    { x: 11, y: 11, w: 4, h: 4, color: 0x9bd8e8, alpha: 0.8 }, { x: 18, y: 8, w: 5, h: 3, color: 0x6daecc, alpha: 0.75 },
    { x: 22, y: 10, w: 5, h: 7, color: 0x7dc4df, alpha: 0.65 }, { x: 19, y: 17, w: 6, h: 7, color: 0x4b94bd, alpha: 0.65 },
    { x: 17, y: 11, w: 4, h: 4, color: 0x9bd8e8, alpha: 0.8 }, { x: 8, y: 11, w: 1, h: 9, color: 0xc1f0f3, alpha: 0.8 },
    { x: 10, y: 14, w: 4, h: 1, color: 0xc1f0f3 }, { x: 22, y: 11, w: 1, h: 9, color: 0xc1f0f3, alpha: 0.8 },
    { x: 18, y: 14, w: 4, h: 1, color: 0xc1f0f3 }, { x: 15, y: 24, w: 2, h: 4, color: 0x7c6038 },
  ],
  silk_line: [
    { x: 5, y: 24, w: 5, h: 4, color: outline }, { x: 6, y: 25, w: 3, h: 2, color: 0x8a603f },
    { x: 9, y: 22, w: 3, h: 2, color: 0xe7d2a0 }, { x: 12, y: 19, w: 3, h: 2, color: 0xe7d2a0 },
    { x: 15, y: 16, w: 3, h: 2, color: 0xe7d2a0 }, { x: 18, y: 13, w: 3, h: 2, color: 0xe7d2a0 },
    { x: 21, y: 10, w: 3, h: 2, color: 0xe7d2a0 }, { x: 24, y: 7, w: 4, h: 4, color: outline },
    { x: 25, y: 8, w: 2, h: 2, color: 0xa2c985 }, { x: 8, y: 27, w: 5, h: 2, color: 0xb27b4c },
  ],
};

const heldWeapons: Record<HeldWeaponId, Pixel[]> = {
  bazooka: [
    { x: 5, y: 4, w: 24, h: 2, color: outline }, { x: 3, y: 6, w: 27, h: 5, color: 0x895a34 },
    { x: 5, y: 7, w: 21, h: 2, color: 0xd4a66a }, { x: 26, y: 5, w: 5, h: 7, color: outline },
    { x: 28, y: 6, w: 2, h: 5, color: 0x372b2a }, { x: 9, y: 11, w: 4, h: 3, color: outline },
    { x: 10, y: 12, w: 2, h: 3, color: 0x6a4328 }, { x: 15, y: 11, w: 3, h: 2, color: outline },
    { x: 16, y: 12, w: 1, h: 2, color: 0xb27b4c }, { x: 1, y: 5, w: 3, h: 6, color: outline },
    { x: 2, y: 6, w: 1, h: 4, color: 0xb47c49 }, { x: 6, y: 3, w: 5, h: 1, color: 0xf0cd91 },
  ],
  gall_grenade: [
    { x: 3, y: 8, w: 4, h: 5, color: outline }, { x: 4, y: 9, w: 3, h: 3, color: 0xb27b4c },
    { x: 6, y: 7, w: 19, h: 2, color: outline }, { x: 7, y: 8, w: 17, h: 1, color: 0xd1a95e },
    { x: 20, y: 3, w: 3, h: 5, color: outline }, { x: 21, y: 4, w: 2, h: 3, color: 0xd1a95e },
    { x: 22, y: 2, w: 4, h: 3, color: outline }, { x: 23, y: 3, w: 2, h: 2, color: 0xe87a35 },
    { x: 25, y: 1, w: 3, h: 3, color: outline }, { x: 26, y: 2, w: 2, h: 1, color: 0xffd45e },
    { x: 16, y: 8, w: 3, h: 4, color: 0x344c25 }, { x: 12, y: 10, w: 5, h: 3, color: outline },
    { x: 13, y: 11, w: 3, h: 2, color: 0x5c8435 }, { x: 18, y: 11, w: 5, h: 3, color: outline },
    { x: 19, y: 12, w: 3, h: 2, color: 0x80a83d }, { x: 8, y: 11, w: 2, h: 3, color: 0x6a4328 },
  ],
  egg_sac: [
    { x: 3, y: 9, w: 4, h: 5, color: outline }, { x: 4, y: 10, w: 3, h: 3, color: 0xb27b4c },
    { x: 7, y: 7, w: 17, h: 2, color: outline }, { x: 8, y: 8, w: 15, h: 1, color: 0xbab79e },
    { x: 11, y: 3, w: 7, h: 5, color: outline }, { x: 12, y: 4, w: 5, h: 3, color: 0xe8e5cb },
    { x: 17, y: 5, w: 8, h: 5, color: outline }, { x: 18, y: 6, w: 6, h: 3, color: 0xf4efd7 },
    { x: 23, y: 8, w: 7, h: 6, color: outline }, { x: 24, y: 9, w: 5, h: 4, color: 0xd8d6bf },
    { x: 12, y: 10, w: 8, h: 5, color: outline }, { x: 13, y: 11, w: 6, h: 3, color: 0xe1ddc2 },
    { x: 20, y: 10, w: 5, h: 4, color: 0x8d917e }, { x: 19, y: 6, w: 3, h: 2, color: 0xffffff },
  ],
  formic_spit: [
    { x: 3, y: 7, w: 5, h: 6, color: outline }, { x: 4, y: 8, w: 4, h: 4, color: 0x5b7d36 },
    { x: 7, y: 6, w: 11, h: 2, color: outline }, { x: 8, y: 7, w: 9, h: 1, color: 0x80ae35 },
    { x: 9, y: 8, w: 11, h: 5, color: outline }, { x: 10, y: 9, w: 9, h: 3, color: 0xd0df4b },
    { x: 12, y: 9, w: 4, h: 1, color: 0xe4ee67 }, { x: 18, y: 6, w: 7, h: 3, color: outline },
    { x: 19, y: 7, w: 5, h: 1, color: 0xa9d044 }, { x: 19, y: 9, w: 8, h: 4, color: outline },
    { x: 20, y: 10, w: 6, h: 2, color: 0xc3d84a }, { x: 27, y: 9, w: 4, h: 4, color: outline },
    { x: 28, y: 10, w: 2, h: 2, color: 0xeff273 }, { x: 10, y: 13, w: 7, h: 2, color: 0x5c842d },
  ],
  blast_cocoon: [
    { x: 3, y: 8, w: 5, h: 6, color: outline }, { x: 4, y: 9, w: 4, h: 4, color: 0xb27b4c },
    { x: 7, y: 7, w: 6, h: 3, color: outline }, { x: 8, y: 8, w: 4, h: 1, color: 0xd0bd91 },
    { x: 11, y: 4, w: 13, h: 8, color: outline }, { x: 13, y: 3, w: 9, h: 10, color: 0xb6a77f },
    { x: 15, y: 2, w: 5, h: 12, color: 0xd8c9a0 }, { x: 17, y: 4, w: 2, h: 8, color: 0xeee0ba },
    { x: 22, y: 5, w: 7, h: 6, color: outline }, { x: 23, y: 6, w: 5, h: 4, color: 0xce453b },
    { x: 27, y: 4, w: 4, h: 4, color: outline }, { x: 28, y: 5, w: 2, h: 2, color: 0xffb84a },
    { x: 11, y: 12, w: 12, h: 2, color: 0x8a7959 },
  ],
  insecticide: [
    { x: 5, y: 8, w: 6, h: 6, color: outline }, { x: 6, y: 9, w: 4, h: 4, color: 0xb27b4c },
    { x: 10, y: 7, w: 3, h: 4, color: outline }, { x: 11, y: 8, w: 2, h: 3, color: 0x758542 },
    { x: 12, y: 5, w: 12, h: 10, color: outline }, { x: 13, y: 6, w: 10, h: 8, color: 0xd2c98e },
    { x: 14, y: 7, w: 7, h: 2, color: 0xeee0a1 }, { x: 14, y: 10, w: 7, h: 2, color: 0x9bb867 },
    { x: 16, y: 3, w: 5, h: 3, color: outline }, { x: 17, y: 4, w: 3, h: 2, color: 0x6b7940 },
    { x: 19, y: 2, w: 9, h: 2, color: outline }, { x: 24, y: 4, w: 7, h: 2, color: outline },
    { x: 25, y: 5, w: 5, h: 1, color: 0x879a54 }, { x: 28, y: 6, w: 3, h: 3, color: 0xb1c97a },
    { x: 30, y: 5, w: 2, h: 2, color: 0xeff273 },
  ],
  flamethrower: [
    { x: 3, y: 8, w: 5, h: 6, color: outline }, { x: 4, y: 9, w: 4, h: 4, color: 0xb27b4c },
    { x: 7, y: 7, w: 19, h: 7, color: outline }, { x: 8, y: 8, w: 16, h: 5, color: 0xe4512e },
    { x: 9, y: 8, w: 10, h: 2, color: 0xf18832 }, { x: 13, y: 14, w: 5, h: 2, color: outline },
    { x: 14, y: 15, w: 3, h: 1, color: 0xb83229 }, { x: 25, y: 6, w: 5, h: 9, color: outline },
    { x: 26, y: 7, w: 3, h: 7, color: 0xb83229 }, { x: 28, y: 8, w: 3, h: 5, color: outline },
    { x: 29, y: 9, w: 2, h: 3, color: 0xffb848 }, { x: 30, y: 10, w: 2, h: 1, color: 0xffe98a },
    { x: 11, y: 6, w: 8, h: 1, color: 0xffcf51 },
  ],
};

export function createWeaponIconTextures(scene: Phaser.Scene, supplied: ReadonlyMap<WeaponIconId, HTMLImageElement>): void {
  for (const id of weaponIconIds) {
    const key = `wicon-${id}`;
    if (scene.textures.exists(key)) continue;
    const image = supplied.get(id);
    if (image) {
      try {
        const texture = scene.textures.addImage(key, image);
        if (texture) {
          texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
          continue;
        }
      } catch {
        // A malformed optional image falls back to the built-in pixel icon.
      }
    }
    const graphics = scene.add.graphics();
    for (const pixel of icons[id]) {
      graphics.fillStyle(pixel.color, pixel.alpha ?? 1);
      graphics.fillRect(pixel.x, pixel.y, pixel.w ?? 1, pixel.h ?? 1);
    }
    graphics.generateTexture(key, 32, 32);
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    graphics.destroy();
  }
}

export function createHeldWeaponTextures(scene: Phaser.Scene, supplied: ReadonlyMap<HeldWeaponId, HTMLImageElement>): void {
  for (const id of heldWeaponIds) {
    const key = `wheld-${id}`;
    if (scene.textures.exists(key)) continue;
    const image = supplied.get(id);
    if (image) {
      try {
        const texture = scene.textures.addImage(key, image);
        if (texture) {
          texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
          continue;
        }
      } catch {
        // A malformed optional image falls back to the built-in pixel art.
      }
    }
    const graphics = scene.add.graphics();
    for (const pixel of heldWeapons[id]) {
      graphics.fillStyle(pixel.color, pixel.alpha ?? 1);
      graphics.fillRect(pixel.x, pixel.y, pixel.w ?? 1, pixel.h ?? 1);
    }
    graphics.generateTexture(key, 32, 16);
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    graphics.destroy();
  }
  if (!scene.textures.exists('wheld-charge')) {
    const graphics = scene.add.graphics();
    for (let x = 0; x < 24; x++) {
      const progress = x / 23;
      const green = Math.round(165 + 79 * progress);
      const blue = Math.round(61 + 25 * progress);
      const color = (0xff << 16) | (green << 8) | blue;
      graphics.fillStyle(color).fillRect(x, 0, 1, 2);
    }
    graphics.generateTexture('wheld-charge', 24, 2);
    scene.textures.get('wheld-charge').setFilter(Phaser.Textures.FilterMode.NEAREST);
    graphics.destroy();
  }
  if (!scene.textures.exists('wheld-muzzle')) {
    const graphics = scene.add.graphics().fillStyle(0xffffff).fillRect(0, 0, 3, 3);
    graphics.generateTexture('wheld-muzzle', 3, 3);
    scene.textures.get('wheld-muzzle').setFilter(Phaser.Textures.FilterMode.NEAREST);
    graphics.destroy();
  }
  if (!scene.textures.exists('wheld-charge-dot')) {
    const graphics = scene.add.graphics();
    graphics.fillStyle(outline).fillRect(0, 0, 3, 3);
    graphics.fillStyle(0xffcf6b).fillRect(1, 1, 1, 1);
    graphics.generateTexture('wheld-charge-dot', 3, 3);
    scene.textures.get('wheld-charge-dot').setFilter(Phaser.Textures.FilterMode.NEAREST);
    graphics.destroy();
  }
}