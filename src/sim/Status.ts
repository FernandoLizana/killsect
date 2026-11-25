export interface StatusEffect { hp: number; turns: number }
export interface Status { poison?: StatusEffect; burn?: StatusEffect }

export function tickStatus(status: Status, hp: number, damagePct = 100): number {
  if (status.poison) {
    hp = Math.max(1, hp - Math.round(status.poison.hp * damagePct / 100));
    if (--status.poison.turns <= 0) delete status.poison;
  }
  if (status.burn) {
    hp = Math.max(0, hp - Math.round(status.burn.hp * damagePct / 100));
    if (--status.burn.turns <= 0) delete status.burn;
  }
  return hp;
}