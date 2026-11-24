import type { MatchConfig } from '../config/matchConfig';
import type { TurnManager } from './TurnManager';
import type { InsectActor } from './Insect';

export type FlowEvent = { type: 'turn' } | { type: 'repeat' } | { type: 'round'; winner: number } | { type: 'match'; winner: number };

export class MatchFlow {
  turnMs = 0;
  shotMs = -1;
  settledMs = 0;
  endWaitMs = 0;
  roundMs: number;
  killRepeatAvailable = false;
  killRepeatSpent = false;
  repeatShotActive = false;

  constructor(
    private readonly match: MatchConfig,
    private readonly actors: InsectActor[],
    private readonly turns: TurnManager,
    public round: number,
    public scores: number[],
    public matchMs: number,
    roundMs = 0,
  ) { this.roundMs = roundMs; }

  advance(elapsed: number): void {
    this.matchMs += elapsed;
    this.roundMs += elapsed;
    this.turnMs += elapsed;
    if (this.shotMs >= 0) this.shotMs += elapsed;
  }

  recordShot(): void { this.shotMs = 0; this.settledMs = 0; this.endWaitMs = 0; }

  skip(): FlowEvent {
    this.turns.next();
    this.resetTurn();
    return { type: 'turn' };
  }

  recordKill(): void { if (this.match.scheme.killRepeat && !this.killRepeatSpent) this.killRepeatAvailable = true; }

  evaluate(active: InsectActor, projectileCount: number, elapsed: number): FlowEvent | null {
    const aliveTeams = this.match.teams.map((_team, i) => this.actors.some((actor) => actor.team === i && actor.hp > 0));
    const allSettled = projectileCount === 0 && this.actors.every((actor) => actor.hp <= 0 || actor.grounded);
    if (aliveTeams.filter(Boolean).length <= 1 && allSettled) return { type: 'round', winner: aliveTeams.indexOf(true) };

    const endRequested = active.hp <= 0 || this.shotMs >= 0 || this.turnMs >= this.match.turnTimeSec * 1000;
    const retreatElapsed = this.shotMs >= this.match.scheme.retreatTimeSec * 1000 || active.hp <= 0;
    const canEndSettledTurn = this.shotMs >= 0 ? retreatElapsed : active.hp <= 0 || this.turnMs >= this.match.turnTimeSec * 1000;
    if (endRequested) this.endWaitMs += elapsed;
    else this.endWaitMs = 0;
    if (endRequested && canEndSettledTurn && allSettled) this.settledMs += elapsed;
    else this.settledMs = 0;
    if (this.settledMs < 1000 && !(endRequested && this.endWaitMs >= 5000 && projectileCount === 0)) return null;

    if (this.killRepeatAvailable && !this.killRepeatSpent && active.hp > 0) {
      this.killRepeatAvailable = false; this.killRepeatSpent = true; this.repeatShotActive = true;
      this.turnMs = 0; this.shotMs = -1; this.settledMs = 0; this.endWaitMs = 0;
      return { type: 'repeat' };
    }
    this.turns.next();
    this.resetTurn();
    return { type: 'turn' };
  }

  completeRound(winner: number): FlowEvent {
    if (winner >= 0) this.scores[winner]++;
    if (winner >= 0 && this.scores[winner] >= this.match.winsRequired) return { type: 'match', winner };
    this.round++;
    this.roundMs = 0;
    return { type: 'round', winner };
  }

  private resetTurn(): void {
    this.turnMs = 0; this.shotMs = -1; this.settledMs = 0; this.endWaitMs = 0;
    this.killRepeatAvailable = false; this.killRepeatSpent = false; this.repeatShotActive = false;
  }

}