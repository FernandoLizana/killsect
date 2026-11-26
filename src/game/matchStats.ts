import type { Vec2 } from '../weapons/types';

export interface MatchShotStat {
  key: string;
  insectId: string;
  weaponId: string;
  origin: Vec2;
  hit: boolean;
}

export interface InsectMatchStats {
  insectId: string;
  kills: number;
  deaths: number;
  selfDamage: number;
  damageDealt: number;
  damageTaken: number;
  shotsFired: number;
  hits: number;
  accuracy: number;
  longestHit: number;
  biggestHit: number;
  cratesPicked: number;
  drownings: number;
  fallsOutOfWorld: number;
  turnsSurvived: number;
  weaponShots: Record<string, number>;
  favouriteWeapon: string;
  lastDamageSource?: { team: number; insectId?: string; shotKey?: string };
  statusShotKey?: string;
  statusActorId?: string;
}

export interface TeamMatchStats {
  kills: number;
  deaths: number;
  selfDamage: number;
  damageDealt: number;
  damageTaken: number;
  shotsFired: number;
  hits: number;
  accuracy: number;
  longestHit: number;
  biggestHit: number;
  cratesPicked: number;
  drownings: number;
  fallsOutOfWorld: number;
  turnsSurvived: number;
  weaponShots: Record<string, number>;
  weaponDamage: Record<string, number>;
  favouriteWeapon: string;
  insects: Record<string, InsectMatchStats>;
  timeline: number[];
  killMarkers: { turn: number; killerId: string; victimTeam: number }[];
  shots: Record<string, MatchShotStat>;
  projectileShots: Record<string, string>;
  objectShots: Record<string, string>;
}

export function createMatchStats(teamCount: number, previous: Partial<TeamMatchStats>[] = []): TeamMatchStats[] {
  return Array.from({ length: teamCount }, (_, index) => {
    const saved = previous[index];
    return {
      kills: saved?.kills ?? 0,
      deaths: saved?.deaths ?? 0,
      selfDamage: saved?.selfDamage ?? 0,
      damageDealt: saved?.damageDealt ?? 0,
      damageTaken: saved?.damageTaken ?? 0,
      shotsFired: saved?.shotsFired ?? 0,
      hits: saved?.hits ?? 0,
      accuracy: saved?.accuracy ?? 0,
      longestHit: saved?.longestHit ?? 0,
      biggestHit: saved?.biggestHit ?? 0,
      cratesPicked: saved?.cratesPicked ?? 0,
      drownings: saved?.drownings ?? 0,
      fallsOutOfWorld: saved?.fallsOutOfWorld ?? 0,
      turnsSurvived: saved?.turnsSurvived ?? 0,
      weaponShots: { ...saved?.weaponShots },
      weaponDamage: { ...saved?.weaponDamage },
      favouriteWeapon: saved?.favouriteWeapon ?? '',
      insects: { ...saved?.insects },
      timeline: [...(saved?.timeline ?? [])].slice(-200),
      killMarkers: [...(saved?.killMarkers ?? [])].slice(-200),
      shots: { ...saved?.shots },
      projectileShots: { ...saved?.projectileShots },
      objectShots: { ...saved?.objectShots },
    };
  });
}

export function insectMatchStats(team: TeamMatchStats, insectId: string): InsectMatchStats {
  return team.insects[insectId] ??= {
    insectId,
    kills: 0,
    deaths: 0,
    selfDamage: 0,
    damageDealt: 0,
    damageTaken: 0,
    shotsFired: 0,
    hits: 0,
    accuracy: 0,
    longestHit: 0,
    biggestHit: 0,
    cratesPicked: 0,
    drownings: 0,
    fallsOutOfWorld: 0,
    turnsSurvived: 0,
    weaponShots: {},
    favouriteWeapon: '',
  };
}

export function registerMatchShot(team: TeamMatchStats, insectId: string, weaponId: string, key: string, origin: Vec2): void {
  const insect = insectMatchStats(team, insectId);
  team.shots[key] = { key, insectId, weaponId, origin: { ...origin }, hit: false };
  insect.shotsFired++;
  insect.weaponShots[weaponId] = (insect.weaponShots[weaponId] ?? 0) + 1;
  if ((insect.weaponShots[weaponId] ?? 0) > (insect.weaponShots[insect.favouriteWeapon] ?? 0)) insect.favouriteWeapon = weaponId;
  team.shotsFired++;
  team.weaponShots[weaponId] = (team.weaponShots[weaponId] ?? 0) + 1;
  if ((team.weaponShots[weaponId] ?? 0) > (team.weaponShots[team.favouriteWeapon] ?? 0)) team.favouriteWeapon = weaponId;
  insect.accuracy = insect.shotsFired ? insect.hits / insect.shotsFired : 0;
  team.accuracy = team.shotsFired ? team.hits / team.shotsFired : 0;
}

export function recordMatchDamage(
  teams: TeamMatchStats[], targetTeam: number, targetId: string, amount: number,
  sourceTeam: number, sourceId: string | undefined, shotKey: string | undefined, targetPosition: Vec2,
): void {
  if (amount <= 0 || !teams[targetTeam]) return;
  const target = insectMatchStats(teams[targetTeam]!, targetId);
  target.damageTaken += amount;
  teams[targetTeam]!.damageTaken += amount;
  if (sourceId === targetId) {
    target.selfDamage += amount;
    teams[targetTeam]!.selfDamage += amount;
  }
  if (sourceTeam < 0 || sourceTeam === targetTeam || !teams[sourceTeam]) return;
  const sourceTeamStats = teams[sourceTeam]!;
  const sourceInsect = sourceId ? insectMatchStats(sourceTeamStats, sourceId) : undefined;
  sourceTeamStats.damageDealt += amount;
  if (sourceInsect) sourceInsect.damageDealt += amount;
  sourceTeamStats.biggestHit = Math.max(sourceTeamStats.biggestHit, amount);
  if (sourceInsect) sourceInsect.biggestHit = Math.max(sourceInsect.biggestHit, amount);
  const shot = shotKey ? sourceTeamStats.shots[shotKey] : undefined;
  if (!shot) return;
  sourceTeamStats.weaponDamage[shot.weaponId] = (sourceTeamStats.weaponDamage[shot.weaponId] ?? 0) + amount;
  const distance = Math.hypot(targetPosition.x - shot.origin.x, targetPosition.y - shot.origin.y);
  sourceTeamStats.longestHit = Math.max(sourceTeamStats.longestHit, distance);
  if (sourceInsect) sourceInsect.longestHit = Math.max(sourceInsect.longestHit, distance);
  if (!shot.hit) {
    shot.hit = true;
    sourceTeamStats.hits++;
    if (sourceInsect) {
      sourceInsect.hits++;
      sourceInsect.accuracy = sourceInsect.shotsFired ? sourceInsect.hits / sourceInsect.shotsFired : 0;
    }
    sourceTeamStats.accuracy = sourceTeamStats.shotsFired ? sourceTeamStats.hits / sourceTeamStats.shotsFired : 0;
  }
}

export function recordMatchKill(teams: TeamMatchStats[], victimTeam: number, victimId: string, sourceTeam: number, sourceId?: string): void {
  if (!teams[victimTeam]) return;
  const victim = insectMatchStats(teams[victimTeam]!, victimId);
  victim.deaths++;
  teams[victimTeam]!.deaths++;
  if (sourceTeam < 0 || sourceTeam === victimTeam || !teams[sourceTeam]) return;
  const killer = sourceId ? insectMatchStats(teams[sourceTeam]!, sourceId) : undefined;
  teams[sourceTeam]!.kills++;
  if (killer) killer.kills++;
  teams[sourceTeam]!.killMarkers.push({ turn: teams[sourceTeam]!.timeline.length, killerId: sourceId ?? '', victimTeam });
}

export function recordMatchTurn(teams: TeamMatchStats[], totals: number[]): void {
  for (let index = 0; index < teams.length; index++) {
    const team = teams[index]!;
    if (team.timeline.length >= 200) {
      team.timeline.shift();
      team.killMarkers.forEach((marker) => { marker.turn--; });
      team.killMarkers = team.killMarkers.filter((marker) => marker.turn >= 0);
    }
    team.timeline.push(totals[index] ?? 0);
  }
}