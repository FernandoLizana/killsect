import Phaser from 'phaser';
import { state } from '../config/matchConfig';
import { preloadArt } from '../assets/art';
import { prepareGangAssets, queueGangAssets } from '../assets/gangSprites';
import { bazooka } from '../weapons/bazooka';
import { gall, eggSac, skip, spit, kick, cocoon, pit, insecticide, flamethrower, wings } from '../weapons/arsenal';
import { WeaponRegistry } from '../weapons/registry';

const hd2d2Scenes = ['moss', 'creek', 'dust', 'frost'] as const;

function loadOptionalImage(path: string): Promise<HTMLImageElement | null> {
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

async function preloadHd2d2(scene: Phaser.Scene): Promise<void> {
  const files: [string, string][] = hd2d2Scenes.flatMap((id): [string, string][] => [
    [`hd2d2-terrain-${id}-inner`, `/assets/hd2d2/scenes/${id}/terrain_inner.png`],
    [`hd2d2-terrain-${id}-inner-n`, `/assets/hd2d2/scenes/${id}/terrain_inner_n.png`],
    [`hd2d2-terrain-${id}-crust`, `/assets/hd2d2/scenes/${id}/terrain_crust.png`],
    [`hd2d2-terrain-${id}-crust-n`, `/assets/hd2d2/scenes/${id}/terrain_crust_n.png`],
  ] as const);
  files.push(['hd2d2-common-glow', '/assets/hd2d2/scenes/common/glow.png']);
  await Promise.all(files.map(async ([key, path]) => {
    const image = await loadOptionalImage(path);
    if (!image || scene.textures.exists(key)) return;
    try {
      scene.textures.addImage(key, image);
      if (key !== 'hd2d2-common-glow') scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    } catch {
      // Missing optional artwork keeps the classic renderer available.
    }
  }));
}

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload(): void { queueGangAssets(this); }
  create(): void {
    prepareGangAssets(this);
    const weapons = new WeaponRegistry(); [bazooka, gall, eggSac, skip, spit, kick, cocoon, pit, insecticide, flamethrower, wings].forEach((weapon) => weapons.register(weapon));
    this.registry.set('weapons', weapons);
    this.sound.volume = state.settings.volume / 100;
    const firstScene = new URLSearchParams(window.location.search).has('room') ? 'OnlineLobby' : 'Title';
    void Promise.all([preloadArt(this), preloadHd2d2(this)]).then(() => this.scene.start(firstScene)).catch(() => this.scene.start(firstScene));
  }
}