// Every effect loses a turn at the active team's start-of-turn tick; poison cannot KO, burn can, wet extends poison once (max 4), douses existing burn or halves new burn, oil adds one burn damage, and chill halves walking speed.
export interface StatusEffect { hp: number; turns: number }
export interface StatusDuration { turns: number }
export interface Status {
  poison?: StatusEffect;
  burn?: StatusEffect;
  wet?: StatusDuration;
  oily?: StatusDuration;
  chilled?: StatusDuration;
  poisonWetExtended?: boolean;
  oilIgnited?: boolean;
  wetFire?: boolean;
}

export function applyPoison(status: Status, hp: number, turns: number): void {
  if (!status.poison) delete status.poisonWetExtended;
  status.poison = { hp, turns };
}

export function applyBurn(status: Status, hp: number, turns: number): void {
  const burn = { hp, turns };
  if (status.oily) {
    burn.hp++;
    delete status.oily;
    status.oilIgnited = true;
  }
  if (status.wet) {
    burn.hp = Math.max(1, Math.ceil(burn.hp / 2));
    delete status.wet;
    status.wetFire = true;
  }
  status.burn = burn;
}

export function applyWet(status: Status, turns: number): void {
  status.wet = { turns: Math.max(status.wet?.turns ?? 0, turns) };
}

export function applyOil(status: Status, turns: number): void {
  status.oily = { turns: Math.max(status.oily?.turns ?? 0, turns) };
}

export function applyChill(status: Status, turns: number): void {
  status.chilled = { turns: Math.max(status.chilled?.turns ?? 0, turns) };
}

export function tickStatus(status: Status, hp: number, damagePct = 100): number {
  delete status.oilIgnited;
  delete status.wetFire;
  if (status.poison && status.wet && !status.poisonWetExtended) {
    status.poison.turns = Math.min(status.poison.turns + 1, 4);
    status.poisonWetExtended = true;
  }
  if (status.burn && status.oily) {
    status.burn.hp++;
    delete status.oily;
    status.oilIgnited = true;
  }
  if (status.burn && status.wet) {
    status.wetFire = true;
    delete status.burn;
    delete status.wet;
  }
  if (status.poison) {
    hp = Math.max(1, hp - Math.round(status.poison.hp * damagePct / 100));
    if (--status.poison.turns <= 0) delete status.poison;
  }
  if (status.burn) {
    hp = Math.max(0, hp - Math.round(status.burn.hp * damagePct / 100));
    if (--status.burn.turns <= 0) delete status.burn;
  }
  for (const effect of [status.wet, status.oily, status.chilled]) {
    if (effect && --effect.turns <= 0) {
      if (effect === status.wet) delete status.wet;
      else if (effect === status.oily) delete status.oily;
      else delete status.chilled;
    }
  }
  if (!status.poison) delete status.poisonWetExtended;
  return hp;
}