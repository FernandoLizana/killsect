export interface TurnActor { team: number; hp: number }
export interface TurnManagerSnapshot { team: number; indices: number[]; active: number }

export class TurnManager {
  private team = 0;
  private indices = [-1, -1];
  active = -1;

  constructor(private actors: TurnActor[], startingTeam = 0) { this.select(startingTeam); }

  private select(team: number): boolean {
    const members = this.actors.map((actor, index) => ({ actor, index })).filter(({ actor }) => actor.team === team);
    for (let offset = 1; offset <= members.length; offset++) {
      const index = (this.indices[team] + offset) % members.length;
      if (members[index].actor.hp > 0) {
        this.indices[team] = index; this.team = team; this.active = members[index].index; return true;
      }
    }
    return false;
  }

  next(): void { if (!this.select(1 - this.team)) this.select(this.team); }

  snapshot(): TurnManagerSnapshot { return { team: this.team, indices: [...this.indices], active: this.active }; }

  restore(snapshot: TurnManagerSnapshot): void {
    this.team = snapshot.team;
    this.indices = [...snapshot.indices];
    this.active = snapshot.active;
  }
}