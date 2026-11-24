import Phaser from 'phaser';
import { state } from '../config/matchConfig';
import { preloadArt } from '../assets/art';
import { prepareGangAssets, queueGangAssets } from '../assets/gangSprites';
import { bazooka } from '../weapons/bazooka';
import { gall, eggSac, skip, spit, kick, cocoon, pit, insecticide, flamethrower, wings } from '../weapons/arsenal';
import { WeaponRegistry } from '../weapons/registry';
import { backdropAssets } from '../fx/Backdrop';

const hd2d2Scenes = ['moss', 'creek', 'dust', 'frost'] as const;
const backdropLayers = ['sky', 'far', 'mid1', 'mid2', 'near', 'front'] as const;
const emissivePropScenes: readonly string[] = ['moss', 'creek', 'frost'];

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

async function loadOptionalJson(path: string): Promise<Record<string, unknown> | null> {
  try {
    const response = await fetch(path);
    if (!response.ok) return null;
    const data: unknown = await response.json();
    return data && typeof data === 'object' ? data as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

async function preloadHd2d2(scene: Phaser.Scene): Promise<void> {
  const files: [string, string][] = hd2d2Scenes.flatMap((id): [string, string][] => [
    [`hd2d2-terrain-${id}-inner`, `/assets/hd2d2/scenes/${id}/terrain_inner.png`],
    [`hd2d2-terrain-${id}-inner-n`, `/assets/hd2d2/scenes/${id}/terrain_inner_n.png`],
    [`hd2d2-terrain-${id}-crust`, `/assets/hd2d2/scenes/${id}/terrain_crust.png`],
    [`hd2d2-terrain-${id}-crust-n`, `/assets/hd2d2/scenes/${id}/terrain_crust_n.png`],
  ] as const);
  for (const id of hd2d2Scenes) {
    for (const layer of backdropLayers) {
      files.push([`hd2d2-${id}-${layer}`, `/assets/hd2d2/scenes/${id}/${layer}.png`]);
      if (['mid1', 'mid2', 'near', 'front'].includes(layer)) {
        files.push([`hd2d2-${id}-${layer}-normal`, `/assets/hd2d2/scenes/${id}/${layer}_n.png`]);
      }
    }
    for (const sheet of backdropAssets[id].sheets) {
      files.push([`hd2d2-${id}-fx-${sheet.name}`, `/assets/hd2d2/scenes/${id}/fx/${sheet.name}.png`]);
    }
    for (const cloud of backdropAssets[id].clouds) {
      files.push([`hd2d2-${id}-fx-${cloud.name}`, `/assets/hd2d2/scenes/${id}/fx/${cloud.name}.png`]);
    }
    files.push([`hd2d2-${id}-props-image`, `/assets/hd2d2/scenes/${id}/props.png`]);
    files.push([`hd2d2-${id}-props-normal`, `/assets/hd2d2/scenes/${id}/props_n.png`]);
    if (emissivePropScenes.includes(id)) files.push([`hd2d2-${id}-props-emissive-image`, `/assets/hd2d2/scenes/${id}/props_e.png`]);
  }
  for (const [id, layer] of [['moss', 'mid1'], ['frost', 'mid1'], ['frost', 'mid2']] as const) {
    files.push([`hd2d2-${id}-${layer}-emissive`, `/assets/hd2d2/scenes/${id}/${layer}_e.png`]);
  }
  files.push(['hd2d2-common-glow', '/assets/hd2d2/scenes/common/glow.png']);
  files.push(['hd2d2-common-fog', '/assets/hd2d2/scenes/common/fog.png']);
  files.push(['hd2d2-common-godray', '/assets/hd2d2/scenes/common/godray.png']);
  files.push(['hd2d2-common-heat-noise', '/assets/hd2d2/scenes/common/heat_noise.png']);
  const sheets = new Map<string, { frameWidth: number; frameHeight: number; endFrame: number }>();
  for (const id of hd2d2Scenes) {
    for (const sheet of backdropAssets[id].sheets) {
      sheets.set(`hd2d2-${id}-fx-${sheet.name}`, { frameWidth: sheet.width, frameHeight: sheet.height, endFrame: sheet.frames - 1 });
    }
  }
  await Promise.all(files.map(async ([key, path]) => {
    const image = await loadOptionalImage(path);
    if (!image || scene.textures.exists(key)) return;
    try {
      const config = sheets.get(key);
      if (config) scene.textures.addSpriteSheet(key, image, config);
      else scene.textures.addImage(key, image);
      if (!key.startsWith('hd2d2-common-')) scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    } catch {
      // Missing optional artwork keeps the classic renderer available.
    }
  }));
  await Promise.all(hd2d2Scenes.map(async (id) => {
    const [image, normal, data, emissive] = await Promise.all([
      Promise.resolve(scene.textures.exists(`hd2d2-${id}-props-image`) ? scene.textures.get(`hd2d2-${id}-props-image`).getSourceImage() as HTMLImageElement : null),
      Promise.resolve(scene.textures.exists(`hd2d2-${id}-props-normal`) ? scene.textures.get(`hd2d2-${id}-props-normal`).getSourceImage() as HTMLImageElement : null),
      loadOptionalJson(`/assets/hd2d2/scenes/${id}/props.json`),
      Promise.resolve(scene.textures.exists(`hd2d2-${id}-props-emissive-image`) ? scene.textures.get(`hd2d2-${id}-props-emissive-image`).getSourceImage() as HTMLImageElement : null),
    ]);
    if (!image || !data || !data.frames || scene.textures.exists(`hd2d2-${id}-props`)) return;
    try {
      const atlas = scene.textures.addAtlas(`hd2d2-${id}-props`, image, data, normal ?? undefined);
      atlas?.setFilter(Phaser.Textures.FilterMode.NEAREST);
      if (emissive) {
        const emissiveAtlas = scene.textures.addAtlas(`hd2d2-${id}-props-emissive`, emissive, data);
        emissiveAtlas?.setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
      scene.registry.set(`hd2d2-${id}-props-data`, data);
    } catch {
      // Optional prop atlases can be absent without affecting the classic match view.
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