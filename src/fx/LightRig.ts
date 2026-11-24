import Phaser from 'phaser';
import { effectiveQuality } from '../config/matchConfig';
import { hd2d2Scenes, sceneForLevel } from './hd2d2Scenes';
import type { LevelDef } from '../levels/LevelDef';
import type { ProjectileBody, Vec2 } from '../weapons/types';

type LightKind = 'explosion' | 'muzzle' | 'projectile' | 'flame' | 'glow';
type LightCandidate = { key: string; kind: LightKind; x: number; y: number; radius: number; intensity: number; color: number; priority: number };
type FlashEvent = { id: number; kind: 'explosion' | 'muzzle'; x: number; y: number; radius: number; remaining: number };

const priority: Record<LightKind, number> = { explosion: 4, muzzle: 3, projectile: 2, flame: 2, glow: 1 };

export class LightRig {
  high: boolean;
  private readonly staticLights: Phaser.GameObjects.Light[] = [];
  private readonly lightPool: Phaser.GameObjects.Light[] = [];
  private readonly glowPool: Phaser.GameObjects.Image[] = [];
  private readonly litObjects = new Set<Phaser.GameObjects.Image | Phaser.GameObjects.Sprite>();
  private readonly events: FlashEvent[] = [];
  private readonly sceneId: ReturnType<typeof sceneForLevel>;
  private nextEventId = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly worldLayer: Phaser.GameObjects.Layer,
    level: LevelDef,
    planets: readonly { center: Vec2; gravityRadius: number }[],
    center: Vec2,
  ) {
    this.high = effectiveQuality(scene.game) === 'high';
    this.sceneId = sceneForLevel(level);
    if (this.high) {
      const art = hd2d2Scenes[this.sceneId];
      scene.lights.enable().setAmbientColor(art.ambient);
      const largestRadius = Math.max(0, ...planets.map((planet) => planet.gravityRadius));
      const farthestOffset = Math.max(0, ...planets.map((planet) => Math.hypot(planet.center.x - center.x, planet.center.y - center.y)));
      const span = planets.length > 1 ? largestRadius + farthestOffset : largestRadius;
      const origin = planets.length > 1 ? center : (planets[0]?.center ?? center);
      const distance = span * 2.2;
      const radius = Math.max(800, span * 3);
      const { x: dx, y: dy } = art.sun.direction;
      this.staticLights.push(
        scene.lights.addLight(origin.x + dx * distance, origin.y + dy * distance, radius, art.sun.color, art.sun.intensity),
        scene.lights.addLight(origin.x - dx * distance, origin.y - dy * distance, radius, art.fill.color, art.fill.intensity),
      );
      for (let index = 0; index < 6; index++) {
        this.lightPool.push(scene.lights.addLight(center.x, center.y, 1, 0xffffff, 0).setVisible(false));
      }
    } else {
      scene.lights.disable();
      this.createGlowPool();
    }
  }

  setQuality(high: boolean): void {
    if (this.high === high) return;
    this.high = high;
    if (high) return;
    for (const object of this.litObjects) if (object.active) object.resetPipeline();
    this.litObjects.clear();
    for (const light of [...this.staticLights, ...this.lightPool]) this.scene.lights.removeLight(light);
    this.staticLights.length = 0;
    this.lightPool.length = 0;
    this.scene.lights.disable();
    this.createGlowPool();
  }

  private createGlowPool(): void {
    if (!this.scene.textures.exists('hd2d2-common-glow') || this.glowPool.length > 0) return;
    for (let index = 0; index < 12; index++) {
      const glow = this.scene.add.image(0, 0, 'hd2d2-common-glow').setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
      this.worldLayer.add(glow);
      this.glowPool.push(glow);
    }
  }

  apply(object: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | undefined): void {
    if (this.high && object?.active) {
      object.setPipeline('Light2D');
      this.litObjects.add(object);
    }
  }

  flash(kind: 'explosion' | 'muzzle', pos: Vec2, radius = 0): void {
    const duration = kind === 'explosion' ? 600 : 120;
    this.events.push({ id: this.nextEventId++, kind, x: pos.x, y: pos.y, radius, remaining: duration });
    if (this.events.length > 24) this.events.splice(0, this.events.length - 24);
  }

  update(
    delta: number,
    time: number,
    projectiles: readonly ProjectileBody[],
    glows: readonly { id: string; pos: Vec2 }[],
    flames: readonly Vec2[] = [],
    extraGlows: readonly { id: string; pos: Vec2 }[] = [],
  ): void {
    for (const event of this.events) event.remaining -= delta;
    for (let index = this.events.length - 1; index >= 0; index--) {
      if ((this.events[index]?.remaining ?? 0) <= 0) this.events.splice(index, 1);
    }
    const candidates: LightCandidate[] = [];
    for (const event of this.events) {
      const duration = event.kind === 'explosion' ? 600 : 120;
      const startIntensity = event.kind === 'explosion' ? 3 : 2.2;
      const remaining = Math.max(0, event.remaining / duration);
      candidates.push({
        key: `event-${event.id}`, kind: event.kind, x: event.x, y: event.y,
        radius: event.kind === 'explosion' ? Math.max(1, event.radius * 3) : 140,
        intensity: startIntensity * remaining * remaining,
        color: event.kind === 'explosion' ? 0xffa24a : 0xffd27a,
        priority: priority[event.kind],
      });
    }
    for (const body of projectiles.slice(0, 2)) {
      candidates.push({ key: `projectile-${body.id}`, kind: 'projectile', x: body.pos.x, y: body.pos.y, radius: 90, intensity: 1.2, color: 0xffb050, priority: priority.projectile });
    }
    if (flames[0]) {
      candidates.push({ key: 'flame-front', kind: 'flame', x: flames[0].x, y: flames[0].y, radius: 90, intensity: 1.4 + Math.sin(time * 0.02) * 0.2, color: 0xff842e, priority: priority.flame });
    }
    const glowColor = hd2d2Scenes[this.sceneId].glow;
    for (let index = 0; index < Math.min(2, glows.length); index++) {
      const item = glows[index]!;
      const pulse = 0.78 + 0.22 * Math.sin(time * Math.PI * 2 / 2600);
      candidates.push({ key: `glow-${item.id}`, kind: 'glow', x: item.pos.x, y: item.pos.y, radius: 120, intensity: 0.8 * pulse, color: glowColor, priority: priority.glow });
    }
    for (let index = 0; index < Math.min(2, extraGlows.length); index++) {
      const item = extraGlows[index]!;
      const pulse = 0.78 + 0.22 * Math.sin(time * Math.PI * 2 / 2600);
      candidates.push({ key: `glow-${item.id}`, kind: 'glow', x: item.pos.x, y: item.pos.y, radius: 120, intensity: 0.8 * pulse, color: glowColor, priority: priority.glow });
    }
    candidates.sort((a, b) => b.priority - a.priority);
    const pool = this.high ? this.lightPool : this.glowPool;
    const count = Math.min(pool.length, candidates.length);
    for (let index = 0; index < pool.length; index++) {
      const candidate = index < count ? candidates[index] : undefined;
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

  destroy(): void {
    for (const light of [...this.staticLights, ...this.lightPool]) this.scene.lights.removeLight(light);
    for (const glow of this.glowPool) glow.destroy();
    this.litObjects.clear();
    this.events.length = 0;
  }
}