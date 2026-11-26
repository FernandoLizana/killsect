import Phaser from 'phaser';
import { state } from '../config/matchConfig';
import type { SpeciesId } from '../game/species';
import type { TerrainWorld } from '../terrain/TerrainWorld';
import type { Vec2 } from '../weapons/types';
import { viewRandom } from './viewRandom';

type Splat = { x: number; y: number; radius: number; color: number; life: number };
type Fragment = { x: number; y: number; vx: number; vy: number; angle: number; spin: number; life: number; color: number };
const colors = [0x8bcf51, 0xd7c84c, 0x55c4a4, 0xa2cb4d] as const;
const textureKey = 'killsect-goo-overlay';

export class InsectGoo {
  private readonly splats: Splat[] = [];
  private readonly decals: Splat[] = [];
  private nextDecal = 0;
  private readonly fragments: Fragment[] = [];
  private readonly screen: Phaser.GameObjects.Graphics;
  private canvas: Phaser.Textures.CanvasTexture | null = null;
  private overlay: Phaser.GameObjects.Image | null = null;
  private edgeLife = 0;
  private edgeColor = 0x8bcf51;

  constructor(private readonly scene: Phaser.Scene, private readonly world: Phaser.GameObjects.Layer,
    ui: Phaser.GameObjects.Layer, private readonly terrain: TerrainWorld, private readonly bounds: { left: number; top: number; size: number }) {
    this.screen = scene.add.graphics().setScrollFactor(0).setDepth(9000);
    ui.add(this.screen);
    scene.events.once('shutdown', () => {
      this.overlay?.destroy();
      if (this.canvas) scene.textures.remove(textureKey);
    });
  }

  hit(position: Vec2, up: Vec2, species: SpeciesId, death: boolean): void {
    const mode = state.settings.forcedGoo ?? state.settings.goo;
    if (mode === 'off') return;
    const color = colors[[...species].reduce((sum, char) => sum + char.charCodeAt(0), 0) % colors.length]!;
    const count = mode === 'intense' ? death ? 8 : 4 : death ? 4 : 2;
    for (let index = 0; index < count; index++) {
      const spread = mode === 'intense' ? 45 : 18;
      const x = position.x + (viewRandom() - 0.5) * spread;
      const y = position.y + (viewRandom() - 0.5) * spread;
      const radius = (mode === 'intense' ? 7 : 3) + viewRandom() * (mode === 'intense' ? 9 : 4);
      const splat = { x, y, radius, color, life: 2000 };
      if (mode === 'intense') {
        const surface = this.findSurface(splat, up);
        if (surface) this.addDecal({ ...splat, x: surface.x, y: surface.y });
        else this.splats.push(splat);
      } else this.splats.push(splat);
    }
    if (this.splats.length > 100) this.splats.splice(0, this.splats.length - 100);
    if (mode === 'intense' && death) {
      this.edgeLife = 1000; this.edgeColor = color;
      for (let index = 0; index < 6; index++) {
        const angle = viewRandom() * Math.PI * 2;
        this.fragments.push({ x: position.x, y: position.y, vx: Math.cos(angle) * 130 + up.x * 140, vy: Math.sin(angle) * 130 + up.y * 140,
          angle, spin: (viewRandom() - 0.5) * 12, life: 1800, color });
      }
      if (this.fragments.length > 36) this.fragments.splice(0, this.fragments.length - 36);
    }
  }

  private findSurface(pos: Vec2, up: Vec2): Vec2 | null {
    for (let offset = -20; offset <= 120; offset += 4) {
      const point = { x: pos.x - up.x * offset, y: pos.y - up.y * offset };
      if (this.terrain.isSolid(point)) return point;
    }
    return null;
  }

  private addDecal(splat: Splat): void {
    if (!this.canvas) {
      this.canvas = this.scene.textures.createCanvas(textureKey, 2048, 2048);
      if (!this.canvas) return;
      this.overlay = this.scene.add.image(this.bounds.left, this.bounds.top, textureKey).setOrigin(0).setDisplaySize(this.bounds.size, this.bounds.size);
      this.world.add(this.overlay);
    }
    if (this.decals.length < 60) this.decals.push(splat);
    else {
      Object.assign(this.decals[this.nextDecal]!, splat);
      this.nextDecal = (this.nextDecal + 1) % this.decals.length;
    }
    const context = this.canvas.context; const scale = 2048 / this.bounds.size;
    context.clearRect(0, 0, 2048, 2048);
    for (const decal of this.decals) {
      context.fillStyle = `#${decal.color.toString(16).padStart(6, '0')}`;
      context.globalAlpha = 0.78;
      context.beginPath(); context.ellipse((decal.x - this.bounds.left) * scale, (decal.y - this.bounds.top) * scale,
        Math.max(1, decal.radius * scale), Math.max(1, decal.radius * 0.65 * scale), 0, 0, Math.PI * 2); context.fill();
    }
    context.globalAlpha = 1;
    this.canvas.refresh();
  }

  update(graphics: Phaser.GameObjects.Graphics, delta: number, gravityAt: (pos: Vec2) => Vec2): void {
    const dt = Math.min(delta, 50) / 1000;
    const mode = state.settings.forcedGoo ?? state.settings.goo;
    this.overlay?.setVisible(mode === 'intense');
    this.screen.clear();
    if (mode === 'off') { this.splats.length = 0; this.fragments.length = 0; this.edgeLife = 0; return; }
    for (let index = this.splats.length - 1; index >= 0; index--) {
      const splat = this.splats[index]!; splat.life -= delta;
      if (splat.life <= 0) { this.splats.splice(index, 1); continue; }
      graphics.fillStyle(splat.color, Math.min(1, splat.life / 500) * 0.8).fillEllipse(splat.x, splat.y, splat.radius * 2, splat.radius * 1.4);
    }
    for (let index = this.fragments.length - 1; index >= 0; index--) {
      const part = this.fragments[index]!; part.life -= delta;
      if (part.life <= 0) { this.fragments.splice(index, 1); continue; }
      const gravity = gravityAt(part); part.vx += gravity.x * dt; part.vy += gravity.y * dt;
      const next = { x: part.x + part.vx * dt, y: part.y + part.vy * dt };
      if (this.terrain.isSolid(next)) { part.vx *= -0.5; part.vy *= -0.5; }
      else { part.x = next.x; part.y = next.y; }
      part.angle += part.spin * dt;
      graphics.lineStyle(4, part.color, Math.min(1, part.life / 300)).lineBetween(part.x, part.y, part.x + Math.cos(part.angle) * 13, part.y + Math.sin(part.angle) * 13);
    }
    if (this.edgeLife > 0) {
      this.edgeLife -= delta;
      const alpha = Math.max(0, this.edgeLife / 1000) * 0.6;
      this.screen.fillStyle(this.edgeColor, alpha).fillCircle(28, 335, 24).fillEllipse(50, 365, 20, 42).fillCircle(1895, 720, 30).fillEllipse(1873, 755, 18, 38);
    }
  }
}