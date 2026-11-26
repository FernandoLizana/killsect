import Phaser from 'phaser';

export const schemeIconIds = ['clock', 'heart', 'burst', 'wind', 'crate', 'target', 'swords', 'planet'] as const;
export type SchemeIconId = typeof schemeIconIds[number];

type Pixel = { x: number; y: number; w?: number; h?: number; color: number };

const glyphs: Record<SchemeIconId, Pixel[]> = {
  clock: [
    { x: 3, y: 1, w: 10, h: 2, color: 0x18251e }, { x: 1, y: 3, w: 2, h: 10, color: 0x18251e },
    { x: 13, y: 3, w: 2, h: 10, color: 0x18251e }, { x: 3, y: 13, w: 10, h: 2, color: 0x18251e },
    { x: 4, y: 3, w: 8, h: 9, color: 0xe7dcb6 }, { x: 7, y: 4, w: 2, h: 5, color: 0x52667c },
    { x: 8, y: 7, w: 4, h: 2, color: 0x52667c },
  ],
  heart: [
    { x: 2, y: 3, w: 4, h: 4, color: 0x18251e }, { x: 10, y: 3, w: 4, h: 4, color: 0x18251e },
    { x: 1, y: 5, w: 14, h: 5, color: 0x18251e }, { x: 3, y: 10, w: 10, h: 2, color: 0x18251e },
    { x: 5, y: 12, w: 6, h: 2, color: 0x18251e }, { x: 4, y: 4, w: 8, h: 6, color: 0xe4514b },
    { x: 6, y: 10, w: 4, h: 2, color: 0xe4514b }, { x: 4, y: 5, w: 2, h: 2, color: 0xffb7a8 },
  ],
  burst: [
    { x: 6, y: 1, w: 4, h: 4, color: 0x18251e }, { x: 1, y: 6, w: 4, h: 4, color: 0x18251e },
    { x: 11, y: 6, w: 4, h: 4, color: 0x18251e }, { x: 6, y: 11, w: 4, h: 4, color: 0x18251e },
    { x: 4, y: 4, w: 8, h: 8, color: 0xffcf6b }, { x: 6, y: 0, w: 4, h: 3, color: 0xffcf6b },
    { x: 0, y: 6, w: 3, h: 4, color: 0xffcf6b }, { x: 13, y: 6, w: 3, h: 4, color: 0xffcf6b },
    { x: 6, y: 13, w: 4, h: 3, color: 0xffcf6b }, { x: 7, y: 5, w: 2, h: 6, color: 0xf18832 },
    { x: 5, y: 7, w: 6, h: 2, color: 0xf18832 },
  ],
  wind: [
    { x: 1, y: 3, w: 10, h: 2, color: 0x18251e }, { x: 2, y: 6, w: 12, h: 2, color: 0x18251e },
    { x: 1, y: 9, w: 9, h: 2, color: 0x18251e }, { x: 9, y: 1, w: 5, h: 2, color: 0x18251e },
    { x: 11, y: 11, w: 4, h: 2, color: 0x18251e }, { x: 2, y: 4, w: 8, h: 1, color: 0x72e0cb },
    { x: 3, y: 7, w: 9, h: 1, color: 0x72e0cb }, { x: 2, y: 10, w: 6, h: 1, color: 0x72e0cb },
    { x: 10, y: 2, w: 3, h: 1, color: 0x72e0cb }, { x: 12, y: 12, w: 2, h: 1, color: 0x72e0cb },
  ],
  crate: [
    { x: 1, y: 2, w: 14, h: 12, color: 0x18251e }, { x: 3, y: 4, w: 10, h: 8, color: 0x9a6b3f },
    { x: 2, y: 3, w: 12, h: 2, color: 0xe7bf79 }, { x: 2, y: 11, w: 12, h: 2, color: 0xe7bf79 },
    { x: 7, y: 3, w: 2, h: 10, color: 0xe7bf79 }, { x: 4, y: 5, w: 2, h: 2, color: 0x5a3d2b },
    { x: 10, y: 9, w: 2, h: 2, color: 0x5a3d2b },
  ],
  target: [
    { x: 5, y: 1, w: 6, h: 2, color: 0x18251e }, { x: 2, y: 3, w: 2, h: 2, color: 0x18251e },
    { x: 12, y: 3, w: 2, h: 2, color: 0x18251e }, { x: 1, y: 5, w: 2, h: 6, color: 0x18251e },
    { x: 13, y: 5, w: 2, h: 6, color: 0x18251e }, { x: 2, y: 11, w: 2, h: 2, color: 0x18251e },
    { x: 12, y: 11, w: 2, h: 2, color: 0x18251e }, { x: 5, y: 13, w: 6, h: 2, color: 0x18251e },
    { x: 4, y: 3, w: 8, h: 2, color: 0xe4514b }, { x: 3, y: 5, w: 10, h: 6, color: 0xe4514b },
    { x: 4, y: 11, w: 8, h: 2, color: 0xe4514b }, { x: 6, y: 5, w: 4, h: 6, color: 0xe7dcb6 },
    { x: 5, y: 7, w: 6, h: 2, color: 0x18251e }, { x: 7, y: 5, w: 2, h: 6, color: 0x18251e },
  ],
  swords: [
    { x: 2, y: 1, w: 3, h: 3, color: 0x18251e }, { x: 11, y: 12, w: 3, h: 3, color: 0x18251e },
    { x: 3, y: 4, w: 2, h: 2, color: 0xe7dcb6 }, { x: 5, y: 6, w: 2, h: 2, color: 0xe7dcb6 },
    { x: 7, y: 8, w: 2, h: 2, color: 0xe7dcb6 }, { x: 9, y: 10, w: 2, h: 2, color: 0xe7dcb6 },
    { x: 11, y: 1, w: 3, h: 3, color: 0x18251e }, { x: 2, y: 12, w: 3, h: 3, color: 0x18251e },
    { x: 11, y: 4, w: 2, h: 2, color: 0xe7dcb6 }, { x: 9, y: 6, w: 2, h: 2, color: 0xe7dcb6 },
    { x: 7, y: 8, w: 2, h: 2, color: 0xe7dcb6 }, { x: 5, y: 10, w: 2, h: 2, color: 0xe7dcb6 },
    { x: 6, y: 6, w: 4, h: 4, color: 0x5a3d2b },
  ],
  planet: [
    { x: 5, y: 1, w: 6, h: 2, color: 0x18251e }, { x: 3, y: 3, w: 10, h: 2, color: 0x18251e },
    { x: 2, y: 5, w: 12, h: 6, color: 0x18251e }, { x: 3, y: 11, w: 10, h: 2, color: 0x18251e },
    { x: 5, y: 13, w: 6, h: 2, color: 0x18251e }, { x: 4, y: 4, w: 8, h: 8, color: 0x72e0cb },
    { x: 5, y: 6, w: 6, h: 2, color: 0x8fd16a }, { x: 4, y: 9, w: 5, h: 2, color: 0x8fd16a },
    { x: 1, y: 7, w: 14, h: 2, color: 0xffcf6b },
  ],
};

const dataUrls = new Map<string, string>();

export function createSchemeIconTextures(scene: Phaser.Scene): void {
  for (const id of schemeIconIds) {
    const key = `uicon-${id}`;
    if (scene.textures.exists(key)) continue;
    const graphics = scene.add.graphics();
    for (const pixel of glyphs[id]) graphics.fillStyle(pixel.color).fillRect(pixel.x, pixel.y, pixel.w ?? 1, pixel.h ?? 1);
    graphics.generateTexture(key, 16, 16);
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    graphics.destroy();
  }
}

export function textureDataUrl(scene: Phaser.Scene, key: string): string {
  if (!dataUrls.has(key) && scene.textures.exists(key)) dataUrls.set(key, scene.textures.getBase64(key));
  return dataUrls.get(key) ?? '';
}

export function schemeIconSources(scene: Phaser.Scene): Record<SchemeIconId, string> {
  return Object.fromEntries(schemeIconIds.map((id) => [id, textureDataUrl(scene, `uicon-${id}`)])) as Record<SchemeIconId, string>;
}