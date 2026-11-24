import type { MatchConfig } from '../config/matchConfig';
import type { TurnManager } from './TurnManager';
import type { InsectActor } from './Insect';

export type FlowEvent = { type: 'turn' } | { type: 'round'; winner: number } | { type: 'match'; winner: number };

export class MatchFlow {
  turnMs = 0;
  shotMs = -1;
  settledMs = 0;
  endWaitMs = 0;

  constructor(
    private readonly match: MatchConfig,
    private readonly actors: InsectActor[],
    private readonly turns: TurnManager,
    public round: number,
    public scores: number[],
    public matchMs: number,
  ) {}

  advance(elapsed: number): void {
    this.matchMs += elapsed;
    this.turnMs += elapsed;
    if (this.shotMs >= 0) this.shotMs += elapsed;
  }

  recordShot(): void { this.shotMs = 0; this.settledMs = 0; this.endWaitMs = 0; }

  skip(): FlowEvent {
    if (this.match.matchTimeSec && this.matchMs >= this.match.matchTimeSec * 1000) return { type: 'match', winner: this.hpWinner() };
    this.turns.next();
    this.turnMs = 0; this.shotMs = -1; this.settledMs = 0; this.endWaitMs = 0;
    return { type: 'turn' };
  }

  evaluate(active: InsectActor, projectileCount: number, elapsed: number): FlowEvent | null {
    const aliveTeams = this.match.teams.map((_team, i) => this.actors.some((actor) => actor.team === i && actor.hp > 0));
    const allSettled = projectileCount === 0 && this.actors.every((actor) => actor.hp <= 0 || actor.grounded);
    if (aliveTeams.filter(Boolean).length <= 1 && allSettled) return { type: 'round', winner: aliveTeams.indexOf(true) };

    const endRequested = active.hp <= 0 || this.shotMs >= 0 || this.turnMs >= this.match.turnTimeSec * 1000;
    const retreatElapsed = this.shotMs >= 3000 || active.hp <= 0;
    const canEndSettledTurn = this.shotMs >= 0 ? retreatElapsed : active.hp <= 0 || this.turnMs >= this.match.turnTimeSec * 1000;
    if (endRequested) this.endWaitMs += elapsed;
    else this.endWaitMs = 0;
    if (endRequested && canEndSettledTurn && allSettled) this.settledMs += elapsed;
    else this.settledMs = 0;
    if (this.settledMs < 1000 && !(endRequested && this.endWaitMs >= 5000 && projectileCount === 0)) return null;

    if (this.match.matchTimeSec && this.matchMs >= this.match.matchTimeSec * 1000 && allSettled) {
      return { type: 'match', winner: this.hpWinner() };
    }
    this.turns.next();
    this.turnMs = 0; this.shotMs = -1; this.settledMs = 0; this.endWaitMs = 0;
    return { type: 'turn' };
  }

  completeRound(winner: number): FlowEvent {
    if (winner >= 0) this.scores[winner]++;
    if (winner >= 0 && this.scores[winner] >= this.match.winsRequired) return { type: 'match', winner };
    if (this.match.matchTimeSec && this.matchMs >= this.match.matchTimeSec * 1000) return { type: 'match', winner: this.hpWinner() };
    this.round++;
    return { type: 'round', winner };
  }

  private hpWinner(): number {
    const totals = this.match.teams.map((_team, i) => this.actors
      .filter((actor) => actor.team === i)
      .reduce((sum, actor) => sum + Math.max(0, actor.hp), 0));
    return totals[0] === totals[1] ? -1 : totals[0] > totals[1] ? 0 : 1;
  }
}