import Phaser from 'phaser';
import { effectiveQuality } from '../config/matchConfig';
import { biomeForLevel } from './biomes';
import type { LevelDef } from '../levels/LevelDef';
import type { ProjectileBody, Vec2 } from '../weapons/types';

type LightKind = 'explosion' | 'muzzle' | 'projectile' | 'flame' | 'glow';
type LightCandidate = { x: number; y: number; radius: number; intensity: number; color: number; priority: number };
type FlashEvent = { kind: 'explosion' | 'muzzle'; x: number; y: number; radius: number; remaining: number; color: number };

const priority: Record<LightKind, number> = { explosion: 4, muzzle: 3, projectile: 2, flame: 2, glow: 1 };

export class LightRig {
  high: boolean;
  private readonly staticLights: Phaser.GameObjects.Light[] = [];
  private readonly lightPool: Phaser.GameObjects.Light[] = [];
  private readonly glowPool: Phaser.GameObjects.Image[] = [];
  private readonly litObjects = new Set<Phaser.GameObjects.Image | Phaser.GameObjects.Sprite>();
  private readonly events: FlashEvent[] = [];
  private readonly candidates: LightCandidate[] = Array.from({ length: 31 }, () => ({ x: 0, y: 0, radius: 0, intensity: 0, color: 0, priority: 0 }));
  private readonly selected: (LightCandidate | undefined)[] = new Array(12);
  private candidateCount = 0;
  private readonly biome: ReturnType<typeof biomeForLevel>;
  private dynamicEnabled = true;
  private flashesEnabled = true;
  private flashScale = 1;
  private readonly planets: readonly { center: Vec2; gravityRadius: number }[];
  private readonly center: Vec2;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly worldLayer: Phaser.GameObjects.Layer,
    level: LevelDef,
    planets: readonly { center: Vec2; gravityRadius: number }[],
    center: Vec2,
    dynamicEnabled = true,
    selectedBiome?: ReturnType<typeof biomeForLevel>,
  ) {
    this.high = effectiveQuality(scene.game) === 'high';
    this.biome = selectedBiome ?? biomeForLevel(level);
    this.planets = planets; this.center = center; this.dynamicEnabled = dynamicEnabled;
    this.setupQuality();
  }

  private setupQuality(): void {
    if (this.high) {
      const art = this.biome.lighting;
      this.scene.lights.enable().setAmbientColor(art.ambient);
      const largestRadius = Math.max(0, ...this.planets.map((planet) => planet.gravityRadius));
      const farthestOffset = Math.max(0, ...this.planets.map((planet) => Math.hypot(planet.center.x - this.center.x, planet.center.y - this.center.y)));
      const span = this.planets.length > 1 ? largestRadius + farthestOffset : largestRadius;
      const origin = this.planets.length > 1 ? this.center : (this.planets[0]?.center ?? this.center);
      const distance = span * 2.2;
      const radius = Math.max(800, span * 3);
      const { x: dx, y: dy } = art.sun.direction;
      this.staticLights.push(
        this.scene.lights.addLight(origin.x + dx * distance, origin.y + dy * distance, radius, art.sun.color, art.sun.intensity),
        this.scene.lights.addLight(origin.x - dx * distance, origin.y - dy * distance, radius, art.fill.color, art.fill.intensity),
      );
      if (this.dynamicEnabled) this.createLightPool();
    } else {
      this.scene.lights.disable();
      if (this.dynamicEnabled) this.createGlowPool();
    }
  }

  setQuality(high: boolean): void {
    if (this.high === high) return;
    for (const object of this.litObjects) if (object.active) object.resetPipeline();
    this.removeLights();
    this.removeGlows();
    for (const light of this.staticLights) this.scene.lights.removeLight(light);
    this.staticLights.length = 0;
    this.events.length = 0;
    this.high = high;
    this.setupQuality();
    if (high) for (const object of this.litObjects) if (object.active) object.setPipeline('Light2D');
  }

  setDynamicEnabled(enabled: boolean): void {
    if (this.dynamicEnabled === enabled) return;
    this.dynamicEnabled = enabled;
    this.events.length = 0;
    this.removeLights(); this.removeGlows();
    if (enabled) {
      if (this.high) this.createLightPool();
      else this.createGlowPool();
    }
  }

  setImpactFlashes(enabled: boolean): void {
    this.flashesEnabled = enabled;
    if (!enabled) this.events.length = 0;
  }

  setFlashReduction(enabled: boolean): void { this.flashScale = enabled ? 0.4 : 1; }

  private createLightPool(): void {
    if (!this.high || this.lightPool.length) return;
    for (let index = 0; index < 6; index++) this.lightPool.push(this.scene.lights.addLight(this.center.x, this.center.y, 1, 0xffffff, 0).setVisible(false));
  }

  private removeLights(): void {
    for (const light of this.lightPool) this.scene.lights.removeLight(light);
    this.lightPool.length = 0;
  }

  private removeGlows(): void {
    for (const glow of this.glowPool) glow.destroy();
    this.glowPool.length = 0;
  }

  private createGlowPool(): void {
    if (!this.dynamicEnabled || !this.scene.textures.exists('hd2d2-common-glow') || this.glowPool.length > 0) return;
    for (let index = 0; index < 12; index++) {
      const glow = this.scene.add.image(0, 0, 'hd2d2-common-glow').setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
      this.worldLayer.add(glow);
      this.glowPool.push(glow);
    }
  }

  apply(object: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | undefined): void {
    if (object?.active) {
      if (this.high) object.setPipeline('Light2D');
      this.litObjects.add(object);
    }
  }

  flash(kind: 'explosion' | 'muzzle', pos: Vec2, radius = 0, color = kind === 'explosion' ? 0xffa24a : 0xffd27a): void {
    if (!this.dynamicEnabled || !this.flashesEnabled) return;
    const duration = kind === 'explosion' ? 600 : 120;
    this.events.push({ kind, x: pos.x, y: pos.y, radius, remaining: duration, color });
    if (this.events.length > 24) this.events.splice(0, this.events.length - 24);
  }

  update(
    delta: number,
    time: number,
    projectiles: readonly ProjectileBody[],
    glows: readonly Vec2[],
    flame: Vec2 | undefined,
    extraGlows: readonly { pos: Vec2 }[] = [],
  ): void {
    if (!this.dynamicEnabled) return;
    for (const event of this.events) event.remaining -= delta;
    for (let index = this.events.length - 1; index >= 0; index--) {
      if ((this.events[index]?.remaining ?? 0) <= 0) this.events.splice(index, 1);
    }
    this.candidateCount = 0;
    for (const event of this.events) {
      const duration = event.kind === 'explosion' ? 600 : 120;
      const startIntensity = event.kind === 'explosion' ? 3 : 2.2;
      const remaining = Math.max(0, event.remaining / duration);
      this.addCandidate(
        event.x, event.y,
        (event.kind === 'explosion' ? Math.max(1, event.radius * 3) : 140) * this.flashScale,
        startIntensity * this.flashScale * remaining * remaining,
        event.color,
        priority[event.kind],
      );
    }
    for (let index = 0; index < Math.min(2, projectiles.length); index++) {
      const body = projectiles[index]!;
      this.addCandidate(body.pos.x, body.pos.y, 90, 1.2, 0xffb050, priority.projectile);
    }
    if (flame) {
      this.addCandidate(flame.x, flame.y, 90, 1.4 + Math.sin(time * 0.02) * 0.2, 0xff842e, priority.flame);
    }
    const glowColor = this.biome.lighting.glow;
    const pulse = 0.78 + 0.22 * Math.sin(time * Math.PI * 2 / 2600);
    for (let index = 0; index < Math.min(2, glows.length); index++) {
      const item = glows[index]!;
      this.addCandidate(item.x, item.y, 120, 0.8 * pulse, glowColor, priority.glow);
    }
    for (let index = 0; index < Math.min(2, extraGlows.length); index++) {
      const item = extraGlows[index]!;
      this.addCandidate(item.pos.x, item.pos.y, 120, 0.8 * pulse, glowColor, priority.glow);
    }
    const pool = this.high ? this.lightPool : this.glowPool;
    const count = Math.min(pool.length, this.candidateCount);
    for (let index = 0; index < count; index++) this.selected[index] = undefined;
    for (let candidateIndex = 0; candidateIndex < this.candidateCount; candidateIndex++) {
      const candidate = this.candidates[candidateIndex]!;
      let insertAt = 0;
      while (insertAt < count && this.selected[insertAt] && this.selected[insertAt]!.priority >= candidate.priority) insertAt++;
      if (insertAt >= count) continue;
      for (let index = count - 1; index > insertAt; index--) this.selected[index] = this.selected[index - 1];
      this.selected[insertAt] = candidate;
    }
    for (let index = 0; index < pool.length; index++) {
      const candidate = index < count ? this.selected[index] : undefined;
      if (this.high) {
        const light = this.lightPool[index];
        if (!light) continue;
        light.setVisible(Boolean(candidate));
        if (candidate) {
          light.x = candidate.x; light.y = candidate.y;
          light.setRadius(candidate.radius).setColor(candidate.color).setIntensity(candidate.intensity);
        }
      } else {
        const glow = this.glowPool[index];
        if (!glow) continue;
        glow.setVisible(Boolean(candidate));
        if (candidate) {
          glow.setPosition(candidate.x, candidate.y).setTint(candidate.color)
            .setDisplaySize(candidate.radius * 2, candidate.radius * 2)
            .setAlpha(Phaser.Math.Clamp(candidate.intensity / 3, 0, 1));
        }
      }
    }
  }

  private addCandidate(x: number, y: number, radius: number, intensity: number, color: number, candidatePriority: number): void {
    const candidate = this.candidates[this.candidateCount++];
    if (!candidate) return;
    candidate.x = x; candidate.y = y; candidate.radius = radius; candidate.intensity = intensity;
    candidate.color = color; candidate.priority = candidatePriority;
  }

  destroy(): void {
    this.removeLights();
    for (const light of this.staticLights) this.scene.lights.removeLight(light);
    this.staticLights.length = 0;
    this.removeGlows();
    this.litObjects.clear();
    this.events.length = 0;
  }
}