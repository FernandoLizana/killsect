import Phaser from 'phaser';
import { applyFpsLimit, effectiveQuality, state } from '../config/matchConfig';
import { artFileCount, preloadArt } from '../assets/art';
import { prepareGangAssets, queueGangAssets } from '../assets/gangSprites';
import { bazooka } from '../weapons/bazooka';
import { gall, eggSac, skip, spit, kick, cocoon, pit, insecticide, flamethrower, wings } from '../weapons/arsenal';
import { WeaponRegistry } from '../weapons/registry';
import { backdropAssets, prepareBackdropNormalMaps } from '../fx/Backdrop';
import { PostFx } from '../fx/PostFx';
import { biomes, biomeForLevel } from '../fx/biomes';
import { getLevelDef } from '../levels/registry';
import { t } from '../i18n';
import { createHeldWeaponTextures, createWeaponIconTextures, heldWeaponIds, weaponIconIds, type HeldWeaponId, type WeaponIconId } from '../ui/weaponIcons';
import { createSchemeIconTextures } from '../ui/schemeIcons';
import { textStyle } from '../ui/theme';
import { sfx } from '../audio/Sfx';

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

async function loadOptionalJson(path: string, onComplete: () => void): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(path, { signal: controller.signal });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    return data && typeof data === 'object' ? data as Record<string, unknown> : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
    onComplete();
  }
}

function hd2d2Files(): { files: [string, string][]; sheets: Map<string, { frameWidth: number; frameHeight: number; endFrame: number }> } {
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
  return { files, sheets };
}

function hd2d2FileCount(): number {
  return hd2d2Files().files.length + hd2d2Scenes.length;
}

async function preloadHd2d2(scene: Phaser.Scene, onFileComplete: () => void): Promise<void> {
  const { files, sheets } = hd2d2Files();
  await Promise.all(files.map(async ([key, path]) => {
    const image = await loadOptionalImage(path).finally(onFileComplete);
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
      loadOptionalJson(`/assets/hd2d2/scenes/${id}/props.json`, onFileComplete),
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

async function preloadWeaponIcons(scene: Phaser.Scene, onFileComplete: () => void): Promise<void> {
  const supplied = new Map<WeaponIconId, HTMLImageElement>();
  await Promise.all(weaponIconIds.map(async (id) => {
    const image = await loadOptionalImage(`/assets/ui/weapons/${id}.png`).finally(onFileComplete);
    if (image) supplied.set(id, image);
  }));
  createWeaponIconTextures(scene, supplied);
}

async function preloadHeldWeapons(scene: Phaser.Scene, onFileComplete: () => void): Promise<void> {
  const supplied = new Map<HeldWeaponId, HTMLImageElement>();
  const manifest = await loadOptionalJson('/assets/ui/weapons/held/manifest.json', () => {});
  const files = Array.isArray(manifest?.files) ? manifest.files : [];
  await Promise.all(heldWeaponIds.map(async (id) => {
    const image = files.includes(`${id}.png`) ? await loadOptionalImage(`/assets/ui/weapons/held/${id}.png`).finally(onFileComplete) : (onFileComplete(), null);
    if (image) supplied.set(id, image);
  }));
  createHeldWeaponTextures(scene, supplied);
}

async function waitForFonts(): Promise<void> {
  if (!document.fonts) return;
  let timeout = 0;
  await Promise.race([
    Promise.all([
      document.fonts.load('700 64px "Silkscreen"'),
      document.fonts.load('400 32px "Pixelify Sans"'),
      document.fonts.load('700 32px "Pixelify Sans"'),
    ]).then(() => undefined).catch(() => undefined),
    new Promise<void>((resolve) => { timeout = window.setTimeout(resolve, 2500); }),
  ]).finally(() => window.clearTimeout(timeout));
}

async function prewarmHd2d2(scene: Phaser.Scene, loadingObjects: Phaser.GameObjects.GameObject[]): Promise<void> {
  if (scene.game.renderer.type !== Phaser.WEBGL || effectiveQuality(scene.game) !== 'high') return;
  const biome = biomeForLevel(getLevelDef(state.match.levelId));
  const sceneId = biome.base;
  const keys = Object.keys(scene.textures.list).filter((key) => key.startsWith('hd2d2-'));
  const warmLayer = scene.add.layer();
  scene.cameras.main.ignore(warmLayer);
  const images: Phaser.GameObjects.Image[] = [];
  let backgroundCamera: Phaser.Cameras.Scene2D.Camera | null = null;
  let mainCamera: Phaser.Cameras.Scene2D.Camera | null = null;
  let warmLight: Phaser.GameObjects.Light | null = null;
  const heatKey = 'hd2d2-common-heat-noise-scroll';
  const hadHeatTexture = scene.textures.exists(heatKey);
  try {
    for (const key of keys) {
      const image = scene.add.image(1, 1, key).setAlpha(0.01).setDisplaySize(1, 1);
      images.push(image);
      warmLayer.add(image);
    }
    backgroundCamera = scene.cameras.add(0, 0, 1920, 1080);
    mainCamera = scene.cameras.add(0, 0, 1920, 1080);
    backgroundCamera.ignore(loadingObjects);
    mainCamera.ignore(loadingObjects);
    const cameras = scene.cameras.cameras;
    for (const camera of [backgroundCamera, mainCamera]) {
      const index = cameras.indexOf(camera);
      if (index > 0) cameras.unshift(...cameras.splice(index, 1));
    }
    const art = biome.lighting;
    try {
      const lightManager = scene.lights.enable();
      lightManager.setAmbientColor(art.ambient);
      warmLight = lightManager.addLight(960, 540, 1800, art.sun.color, art.sun.intensity);
      const litKey = `hd2d2-${sceneId}-mid1`;
      if (scene.textures.exists(litKey)) {
        const litImage = scene.add.image(960, 540, litKey).setAlpha(0.01).setPipeline('Light2D');
        images.push(litImage);
        warmLayer.add(litImage);
      }
    } catch {
      // The texture and post-processing warm-up still helps if Light2D is unavailable.
    }
    new PostFx(scene, biome, mainCamera, backgroundCamera, true, state.settings.reducedMotion, state.settings.postProcessing, state.settings.heatEffects);
    await new Promise<void>((resolve) => {
      let rendered = 0;
      const finish = (): void => {
        scene.game.events.off(Phaser.Core.Events.POST_RENDER, onPostRender);
        window.clearTimeout(timeout);
        resolve();
      };
      const onPostRender = (): void => {
        rendered++;
        if (rendered === 1 && sceneId !== 'dust' && !state.settings.reducedMotion) {
          try {
            new PostFx(scene, biomes.desierto!, mainCamera!, backgroundCamera!, true, state.settings.reducedMotion, state.settings.postProcessing, state.settings.heatEffects);
          } catch {
            finish();
          }
          return;
        }
        if (rendered >= 2) finish();
      };
      const timeout = window.setTimeout(finish, 1400);
      scene.game.events.on(Phaser.Core.Events.POST_RENDER, onPostRender);
    });
  } catch {
    // Warm-up failures must never block the first scene.
  } finally {
    images.forEach((image) => image.destroy());
    warmLayer.destroy();
    if (warmLight) scene.lights.removeLight(warmLight);
    if (backgroundCamera) {
      backgroundCamera.resetPostPipeline();
      scene.cameras.remove(backgroundCamera);
    }
    if (mainCamera) {
      mainCamera.resetPostPipeline();
      scene.cameras.remove(mainCamera);
    }
    if (!hadHeatTexture && scene.textures.exists(heatKey)) scene.textures.remove(heatKey);
  }
}

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload(): void { queueGangAssets(this); }
  create(): void {
    prepareGangAssets(this);
    void sfx.loadWeaponSoundOverrides();
    const weapons = new WeaponRegistry(); [bazooka, gall, eggSac, skip, spit, kick, cocoon, pit, insecticide, flamethrower, wings].forEach((weapon) => weapons.register(weapon));
    this.registry.set('weapons', weapons);
    createSchemeIconTextures(this);
    applyFpsLimit(this.game);
    const syncAudioVisibility = (): void => {
      const muted = state.settings.muteWhenHidden && document.hidden;
      this.sound.volume = muted ? 0 : state.settings.volume / 100;
      sfx.setPageMuted(muted);
    };
    syncAudioVisibility();
    document.addEventListener('visibilitychange', syncAudioVisibility);
    this.game.events.once(Phaser.Core.Events.DESTROY, () => document.removeEventListener('visibilitychange', syncAudioVisibility));
    const firstScene = new URLSearchParams(window.location.search).has('room') ? 'OnlineLobby' : 'Title';
    const background = this.add.rectangle(960, 540, 1920, 1080, 0x080b14);
    const title = this.add.text(960, 420, 'KILLSECT', { ...textStyle(64, { title: true, shadow: true }), letterSpacing: 8 }).setOrigin(0.5);
    const loading = this.add.text(960, 510, t('loading'), textStyle(30, { shadow: true })).setOrigin(0.5);
    const percentage = this.add.text(960, 610, '0%', textStyle(22)).setOrigin(0.5);
    const progressBar = this.add.graphics();
    const loadingObjects: Phaser.GameObjects.GameObject[] = [background, title, loading, percentage, progressBar];
    const total = artFileCount() + hd2d2FileCount() + weaponIconIds.length + heldWeaponIds.length;
    let completed = 0;
    const updateProgress = (): void => {
      completed++;
      const progress = Math.min(1, completed / total);
      percentage.setText(`${Math.round(progress * 100)}%`);
      progressBar.clear().fillStyle(0x263449).fillRoundedRect(760, 560, 400, 12, 6)
        .fillStyle(0x83d8c0).fillRoundedRect(760, 560, 400 * progress, 12, 6);
    };
    progressBar.fillStyle(0x263449).fillRoundedRect(760, 560, 400, 12, 6);
    const startFirstScene = async (): Promise<void> => {
      prepareBackdropNormalMaps(this);
      await waitForFonts();
      await prewarmHd2d2(this, loadingObjects);
      this.scene.start(firstScene);
    };
    void Promise.all([
      preloadArt(this, updateProgress),
      preloadHd2d2(this, updateProgress),
      preloadWeaponIcons(this, updateProgress),
      preloadHeldWeapons(this, updateProgress),
    ]).then(startFirstScene).catch(startFirstScene);
  }
}