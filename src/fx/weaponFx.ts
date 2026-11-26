import type { Vec2 } from '../weapons/types';
import { Particles, type WeaponParticleKind } from './Particles';
import { LightRig } from './LightRig';
import { CameraRig } from '../game/CameraRig';
import type { ShotTrailTint } from '../profile/playerProfile';

interface ParticleRecipe { kind: WeaponParticleKind; color: number; count: number; speed: number; size: number; life: number }
interface WeaponFxProfile { color: number; radius: number; shake: number; trail: readonly ParticleRecipe[]; impact: readonly ParticleRecipe[] }

const profiles: Record<string, WeaponFxProfile> = {
  bazooka: { color: 0xffb05c, radius: 65, shake: 1, trail: [{ kind: 'smoke', color: 0x997d67, count: 1, speed: 15, size: 5, life: 700 }, { kind: 'ember', color: 0xffd078, count: 1, speed: 28, size: 2, life: 260 }], impact: [{ kind: 'splinter', color: 0xab7849, count: 12, speed: 190, size: 3, life: 650 }, { kind: 'ember', color: 0xffcc79, count: 8, speed: 180, size: 2, life: 450 }] },
  gall_grenade: { color: 0x95e65d, radius: 55, shake: 0.8, trail: [{ kind: 'spore', color: 0x8ac84b, count: 2, speed: 18, size: 4, life: 650 }], impact: [{ kind: 'cloud', color: 0x76bd4b, count: 14, speed: 90, size: 8, life: 1050 }, { kind: 'spore', color: 0xc3ee72, count: 12, speed: 135, size: 3, life: 700 }] },
  egg_sac: { color: 0xffe6be, radius: 32, shake: 0.35, trail: [{ kind: 'shell', color: 0xe7d5b9, count: 1, speed: 18, size: 2, life: 420 }], impact: [{ kind: 'shell', color: 0xffeac8, count: 12, speed: 105, size: 3, life: 700 }, { kind: 'larva', color: 0xd8c3a1, count: 6, speed: 55, size: 3, life: 950 }] },
  skip: { color: 0x9fe5ee, radius: 15, shake: 0, trail: [], impact: [{ kind: 'scale', color: 0xbaf8f5, count: 6, speed: 55, size: 2, life: 450 }] },
  formic_spit: { color: 0x8cf857, radius: 24, shake: 0.2, trail: [{ kind: 'acid', color: 0xaaff57, count: 2, speed: 30, size: 3, life: 450 }], impact: [{ kind: 'acid', color: 0xa7fb55, count: 10, speed: 95, size: 3, life: 500 }, { kind: 'sizzle', color: 0x78df49, count: 1, speed: 0, size: 15, life: 650 }] },
  hopper_kick: { color: 0xe4c390, radius: 22, shake: 0.45, trail: [{ kind: 'speed', color: 0xffecc8, count: 2, speed: 85, size: 2, life: 220 }], impact: [{ kind: 'ring', color: 0xc8ad81, count: 1, speed: 0, size: 16, life: 430 }, { kind: 'sand', color: 0xcab08b, count: 8, speed: 95, size: 3, life: 420 }] },
  blast_cocoon: { color: 0xffd6b1, radius: 80, shake: 1.4, trail: [{ kind: 'silk', color: 0xeee4d0, count: 1, speed: 22, size: 3, life: 480 }], impact: [{ kind: 'silk', color: 0xffeed9, count: 16, speed: 200, size: 4, life: 650 }, { kind: 'ring', color: 0xffca91, count: 1, speed: 0, size: 35, life: 480 }] },
  antlion_pit: { color: 0xd9aa68, radius: 45, shake: 0.7, trail: [{ kind: 'sand', color: 0xc39c68, count: 2, speed: 35, size: 3, life: 500 }], impact: [{ kind: 'sand', color: 0xd2aa72, count: 18, speed: 140, size: 4, life: 650 }, { kind: 'ring', color: 0xe1bb84, count: 1, speed: 0, size: 20, life: 480 }] },
  insecticide: { color: 0xa4db68, radius: 22, shake: 0.1, trail: [{ kind: 'cloud', color: 0x9ac77b, count: 1, speed: 20, size: 6, life: 800 }, { kind: 'scale', color: 0xe7ffb8, count: 1, speed: 16, size: 2, life: 600 }], impact: [{ kind: 'cloud', color: 0xa8d57f, count: 4, speed: 30, size: 7, life: 700 }, { kind: 'scale', color: 0xf0ffba, count: 3, speed: 45, size: 2, life: 500 }] },
  flamethrower: { color: 0xff873f, radius: 25, shake: 0.15, trail: [{ kind: 'ember', color: 0xffaa45, count: 2, speed: 45, size: 3, life: 480 }, { kind: 'heat', color: 0xffd68a, count: 1, speed: 12, size: 10, life: 350 }], impact: [{ kind: 'ember', color: 0xffc15b, count: 7, speed: 80, size: 3, life: 450 }, { kind: 'heat', color: 0xffc477, count: 1, speed: 0, size: 12, life: 350 }] },
  wings: { color: 0xc7a8fa, radius: 20, shake: 0.1, trail: [{ kind: 'scale', color: 0xe5ccff, count: 2, speed: 28, size: 2, life: 700 }], impact: [{ kind: 'scale', color: 0xe7d2ff, count: 8, speed: 65, size: 3, life: 600 }] },
};

const trailTintColors: Record<ShotTrailTint, number> = { nectar: 0xf0c744, moon: 0xa9a5f2, crystal: 0x65dce8 };

export class WeaponFx {
  private nextTrail = 0;
  constructor(private readonly particles: Particles, private readonly lights: LightRig, private readonly camera: CameraRig) {}

  trail(id: string, pos: Vec2, vx = 0, vy = 0, tint?: ShotTrailTint): void {
    const profile = profiles[id === 'larva' ? 'egg_sac' : id];
    if (!profile) return;
    for (const recipe of profile.trail) this.particles.emitWeapon(pos, recipe.kind, tint ? trailTintColors[tint] : recipe.color, recipe.count, recipe.speed, recipe.size, recipe.life, -vx * 0.05, -vy * 0.05);
  }

  beginTrails(now: number): boolean {
    if (now < this.nextTrail) return false;
    this.nextTrail = now + 65;
    return true;
  }

  impact(id: string, pos: Vec2, now: number, reference: Vec2): void {
    const profile = profiles[id === 'larva' ? 'egg_sac' : id];
    if (!profile) return;
    for (const recipe of profile.impact) this.particles.emitWeapon(pos, recipe.kind, recipe.color, recipe.count, recipe.speed, recipe.size, recipe.life);
    this.particles.impact(pos, profile.radius, profile.color);
    this.lights.flash('explosion', pos, profile.radius, profile.color);
    if (profile.shake > 0) this.camera.impact(pos, profile.radius, now, reference, profile.shake);
  }
}