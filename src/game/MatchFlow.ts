import type { MatchConfig } from '../config/matchConfig';
import type { TurnManager } from './TurnManager';
import type { InsectActor } from './Insect';

export type FlowEvent = { type: 'turn' } | { type: 'repeat' } | { type: 'round'; winner: number } | { type: 'match'; winner: number };
export interface RespawnRequest { actorId: string; team: number; dueAction: number }
export interface MatchModeSnapshot {
  kills: number[];
  respawnQueue: RespawnRequest[];
  eliminatedTeams: boolean[];
  deathmatchWinner: number | null;
  deathmatchSuddenDeath: boolean;
}

export class MatchFlow {
  turnMs = 0;
  shotMs = -1;
  settledMs = 0;
  endWaitMs = 0;
  roundMs: number;
  killRepeatAvailable = false;
  killRepeatSpent = false;
  repeatShotActive = false;
  readonly kills: number[];
  readonly respawnQueue: RespawnRequest[] = [];
  readonly eliminatedTeams: boolean[];
  deathmatchWinner: number | null = null;
  deathmatchSuddenDeath = false;

  constructor(
    private readonly match: MatchConfig,
    private readonly actors: InsectActor[],
    private readonly turns: TurnManager,
    public round: number,
    public scores: number[],
    public matchMs: number,
    roundMs = 0,
  ) {
    this.roundMs = roundMs;
    this.kills = match.teams.map(() => 0);
    this.eliminatedTeams = match.teams.map(() => false);
  }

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

  recordDeath(actorId: string, team: number, sourceTeam: number, actionIndex: number): void {
    if (this.match.mode !== 'deathmatch') return;
    const creditedTeam = sourceTeam >= 0 && sourceTeam < this.kills.length && sourceTeam !== team ? sourceTeam : -1;
    if (creditedTeam >= 0) this.kills[creditedTeam] = (this.kills[creditedTeam] ?? 0) + 1;
    else this.kills[team] = Math.max(0, (this.kills[team] ?? 0) - 1);
    if (this.deathmatchWinner === null && creditedTeam >= 0 && this.kills[creditedTeam]! >= this.match.killTarget) this.deathmatchWinner = creditedTeam;
    if (this.deathmatchWinner === null && this.deathmatchSuddenDeath && creditedTeam >= 0) this.deathmatchWinner = creditedTeam;
    if (!this.respawnQueue.some((item) => item.actorId === actorId)) this.respawnQueue.push({ actorId, team, dueAction: actionIndex + 1 });
    this.eliminatedTeams[team] = false;
  }

  isWaitingToRespawn(actorId: string): boolean { return this.respawnQueue.some((item) => item.actorId === actorId); }

  takeRespawns(team: number, actionIndex: number): string[] {
    const due = this.respawnQueue.filter((item) => item.team === team && item.dueAction <= actionIndex);
    if (!due.length) return [];
    const dueIds = new Set(due.map((item) => item.actorId));
    for (let index = this.respawnQueue.length - 1; index >= 0; index--) {
      if (dueIds.has(this.respawnQueue[index]!.actorId)) this.respawnQueue.splice(index, 1);
    }
    return due.map((item) => item.actorId);
  }

  modeSnapshot(): MatchModeSnapshot {
    return { kills: [...this.kills], respawnQueue: structuredClone(this.respawnQueue), eliminatedTeams: [...this.eliminatedTeams], deathmatchWinner: this.deathmatchWinner, deathmatchSuddenDeath: this.deathmatchSuddenDeath };
  }

  restoreModeSnapshot(snapshot: Partial<MatchModeSnapshot> | undefined): void {
    if (!snapshot) return;
    this.kills.splice(0, this.kills.length, ...this.match.teams.map((_team, index) => snapshot.kills?.[index] ?? 0));
    this.respawnQueue.splice(0, this.respawnQueue.length, ...structuredClone(snapshot.respawnQueue ?? []));
    this.eliminatedTeams.splice(0, this.eliminatedTeams.length, ...this.match.teams.map((_team, index) => snapshot.eliminatedTeams?.[index] ?? false));
    this.deathmatchWinner = snapshot.deathmatchWinner ?? null;
    this.deathmatchSuddenDeath = snapshot.deathmatchSuddenDeath ?? false;
  }

  evaluate(active: InsectActor, projectileCount: number, elapsed: number): FlowEvent | null {
    const aliveTeams = this.match.teams.map((_team, i) => this.actors.some((actor) => actor.team === i && actor.hp > 0));
    const allSettled = projectileCount === 0 && this.actors.every((actor) => actor.hp <= 0 || actor.grounded);
    aliveTeams.forEach((alive, index) => {
      this.eliminatedTeams[index] = !alive && !this.respawnQueue.some((item) => item.team === index);
    });
    if (this.match.mode === 'deathmatch') {
      if (this.deathmatchWinner !== null && allSettled) return { type: 'match', winner: this.deathmatchWinner };
      if (!this.deathmatchSuddenDeath && this.roundMs >= this.match.matchTimeSec * 1000 && allSettled) {
        const maximum = Math.max(...this.kills);
        const leaders = this.kills.flatMap((kills, index) => kills === maximum ? [index] : []);
        if (leaders.length === 1) {
          this.deathmatchWinner = leaders[0]!;
          return { type: 'match', winner: this.deathmatchWinner };
        }
        this.deathmatchSuddenDeath = true;
      }
    } else if (aliveTeams.filter(Boolean).length <= 1 && allSettled) return { type: 'round', winner: aliveTeams.indexOf(true) };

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