export interface TurnActor { team: number; hp: number; waitingToRespawn?: boolean }
export interface TurnManagerSnapshot { team: number; indices: number[]; active: number }

export class TurnManager {
  private team = 0;
  private indices: number[];
  private readonly teamCount: number;
  active = -1;

  constructor(private actors: TurnActor[], startingTeam = 0) {
    this.teamCount = Math.max(2, ...actors.map((actor) => actor.team + 1));
    this.indices = Array(this.teamCount).fill(-1);
    this.select(startingTeam % this.teamCount);
  }

  private select(team: number): boolean {
    const members = this.actors.map((actor, index) => ({ actor, index })).filter(({ actor }) => actor.team === team);
    if (!members.length) return false;
    for (let offset = 1; offset <= members.length; offset++) {
      const memberIndex = (this.indices[team]! + offset) % members.length;
      if (members[memberIndex]!.actor.hp > 0 || members[memberIndex]!.actor.waitingToRespawn) {
        this.indices[team] = memberIndex; this.team = team; this.active = members[memberIndex]!.index; return true;
      }
    }
    return false;
  }

  next(): void {
    for (let offset = 1; offset <= this.teamCount; offset++) {
      if (this.select((this.team + offset) % this.teamCount)) return;
    }
    this.select(this.team);
  }

  snapshot(): TurnManagerSnapshot { return { team: this.team, indices: [...this.indices], active: this.active }; }

  restore(snapshot: TurnManagerSnapshot): void {
    this.team = ((snapshot.team % this.teamCount) + this.teamCount) % this.teamCount;
    this.indices = Array.from({ length: this.teamCount }, (_value, index) => snapshot.indices[index] ?? -1);
    this.active = snapshot.active;
  }
}