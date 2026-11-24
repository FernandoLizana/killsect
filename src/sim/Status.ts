export interface StatusEffect { hp: number; turns: number }
export interface Status { poison?: StatusEffect; burn?: StatusEffect }

export function tickStatus(status: Status, hp: number): number {
  if (status.poison) {
    hp = Math.max(1, hp - status.poison.hp);
    if (--status.poison.turns <= 0) delete status.poison;
  }
  if (status.burn) {
    hp = Math.max(0, hp - status.burn.hp);
    if (--status.burn.turns <= 0) delete status.burn;
  }
  return hp;
}