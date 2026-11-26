import Phaser from 'phaser';
import { artKey } from '../assets/art';
import { state } from '../config/matchConfig';
import { Backdrop } from '../fx/Backdrop';
import { biomes } from '../fx/biomes';

export interface MenuBackdrop {
  detailLayer: Phaser.GameObjects.Layer;
  applySettings(): void;
  update(time: number, delta: number): void;
}

export function createMenuBackdrop(scene: Phaser.Scene): MenuBackdrop {
  const backgroundLayer = scene.add.layer().setDepth(-10);
  const foregroundLayer = scene.add.layer().setDepth(-9).setVisible(false);
  const detailLayer = scene.add.layer().setDepth(-1);
  const backdrop = new Backdrop(scene, biomes.musgo!, backgroundLayer, foregroundLayer, false);
  const applySettings = (): void => {
    backdrop.setParallaxEnabled(state.settings.backgroundParallax);
    backdrop.setParticleDensity(state.settings.particleDensity);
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

  return {
    detailLayer,
    applySettings,
    update(time, delta): void {
      if (state.settings.reducedMotion) return;
      const seconds = time / 1000;
      backdrop.update({ scrollX: seconds * 18, scrollY: 0, zoom: 1 } as Phaser.Cameras.Scene2D.Camera,
        [], delta, time, { x: 8, y: 0 });
    },
  };
}