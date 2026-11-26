import type { CpuLevel } from '../config/matchConfig';
import { scoreShotLanding, type PreviewActor, type ShotPreview } from './shotPreview';
import type { PlagaPlan, PlagaPlanProgress } from './PlagaInput';
import type { Vec2, WeaponDef } from '../weapons/types';
import type { NemesisAdaptation } from '../nemesis/nemesis';

export interface PlagaStock { ammo: number | 'infinite'; delay: number }
export interface PlagaPlannerOptions {
  level: CpuLevel;
  random: () => number;
  active: PreviewActor & { position: Vec2; localUp: Vec2 };
  actors: PreviewActor[];
  weapons: WeaponDef[];
  stocks: Record<string, PlagaStock | undefined>;
  defaultWeaponId: string;
  preview: (weapon: WeaponDef, angle: number, power: number, fuseMs: number, bounce: 'low' | 'high', windScale: number, origin: Vec2) => ShotPreview;
  scorePoint: (weapon: WeaponDef, angle: number, point: Vec2 | undefined, center: Vec2) => number;
  remainingMs: () => number;
  fuseFixed: boolean;
  scoreOptions?: { waterLevel?: number; nearWorldEdge?: (position: Vec2) => boolean; retreatPoint?: Vec2 };
  positions?: { position: Vec2; walk: number }[];
  adaptation?: NemesisAdaptation;
  positionBias?: (position: Vec2, weapon: WeaponDef) => number;
  weaponBias?: (weapon: WeaponDef) => number;
}

interface Candidate { weapon: WeaponDef; angle: number; powerRatio: number; fuseMs: number; bounce: 'low' | 'high'; point?: Vec2; score: number; walk: number; origin: Vec2; landing?: Vec2 }

const sampleCounts: Record<CpuLevel, number> = { larva: 24, soldado: 80, reina: 200 };
const aimErrors: Record<CpuLevel, number> = { larva: 9, soldado: 3, reina: 0.8 };
const powerErrors: Record<CpuLevel, number> = { larva: 0.18, soldado: 0.07, reina: 0.02 };
const windUse: Record<CpuLevel, number> = { larva: 0.25, soldado: 0.6, reina: 1 };

export class PlagaPlanner {
  private readonly candidates: WeaponDef[];
  private readonly sampleCount: number;
  private readonly positions: { position: Vec2; walk: number }[];
  private positionIndex = 0;
  private sampled = 0;
  private finished = false;
  private best: Candidate | null = null;

  constructor(private readonly options: PlagaPlannerOptions) {
    this.sampleCount = sampleCounts[options.level];
    const positions = options.positions?.length ? options.positions : [{ position: { x: options.active.position.x - options.active.localUp.x * 20, y: options.active.position.y - options.active.localUp.y * 20 }, walk: 0 }];
    const enemies = options.actors.filter((actor) => actor.hp > 0 && actor.team !== options.active.team);
    const spacedPositions = options.adaptation === 'melee' && enemies.length
      ? positions.filter((position) => enemies.every((enemy) => distance(enemy.position, this.center(position.position)) > 96))
      : positions;
    this.positions = spacedPositions.length ? spacedPositions : options.adaptation === 'melee' && enemies.length
      ? [positions.reduce((furthest, position) => {
        const distanceToEnemy = Math.min(...enemies.map((enemy) => distance(enemy.position, this.center(position.position))));
        const furthestDistance = Math.min(...enemies.map((enemy) => distance(enemy.position, this.center(furthest.position))));
        return distanceToEnemy > furthestDistance ? position : furthest;
      })]
      : positions;
    this.candidates = options.weapons.filter((weapon) => {
      const stock = options.stocks[weapon.id];
      return weapon.id !== 'skip' && weapon.aimMode !== 'none' && stock?.delay === 0 &&
        (stock.ammo === 'infinite' || typeof stock.ammo === 'number' && stock.ammo > 0) && this.inReach(weapon);
    });
  }

  step(perTick = 6): PlagaPlanProgress {
    if (this.finished) return { done: true, plan: this.toPlan() };
    for (let count = 0; count < perTick && this.sampled < this.sampleCount; count++, this.sampled++) {
      const candidate = this.sampleCandidate(this.positions[this.positionIndex]!);
      if (candidate.score > (this.best?.score ?? 0)) this.best = candidate;
    }
    if (this.sampled >= this.sampleCount) {
      if (this.best?.walk === 0 && this.best.score > 8) this.finished = true;
      else if (this.positionIndex + 1 < this.positions.length) { this.positionIndex++; this.sampled = 0; }
      else this.finished = true;
    }
    if (this.options.remainingMs() < 5000) this.finished = true;
    return this.finished ? { done: true, plan: this.toPlan() } : { done: false, plan: null };
  }

  private inReach(weapon: WeaponDef): boolean {
    if (weapon.kind !== 'melee' && weapon.kind !== 'spray') return true;
    const reach = weapon.kind === 'melee' ? 100 : 520;
    return this.positions.some((position) => this.options.actors.some((actor) => actor.hp > 0 && actor.team !== this.options.active.team &&
      Math.hypot(actor.position.x - this.center(position.position).x, actor.position.y - this.center(position.position).y) <= reach));
  }

  private targetAngle(origin: Vec2): number {
    const target = this.options.actors.filter((actor) => actor.hp > 0 && actor.team !== this.options.active.team)
      .sort((a, b) => distance(a.position, origin) - distance(b.position, origin))[0];
    if (!target) return 0;
    return wrap(Math.atan2(target.position.y - origin.y, target.position.x - origin.x) -
      Math.atan2(this.options.active.localUp.y, this.options.active.localUp.x));
  }

  private sampleCandidate(position: { position: Vec2; walk: number }): Candidate {
    const random = this.options.random;
    const defaultWeapon = this.candidates.find((weapon) => weapon.id === this.options.defaultWeaponId);
    const weapon = this.options.level === 'larva' && defaultWeapon && random() < 0.68
      ? defaultWeapon
      : this.candidates[Math.floor(random() * this.candidates.length)] ?? defaultWeapon;
    if (!weapon) return { weapon: this.options.weapons.find((item) => item.id === 'skip')!, angle: 0, powerRatio: 0, fuseMs: 3000, bounce: 'low', score: 0, walk: position.walk, origin: position.position };
    const center = this.center(position.position);
    const rawAngle = this.targetAngle(center) + (random() - 0.5) * Math.PI * 1.5;
    const angle = weapon.aimMode === 'point' ? wrap(rawAngle) : clamp(rawAngle, -Math.PI / 2, Math.PI / 2);
    const powerRatio = random();
    const requestedFuse = weapon.fuse?.selectable && !this.options.fuseFixed ? (1 + Math.floor(random() * 5)) * 1000 : 3000;
    const fuseMs = weapon.fuse ? Math.max(weapon.fuse.minMs, Math.min(weapon.fuse.maxMs, requestedFuse)) : 3000;
    const bounce: 'low' | 'high' = weapon.kind === 'thrown' && !this.options.fuseFixed && random() >= 0.5 ? 'high' : 'low';
    const point = weapon.aimMode === 'point' && weapon.kind === 'placed' ? this.nearbyPlacement(position.position) : undefined;
    const power = weapon.minPower + (weapon.maxPower - weapon.minPower) * powerRatio;
    const rawScore = weapon.aimMode === 'point'
      ? this.options.scorePoint(weapon, angle, point, center)
      : this.scorePreview(weapon, angle, power, fuseMs, bounce, position.position);
    const score = rawScore + (this.options.positionBias?.(position.position, weapon) ?? 0) + (this.options.weaponBias?.(weapon) ?? 0);
    const landing = weapon.aimMode === 'point' ? point : this.lastPreview?.point;
    return { weapon, angle, powerRatio, fuseMs, bounce, ...(point ? { point } : {}), score, walk: position.walk, origin: position.position, ...(landing ? { landing } : {}) };
  }

  private nearbyPlacement(position: Vec2): Vec2 | undefined {
    const active = this.options.active;
    const tangent = { x: -active.localUp.y, y: active.localUp.x };
    for (const direction of [-1, 1]) {
      const point = { x: position.x + tangent.x * direction * 24, y: position.y + tangent.y * direction * 24 };
      const center = this.center(position);
      const target = this.options.actors.find((actor) => actor.hp > 0 && actor.team !== active.team && distance(actor.position, center) < 120);
      if (target) return point;
    }
    return undefined;
  }

  private lastPreview: ShotPreview | null = null;
  private scorePreview(weapon: WeaponDef, angle: number, power: number, fuseMs: number, bounceMode: 'low' | 'high', origin: Vec2): number {
    const preview = this.options.preview(weapon, angle, power, fuseMs, bounceMode, windUse[this.options.level], origin);
    this.lastPreview = preview;
    const active = { ...this.options.active, position: this.center(origin) };
    const actors = this.options.actors.map((actor) => actor === this.options.active ? active : actor);
    const baseScore = scoreShotLanding(preview, weapon, active, actors, { ...this.options.scoreOptions, retreatPoint: active.position });
    return baseScore;
  }

  private center(position: Vec2): Vec2 {
    return { x: position.x + this.options.active.localUp.x * 20, y: position.y + this.options.active.localUp.y * 20 };
  }

  private toPlan(): PlagaPlan {
    const selected = this.best;
    if (!selected || selected.score <= 0) return { angle: 0, chargeRatio: 0, weaponId: 'skip', fuseMs: 3000, bounce: 'low', skip: true };
    const angleError = (this.options.random() * 2 - 1) * aimErrors[this.options.level] * Math.PI / 180;
    const powerError = (this.options.random() * 2 - 1) * powerErrors[this.options.level];
    const powerRatio = Math.max(0, Math.min(1, selected.powerRatio + powerError));
    const tangent = { x: -this.options.active.localUp.y, y: this.options.active.localUp.x };
    const retreatOrigin = this.center(selected.origin);
    const retreatSide = selected.landing ? (selected.landing.x - retreatOrigin.x) * tangent.x + (selected.landing.y - retreatOrigin.y) * tangent.y : 0;
    return {
      angle: selected.weapon.aimMode === 'arc' ? clamp(selected.angle + angleError, -Math.PI / 2, Math.PI / 2) : wrap(selected.angle + angleError),
      chargeRatio: selected.weapon.kind === 'spray' ? 1 : selected.weapon.aimMode === 'point' ? 0 : powerRatio, weaponId: selected.weapon.id,
      fuseMs: selected.fuseMs, bounce: selected.bounce, chargeTimeMs: selected.weapon.chargeTimeMs,
      shotsPerTurn: selected.weapon.aimMode === 'point' ? selected.weapon.shotsPerTurn ?? 1 : 1,
      ...(selected.walk ? { walk: selected.walk } : {}),
      ...(selected.landing ? { retreat: retreatSide >= 0 ? -1 : 1, retreatTicks: Math.min(30, Math.ceil((selected.weapon.retreatMs ?? 300) * 60 / 1000)) } : {}),
      ...(selected.point ? { point: selected.point } : {}),
    };
  }
}

function distance(a: Vec2, b: Vec2): number { return Math.hypot(a.x - b.x, a.y - b.y); }
function clamp(value: number, min: number, max: number): number { return Math.max(min, Math.min(max, value)); }
function wrap(value: number): number { return Math.atan2(Math.sin(value), Math.cos(value)); }