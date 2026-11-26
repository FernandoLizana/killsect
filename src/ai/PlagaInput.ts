import type { InputProvider } from '../game/InputSource';
import type { InputState } from '../game/TurnAction';

export interface PlagaPlan {
  angle: number;
  chargeRatio: number;
  weaponId: string;
  fuseMs: number;
  bounce: 'low' | 'high';
  chargeTimeMs?: number;
  skip?: boolean;
  point?: { x: number; y: number };
  walk?: number;
  retreat?: number;
  retreatTicks?: number;
  shotsPerTurn?: number;
}
export interface PlagaPlanProgress { done: boolean; plan: PlagaPlan | null }

type Phase = 'plan' | 'walk' | 'aim' | 'pick' | 'charge' | 'wait' | 'release' | 'retreat' | 'done';

export class PlagaInput implements InputProvider {
  private phase: Phase = 'plan';
  private plan: PlagaPlan | null = null;
  private chargeTicks = 0;
  private ticksCharged = 0;
  private choicesPending = false;
  private walkTicks = 0;
  private retreatTicks = 0;
  private shotsRemaining = 1;

  constructor(
    private readonly advancePlan: () => PlagaPlanProgress,
    private readonly chargeTimeMs: number,
    private readonly replan: () => void = () => {},
    private readonly currentAngle: () => number = () => 0,
    private readonly remainingMs: () => number = () => Infinity,
    private readonly canShootAgain: () => boolean = () => true,
  ) {}

  get thinking(): boolean { return this.phase === 'plan'; }
  get selectedPlan(): PlagaPlan | null { return this.plan; }
  takeChoices(): PlagaPlan | null {
    if (!this.choicesPending || !this.plan) return null;
    this.choicesPending = false;
    return this.plan;
  }

  read(): InputState {
    if (this.phase === 'plan') {
      const progress = this.advancePlan();
      if (!progress.done) return this.idle();
      this.plan = progress.plan;
      if (!this.plan) return this.idle();
      this.shotsRemaining = Math.max(1, this.plan.shotsPerTurn ?? 1);
      if (this.plan.walk) {
        this.walkTicks = Math.max(1, Math.ceil(Math.abs(this.plan.walk) / (220 / 60)));
        this.phase = 'walk';
        return this.idle();
      }
      if (this.plan.skip) {
        this.phase = 'pick';
        this.choicesPending = true;
        return this.idle();
      }
      this.chargeTicks = Math.max(1, Math.ceil((this.plan.chargeTimeMs ?? this.chargeTimeMs) * this.plan.chargeRatio / (1000 / 60)));
      this.phase = 'aim';
      this.choicesPending = true;
      return this.idle();
    }
    if (!this.plan) return this.idle();
    if (this.phase === 'walk') {
      this.walkTicks--;
      if (this.walkTicks <= 0) { this.plan = null; this.phase = 'plan'; this.replan(); return this.idle(); }
      return { ...this.idle(), walk: Math.sign(this.plan.walk ?? 0) };
    }
    if (this.phase === 'aim') {
      const difference = Math.atan2(Math.sin(this.plan.angle - this.currentAngle()), Math.cos(this.plan.angle - this.currentAngle()));
      if (Math.abs(difference) <= 0.008 || this.remainingMs() < 1200) this.phase = 'pick';
      else return { ...this.idle(), aim: Math.sign(difference), precise: Math.abs(difference) < 0.08 };
      return this.idle();
    }
    if (this.phase === 'pick') {
      if (this.plan.skip) { this.phase = 'done'; return { ...this.idle(), confirmSkip: true }; }
      this.phase = 'charge';
      return this.idle();
    }
    if (this.phase === 'wait') {
      if (this.canShootAgain()) { this.phase = 'charge'; this.ticksCharged = 0; }
      return this.idle();
    }
    if (this.phase === 'charge') {
      this.ticksCharged++;
      if (this.ticksCharged > this.chargeTicks) this.phase = 'release';
      return { ...this.idle(), charge: this.phase !== 'release', ...(this.plan.point ? { point: this.plan.point } : {}) };
    }
    if (this.phase === 'release') {
      if (this.shotsRemaining > 1) {
        this.shotsRemaining--; this.ticksCharged = 0; this.phase = 'wait';
        return this.idle();
      }
      this.retreatTicks = this.plan.retreatTicks ?? 0;
      this.phase = this.retreatTicks > 0 ? 'retreat' : 'done';
      return this.idle();
    }
    if (this.phase === 'retreat') {
      this.retreatTicks--;
      if (this.retreatTicks <= 0) { this.phase = 'done'; return this.idle(); }
      return { ...this.idle(), walk: this.plan.retreat ?? 0 };
    }
    this.phase = 'done';
    return this.idle();
  }

  private idle(): InputState { return { walk: 0, jump: false, aim: 0, charge: false, backflip: false, precise: false }; }
}