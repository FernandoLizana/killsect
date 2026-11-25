import type Phaser from 'phaser';
import type { TerrainWorld } from '../terrain/TerrainWorld';
import type { Vec2 } from '../weapons/types';

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number; size: number; kind: 'spark' | 'smoke' | 'debris' | 'dust' }
type Effect = 'explosion' | 'dust' | 'muzzle';

export class Particles {
  private readonly pool: Particle[] = [];
  private muzzleFlash: { x: number; y: number; life: number } | null = null;
  private blastFlash: { x: number; y: number; radius: number; life: number } | null = null;
  private readonly splashes: { x: number; y: number; life: number }[] = [];
  private performanceScale = 1;

  setPerformanceLow(): void { this.performanceScale = 0.5; }

  impact(pos: Vec2, radius: number): void { this.blastFlash = { x: pos.x, y: pos.y, radius, life: 180 }; }
  splash(pos: Vec2): void { this.splashes.push({ x: pos.x, y: pos.y, life: 0 }); }

  emit(pos: Vec2, count: number, speed: number, effect: Effect, palette: readonly number[]): void {
    if (effect === 'muzzle') this.muzzleFlash = { x: pos.x, y: pos.y, life: 65 };
    const scaledCount = Math.ceil(count * this.performanceScale);
    for (let i = 0; i < scaledCount; i++) {
      let particle = this.pool.find((item) => item.life <= 0);
      if (!particle && this.pool.length < 160) {
        particle = { x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 0, color: 0, size: 0, kind: 'spark' };
        this.pool.push(particle);
      }
      if (!particle) break;
      const angle = Math.random() * Math.PI * 2;
      const kind = effect === 'dust' ? 'dust' : effect === 'muzzle' || i < scaledCount * 0.45 ? 'spark' : i < scaledCount * 0.75 ? 'smoke' : 'debris';
      const velocity = speed * (kind === 'smoke' ? 0.08 + Math.random() * 0.12 : effect === 'dust' ? 0.12 + Math.random() * 0.25 : 0.3 + Math.random() * 0.7);
      const color = kind === 'spark' ? (effect === 'muzzle' ? 0xfff6bd : 0xffc66b) :
        kind === 'smoke' || kind === 'dust' ? 0x85898a : (palette[0] << 16) | (palette[1] << 8) | palette[2];
      const life = kind === 'smoke' ? 900 + Math.random() * 400 : kind === 'dust' ? 350 + Math.random() * 200 : 400 + Math.random() * 350;
      Object.assign(particle, {
        x: pos.x, y: pos.y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
        life, max: life, color, size: kind === 'smoke' ? 5 + Math.random() * 4 : kind === 'dust' ? 2 + Math.random() * 2 : 2 + Math.random() * 4, kind,
      });
    }
  }

  draw(graphics: Phaser.GameObjects.Graphics, delta: number, gravityAt: (pos: Vec2) => Vec2, terrain: TerrainWorld): void {
    for (let index = this.splashes.length - 1; index >= 0; index--) {
      const splash = this.splashes[index]!;
      splash.life += delta;
      if (splash.life >= 420) { this.splashes.splice(index, 1); continue; }
      const progress = splash.life / 420;
      graphics.lineStyle(3, 0x7cecff, 1 - progress).strokeCircle(splash.x, splash.y, 8 + progress * 28);
      graphics.fillStyle(0x9aefff, (1 - progress) * 0.55).fillCircle(splash.x, splash.y, 5 + progress * 9);
    }
    if (this.muzzleFlash) {
      this.muzzleFlash.life -= delta;
      if (this.muzzleFlash.life > 0) {
        const alpha = this.muzzleFlash.life / 65;
        graphics.fillStyle(0xfff6bd, alpha).fillCircle(this.muzzleFlash.x, this.muzzleFlash.y, 14 * alpha);
      } else this.muzzleFlash = null;
    }
    if (this.blastFlash) {
      this.blastFlash.life -= delta;
      if (this.blastFlash.life > 0) {
        const progress = 1 - this.blastFlash.life / 180;
        const alpha = this.blastFlash.life / 180;
        const radius = this.blastFlash.radius;
        graphics.fillStyle(0xfff1cf, alpha * 0.32).fillCircle(this.blastFlash.x, this.blastFlash.y, radius * (0.25 + progress * 0.45));
        graphics.fillStyle(0xffad48, alpha * 0.2).fillCircle(this.blastFlash.x, this.blastFlash.y, radius * progress);
      } else this.blastFlash = null;
    }
    for (let index = 0; index < this.pool.length; index++) {
      const particle = this.pool[index]!;
      if (particle.life <= 0) continue;
      particle.life -= delta;
      if (this.performanceScale < 1 && index % 2 === 1) continue;
      const gravity = gravityAt(particle);
      const gravityScale = particle.kind === 'smoke' ? 0.12 : 1;
      particle.vx += gravity.x * gravityScale * delta / 1000; particle.vy += gravity.y * gravityScale * delta / 1000;
      const x = particle.x + particle.vx * delta / 1000; const y = particle.y + particle.vy * delta / 1000;
      if (terrain.isSolidAt(x, y)) { particle.life = 0; continue; }
      particle.x = x; particle.y = y;
      const progress = 1 - particle.life / particle.max;
      const size = particle.kind === 'smoke' ? particle.size * (1 + progress * 1.5) : particle.size;
      const alpha = Math.max(0, particle.life / particle.max);
      graphics.fillStyle(particle.color, alpha);
      if (particle.kind === 'debris') graphics.fillRect(particle.x - size / 2, particle.y - size / 2, size, size);
      else graphics.fillCircle(particle.x, particle.y, size);
    }
  }
}