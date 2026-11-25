import type Phaser from 'phaser';

export const artFiles = {
  'logo-killsect': ['logo-killsect-crop.png', 'logo-killsect-crop.webp', 'logo-killsect.png'],
  'bg-title': ['bg-title.webp', 'bg-title.png'],
  'bg-pebble': ['bg-pebble.webp', 'bg-pebble.png'],
  'bg-moss-moon': ['bg-moss-moon.webp', 'bg-moss-moon.png'],
  'bg-dust-giant': ['bg-dust-giant.webp', 'bg-dust-giant.png'],
  'bg-frost-rock': ['bg-frost-rock.webp', 'bg-frost-rock.png'],
  'bg-victory': ['bg-victory.webp', 'bg-victory.png'],
  'portrait-beetle': ['portrait-beetle.webp', 'portrait-beetle.png'],
  'portrait-ant': ['portrait-ant.webp', 'portrait-ant.png'],
  'portrait-ladybug': ['portrait-ladybug.webp', 'portrait-ladybug.png'],
  'portrait-mantis': ['portrait-mantis.webp', 'portrait-mantis.png'],
  'portrait-bee': ['portrait-bee.webp', 'portrait-bee.png'],
  'portrait-wasp': ['portrait-wasp.webp', 'portrait-wasp.png'],
  'portrait-butterfly': ['portrait-butterfly.webp', 'portrait-butterfly.png'],
  'portrait-moth': ['portrait-moth.webp', 'portrait-moth.png'],
  'portrait-cockroach': ['portrait-cockroach.webp', 'portrait-cockroach.png'],
  'portrait-grasshopper': ['portrait-grasshopper.webp', 'portrait-grasshopper.png'],
  'portrait-cricket': ['portrait-cricket.webp', 'portrait-cricket.png'],
  'portrait-dragonfly': ['portrait-dragonfly.webp', 'portrait-dragonfly.png'],
  'portrait-fly': ['portrait-fly.webp', 'portrait-fly.png'],
  'portrait-mosquito': ['portrait-mosquito.webp', 'portrait-mosquito.png'],
  'portrait-earwig': ['portrait-earwig.webp', 'portrait-earwig.png'],
} as const;

export type ArtKey = keyof typeof artFiles;

export function hasArt(scene: Phaser.Scene, key: ArtKey): boolean {
  return scene.textures.exists(key);
}

export function artKey(scene: Phaser.Scene, key: ArtKey): ArtKey | null {
  return hasArt(scene, key) ? key : null;
}

function loadImage(path: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    let settled = false;
    const finish = (result: HTMLImageElement | null): void => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      image.onload = null;
      image.onerror = null;
      resolve(result);
    };
    const timeout = window.setTimeout(() => finish(null), 8000);
    image.onload = () => finish(image.naturalWidth > 0 ? image : null);
    image.onerror = () => finish(null);
    image.src = path;
  });
}

export function artFileCount(): number {
  return Object.keys(artFiles).length;
}

export async function preloadArt(scene: Phaser.Scene, onFileComplete: () => void = () => undefined): Promise<void> {
  await Promise.all(Object.entries(artFiles).map(async ([key, files]) => {
    try {
      for (const file of files) {
        const image = await loadImage(`/assets/art/${file}`);
        if (!image) continue;
        try {
          scene.textures.addImage(key, image);
          return;
        } catch {
          // Keep trying candidates if the browser supplied an unusable image.
        }
      }
    } finally {
      onFileComplete();
    }
  }));
}