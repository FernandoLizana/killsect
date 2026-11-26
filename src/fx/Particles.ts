import type Phaser from 'phaser';
import type { TerrainWorld } from '../terrain/TerrainWorld';
import type { Vec2 } from '../weapons/types';
import { viewRandom } from './viewRandom';

export type WeaponParticleKind = 'smoke' | 'splinter' | 'spore' | 'shell' | 'larva' | 'acid' | 'silk' | 'sand' | 'cloud' | 'ember' | 'scale' | 'speed' | 'ring' | 'heat' | 'sizzle';
type ParticleKind = 'spark' | 'smoke' | 'debris' | 'dust' | WeaponParticleKind;
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number; size: number; kind: ParticleKind }
type Effect = 'explosion' | 'dust' | 'muzzle';

export class Particles {
  private readonly pool: Particle[] = [];
  private muzzleFlash: { x: number; y: number; life: number } | null = null;
  private blastFlash: { x: number; y: number; radius: number; life: number; color: number } | null = null;
  private readonly splashes: { x: number; y: number; life: number }[] = [];
  private performanceScale = 1;
  private densityScale = 1;
  private replaySuppressed = false;
  private impactFlashes = true;
  private flashScale = 1;

  setPerformanceLow(low = true): void { this.performanceScale = low ? 0.5 : 1; }
  setDensity(density: 25 | 50 | 100): void { this.densityScale = density / 100; }
  setImpactFlashes(enabled: boolean): void {
    this.impactFlashes = enabled;
    if (!enabled) { this.muzzleFlash = null; this.blastFlash = null; }
  }
  setFlashReduction(enabled: boolean): void { this.flashScale = enabled ? 0.4 : 1; }
  setReplaySuppressed(suppressed: boolean): void { this.replaySuppressed = suppressed; }

  private availableParticle(): Particle | undefined {
    for (let index = 0; index < this.pool.length; index++) if (this.pool[index]!.life <= 0) return this.pool[index];
    if (this.pool.length >= 160) return undefined;
    const particle: Particle = { x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 0, color: 0, size: 0, kind: 'spark' };
    this.pool.push(particle);
    return particle;
  }

  impact(pos: Vec2, radius: number, color = 0xfff1cf): void {
    if (!this.replaySuppressed && this.impactFlashes) this.blastFlash = { x: pos.x, y: pos.y, radius, life: 180, color };
  }
  splash(pos: Vec2): void { if (!this.replaySuppressed) this.splashes.push({ x: pos.x, y: pos.y, life: 0 }); }

  emit(pos: Vec2, count: number, speed: number, effect: Effect, palette: readonly number[]): void {
    if (this.replaySuppressed) return;
    if (effect === 'muzzle' && this.impactFlashes) this.muzzleFlash = { x: pos.x, y: pos.y, life: 65 };
    const scaledCount = Math.ceil(count * this.performanceScale * this.densityScale);
    for (let i = 0; i < scaledCount; i++) {
      const particle = this.availableParticle();
      if (!particle) break;
      const angle = viewRandom() * Math.PI * 2;
      const kind = effect === 'dust' ? 'dust' : effect === 'muzzle' || i < scaledCount * 0.45 ? 'spark' : i < scaledCount * 0.75 ? 'smoke' : 'debris';
      const velocity = speed * (kind === 'smoke' ? 0.08 + viewRandom() * 0.12 : effect === 'dust' ? 0.12 + viewRandom() * 0.25 : 0.3 + viewRandom() * 0.7);
      const color = kind === 'spark' ? (effect === 'muzzle' ? 0xfff6bd : 0xffc66b) :
        kind === 'smoke' || kind === 'dust' ? 0x85898a : (palette[0] << 16) | (palette[1] << 8) | palette[2];
      const life = kind === 'smoke' ? 900 + viewRandom() * 400 : kind === 'dust' ? 350 + viewRandom() * 200 : 400 + viewRandom() * 350;
      Object.assign(particle, {
        x: pos.x, y: pos.y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
        life, max: life, color, size: kind === 'smoke' ? 5 + viewRandom() * 4 : kind === 'dust' ? 2 + viewRandom() * 2 : 2 + viewRandom() * 4, kind,
      });
    }
  }

  emitWeapon(pos: Vec2, kind: WeaponParticleKind, color: number, count: number, speed: number, size: number, lifeMs: number, driftX = 0, driftY = 0): void {
    if (this.replaySuppressed || this.performanceScale < 1) return;
    const scaledCount = Math.ceil(count * this.densityScale);
    for (let index = 0; index < scaledCount; index++) {
      const particle = this.availableParticle();
      if (!particle) return;
      const angle = viewRandom() * Math.PI * 2;
      const velocity = speed * (0.55 + viewRandom() * 0.9);
      const life = lifeMs * (0.72 + viewRandom() * 0.56);
      particle.x = pos.x; particle.y = pos.y;
      particle.vx = driftX + Math.cos(angle) * velocity;
      particle.vy = driftY + Math.sin(angle) * velocity;
      particle.life = life; particle.max = life; particle.color = color;
      particle.size = size * (0.75 + viewRandom() * 0.5); particle.kind = kind;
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
        const alpha = this.muzzleFlash.life / 65 * this.flashScale;
        graphics.fillStyle(0xfff6bd, alpha).fillCircle(this.muzzleFlash.x, this.muzzleFlash.y, 14 * alpha);
      } else this.muzzleFlash = null;
    }
    if (this.blastFlash) {
      this.blastFlash.life -= delta;
      if (this.blastFlash.life > 0) {
        const progress = 1 - this.blastFlash.life / 180;
        const alpha = this.blastFlash.life / 180;
        const radius = this.blastFlash.radius;
        graphics.fillStyle(this.blastFlash.color, alpha * 0.32 * this.flashScale).fillCircle(this.blastFlash.x, this.blastFlash.y, radius * (0.25 + progress * 0.45));
        graphics.fillStyle(this.blastFlash.color, alpha * 0.2 * this.flashScale).fillCircle(this.blastFlash.x, this.blastFlash.y, radius * progress);
      } else this.blastFlash = null;
    }
    for (let index = 0; index < this.pool.length; index++) {
      const particle = this.pool[index]!;
      if (particle.life <= 0) continue;
      particle.life -= delta;
      if (this.performanceScale < 1 && index % 2 === 1) continue;
      const gravity = gravityAt(particle);
      const gravityScale = particle.kind === 'smoke' || particle.kind === 'cloud' || particle.kind === 'spore' ? 0.12 : particle.kind === 'ring' || particle.kind === 'sizzle' || particle.kind === 'heat' ? 0 : 1;
      particle.vx += gravity.x * gravityScale * delta / 1000; particle.vy += gravity.y * gravityScale * delta / 1000;
      const x = particle.x + particle.vx * delta / 1000; const y = particle.y + particle.vy * delta / 1000;
      if (particle.kind !== 'ring' && particle.kind !== 'sizzle' && particle.kind !== 'heat' && terrain.isSolidAt(x, y)) { particle.life = 0; continue; }
      particle.x = x; particle.y = y;
      const progress = 1 - particle.life / particle.max;
      const size = particle.kind === 'smoke' ? particle.size * (1 + progress * 1.5) : particle.size;
      const alpha = Math.max(0, particle.life / particle.max);
      graphics.fillStyle(particle.color, alpha);
      if (particle.kind === 'ring') graphics.lineStyle(Math.max(1, size * 0.2), particle.color, alpha).strokeCircle(particle.x, particle.y, size * (0.5 + progress * 2.2));
      else if (particle.kind === 'speed') graphics.lineStyle(Math.max(1, size * 0.45), particle.color, alpha).lineBetween(x - particle.vx * 0.055, y - particle.vy * 0.055, x, y);
      else if (particle.kind === 'silk') graphics.lineStyle(Math.max(1, size * 0.2), particle.color, alpha).lineBetween(x - particle.vx * 0.06, y - particle.vy * 0.06, x, y);
      else if (particle.kind === 'sizzle') graphics.lineStyle(Math.max(1, size * 0.2), particle.color, alpha * 0.8).strokeCircle(x, y, size * (0.7 + progress * 0.6));
      else if (particle.kind === 'heat') graphics.lineStyle(2, particle.color, alpha * 0.22).strokeEllipse(x, y, size * 2.2, size * 0.8);
      else if (particle.kind === 'debris' || particle.kind === 'splinter' || particle.kind === 'shell') graphics.fillRect(x - size / 2, y - size / 2, size, size * (particle.kind === 'splinter' ? 2.4 : 1));
      else if (particle.kind === 'larva') {
        graphics.fillCircle(x, y, size * 0.65);
        graphics.lineStyle(Math.max(1, size * 0.25), particle.color, alpha).lineBetween(x - particle.vx * 0.03, y - particle.vy * 0.03, x, y);
      } else graphics.fillCircle(x, y, particle.kind === 'cloud' ? size * (1 + progress * 0.7) : size);
    }
  }
}