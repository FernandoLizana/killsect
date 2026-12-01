import Phaser from 'phaser';
import { artKey } from '../assets/art';
import { effectiveQuality, state } from '../config/matchConfig';
import { Backdrop } from '../fx/Backdrop';
import { biomes } from '../fx/biomes';
import { prepareBiomeAssets } from '../fx/biomeDerive';
import { viewRandom } from '../fx/viewRandom';

const menuBiomeIds = ['musgo', 'estanque-hundido', 'huerto-frutal', 'prado-nocturno', 'hojarasca-otonal', 'geoda-cristal', 'islas-tormenta'] as const;
let previousMenuBiome: typeof menuBiomeIds[number] | null = null;

async function loadMenuLayers(scene: Phaser.Scene, base: string): Promise<void> {
  await Promise.all(['sky', 'far', 'mid1', 'mid2', 'near', 'front'].map((layer) => new Promise<void>((resolve) => {
    const key = `hd2d2-${base}-${layer}`;
    if (scene.textures.exists(key)) { resolve(); return; }
    const image = new Image();
    const timeout = window.setTimeout(finish, 8000);
    function finish(): void {
      window.clearTimeout(timeout);
      image.onload = null; image.onerror = null;
      if (image.naturalWidth && !scene.textures.exists(key)) scene.textures.addImage(key, image)?.setFilter(Phaser.Textures.FilterMode.NEAREST);
      resolve();
    }
    image.onload = finish; image.onerror = finish;
    image.src = `/assets/hd2d2/scenes/${base}/${layer}.png`;
  })));
}

function nextMenuBiome(): typeof menuBiomeIds[number] {
  const choices = menuBiomeIds.filter((id) => id !== previousMenuBiome);
  const selected = choices[Math.min(choices.length - 1, Math.floor(viewRandom() * choices.length))] ?? menuBiomeIds[0];
  previousMenuBiome = selected;
  return selected;
}

export interface MenuBackdrop {
  detailLayer: Phaser.GameObjects.Layer;
  applySettings(): void;
  update(time: number, delta: number): void;
}

export function createMenuBackdrop(scene: Phaser.Scene): MenuBackdrop {
  const backgroundLayer = scene.add.layer().setDepth(-10);
  const foregroundLayer = scene.add.layer().setDepth(-9).setVisible(false);
  const detailLayer = scene.add.layer().setDepth(-1);
  const biome = biomes[nextMenuBiome()];
  let backdrop = new Backdrop(scene, biome, backgroundLayer, foregroundLayer, false);
  let alive = true;
  scene.events.once('shutdown', () => { alive = false; });
  const applySettings = (): void => {
    if (!alive || !backgroundLayer.active || !foregroundLayer.active) return;
    backdrop.setParallaxEnabled(state.settings.backgroundParallax);
    backdrop.setParticleDensity(state.settings.particleDensity);
    backdrop.setReducedMotion(state.settings.reducedMotion);
  };
  applySettings();

  if (!backdrop.available) {
    const key = artKey(scene, 'bg-title');
    if (key) {
      backgroundLayer.add(scene.add.image(960, 540, key).setDisplaySize(1920, 1080));
    }
  }

  const shade = scene.add.graphics();
  shade.fillGradientStyle(0x0b1220, 0x0b1220, 0x0b1220, 0x0b1220, 0.8, 0.8, 0, 0).fillRect(0, 0, 1920, 360);
  shade.fillGradientStyle(0x0b1220, 0x0b1220, 0x0b1220, 0x0b1220, 0, 0, 0.82, 0.82).fillRect(0, 720, 1920, 360);
  backgroundLayer.add(shade);
  void loadMenuLayers(scene, biome.base).then(() => alive ? prepareBiomeAssets(scene, biome, effectiveQuality(scene.game) === 'high') : undefined).then(() => {
    if (!alive || !scene.sys.isActive() || !backgroundLayer.active || !foregroundLayer.active || !shade.active) return;
    for (const layer of [backgroundLayer, foregroundLayer]) {
      for (const child of layer.list.slice()) if (child !== shade) child.destroy();
    }
    backdrop = new Backdrop(scene, biome, backgroundLayer, foregroundLayer, false);
    if (!backdrop.available) {
      const key = artKey(scene, 'bg-title');
      if (key) backgroundLayer.add(scene.add.image(960, 540, key).setDisplaySize(1920, 1080));
    }
    backgroundLayer.bringToTop(shade);
    applySettings();
  });

  return {
    detailLayer,
    applySettings,
    update(time, delta): void {
      if (!alive || !backgroundLayer.active || !foregroundLayer.active || state.settings.reducedMotion) return;
      const seconds = time / 1000;
      backdrop.update({ scrollX: seconds * 18, scrollY: 0, zoom: 1 } as Phaser.Cameras.Scene2D.Camera,
        [], delta, time, { x: 8, y: 0 });
    },
  };
}