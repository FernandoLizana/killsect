import Phaser from 'phaser';

export const weaponIconIds = [
  'bazooka', 'gall_grenade', 'egg_sac', 'skip', 'formic_spit', 'hopper_kick',
  'blast_cocoon', 'antlion_pit', 'insecticide', 'flamethrower', 'wings',
] as const;

export type WeaponIconId = typeof weaponIconIds[number];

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