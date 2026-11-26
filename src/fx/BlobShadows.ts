import Phaser from 'phaser';
import type { TerrainWorld } from '../terrain/TerrainWorld';
import { surfaceRadius } from '../planet';
import type { InsectActor } from '../game/Insect';

const TEXTURE_KEY = 'killsect-blob-shadow';

function prepareTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEXTURE_KEY)) return;
  const texture = scene.textures.createCanvas(TEXTURE_KEY, 32, 8);
  if (!texture) return;
  texture.context.save();
  texture.context.scale(1, 0.25);
  const gradient = texture.context.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  gradient.addColorStop(0.55, 'rgba(0, 0, 0, 0.3)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  texture.context.fillStyle = gradient;
  texture.context.fillRect(0, 0, 32, 32);
  texture.context.restore();
  texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  texture.refresh();
}

export class BlobShadows {
  private readonly images: Phaser.GameObjects.Image[] = [];
  private enabled = true;

  constructor(scene: Phaser.Scene, worldLayer: Phaser.GameObjects.Layer, count: number, enabled = true) {
    this.enabled = enabled;
    prepareTexture(scene);
    if (!scene.textures.exists(TEXTURE_KEY)) return;
    for (let index = 0; index < count; index++) {
      const image = scene.add.image(0, 0, TEXTURE_KEY).setVisible(false).setTint(0x15191d);
      worldLayer.add(image);
      this.images.push(image);
    }
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) this.images.forEach((image) => image.setVisible(false));
  }

  update(actors: readonly InsectActor[], terrain: TerrainWorld): void {
    if (!this.enabled) return;
    const visibleActors = actors.filter((actor) => actor.hp > 0 && actor.deadAt === null && actor.insect.active);
    for (let index = 0; index < this.images.length; index++) {
      const shadow = this.images[index];
      const actor = visibleActors[index];
      if (!shadow || !actor) { shadow?.setVisible(false); continue; }
      const planet = terrain.planets[actor.planetIndex];
      if (!planet) { shadow.setVisible(false); continue; }
      let x: number;
      let y: number;
      let height: number;
      if (planet.isFlat && planet.flatBounds) {
        const bounds = planet.flatBounds;
        let surfaceY = actor.position.y;
        for (let scanY = actor.position.y; scanY <= bounds.top + bounds.height; scanY += 2) {
          if (planet.isSolidAt(actor.position.x, scanY)) { surfaceY = scanY; break; }
        }
        height = actor.grounded ? 0 : Math.max(0, surfaceY - actor.position.y);
        x = actor.position.x;
        y = surfaceY;
      } else if (planet.shape.kind === 'round') {
        const dx = actor.position.x - planet.center.x;
        const dy = actor.position.y - planet.center.y;
        const angle = Math.atan2(dy, dx);
        const surface = surfaceRadius(angle, planet.seed, planet.preset, planet.radiusScale);
        height = actor.grounded ? 0 : Math.max(0, Math.hypot(dx, dy) - surface);
        x = planet.center.x + Math.cos(angle) * surface;
        y = planet.center.y + Math.sin(angle) * surface;
      } else {
        const corePoint = planet.closestCorePoint(actor.position);
        const outward = planet.outwardAt(actor.position);
        const surface = planet.expectedSurfaceDistance(actor.position);
        const radialDistance = Math.hypot(actor.position.x - corePoint.x, actor.position.y - corePoint.y);
        height = actor.grounded ? 0 : Math.max(0, radialDistance - surface);
        x = corePoint.x + outward.x * surface;
        y = corePoint.y + outward.y * surface;
      }
      const scale = 1 / (1 + height / 110);
      const alpha = 0.35 * Phaser.Math.Clamp(1 - height / 220, 0, 1);
      const width = (actor.gangSprite?.displayWidth ?? 40) * 0.7 * scale;
      shadow.setPosition(x, y).setRotation(Math.atan2(actor.localUp.y, actor.localUp.x) + Math.PI / 2)
        .setDisplaySize(width, Math.max(2, width * 0.25)).setAlpha(alpha).setVisible(alpha > 0);
    }
  }

  destroy(): void {
    for (const image of this.images) image.destroy();
    this.images.length = 0;
  }
}