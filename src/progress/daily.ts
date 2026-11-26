import type { MatchConfig } from '../config/matchConfig';
import type { TurnAction } from '../game/TurnAction';
import type { TeamMatchStats } from '../game/matchStats';
import { getLevelDef } from '../levels/registry';
import type { TextKey } from '../i18n';
import { localDateString } from './progress';

export interface DailyChallenge { id: string; labelKey: TextKey; reward: 20 }
export interface DailyChallengeContext {
  match: MatchConfig;
  matchStats: readonly TeamMatchStats[];
  actions: readonly TurnAction[];
  localTeam: number;
  winner: number;
  levelId: string;
}
interface ChallengeDefinition extends DailyChallenge { complete: (context: DailyChallengeContext) => boolean }

const grenades = new Set(['gall_grenade', 'egg_sac', 'blast_cocoon']);
const definitions: readonly ChallengeDefinition[] = [
  { id: 'win-grenades', labelKey: 'dailyWinGrenades', reward: 20, complete: (context) => {
    const shots = context.actions.filter((action) => action.team === context.localTeam && (action.fire !== null || Boolean(action.shots?.length)));
    return context.winner === context.localTeam && shots.length > 0 && shots.every((action) => grenades.has(action.weaponId));
  } },
  { id: 'backflip-kill', labelKey: 'dailyBackflipKill', reward: 20, complete: (context) => {
    const stats = context.matchStats[context.localTeam];
    return Boolean(stats?.killMarkers.some((marker) => context.actions.some((action) => action.team === context.localTeam && action.turn === marker.turn &&
      action.moves.some((move) => move.input.backflip === true))));
  } },
  { id: 'plaga-soldado', labelKey: 'dailyPlagaSoldado', reward: 20, complete: (context) => context.winner === context.localTeam &&
    context.match.teams.some((team, index) => index !== context.localTeam && team.controller === 'cpu' && team.cpuLevel === 'soldado') },
  { id: 'flat-world', labelKey: 'dailyFlatWorld', reward: 20, complete: (context) => context.winner === context.localTeam && getLevelDef(context.levelId).gravity?.kind === 'flat' },
  { id: 'hit-900', labelKey: 'dailyHit900', reward: 20, complete: (context) => (context.matchStats[context.localTeam]?.longestHit ?? 0) > 900 },
  { id: 'no-damage', labelKey: 'dailyNoDamage', reward: 20, complete: (context) => context.winner === context.localTeam && (context.matchStats[context.localTeam]?.damageTaken ?? 0) === 0 },
  { id: 'carnicero', labelKey: 'dailyCarnicero', reward: 20, complete: (context) => context.winner === context.localTeam && context.match.nemesis?.id === 'carnicero' },
  { id: 'melee-triple', labelKey: 'dailyMeleeTriple', reward: 20, complete: (context) => {
    const kills = context.matchStats[context.localTeam]?.killMarkers ?? [];
    return kills.filter((marker) => context.actions.some((action) => action.team === context.localTeam && action.turn === marker.turn && action.weaponId === 'hopper_kick')).length >= 3;
  } },
  { id: 'crate-haul', labelKey: 'dailyCrates', reward: 20, complete: (context) => (context.matchStats[context.localTeam]?.cratesPicked ?? 0) >= 3 },
  { id: 'two-kills', labelKey: 'dailyTwoKills', reward: 20, complete: (context) => (context.matchStats[context.localTeam]?.kills ?? 0) >= 2 },
  { id: 'weapon-variety', labelKey: 'dailyWeaponVariety', reward: 20, complete: (context) => {
    const weapons = new Set(context.actions
      .filter((action) => action.team === context.localTeam && (action.fire !== null || Boolean(action.shots?.length)))
      .map((action) => action.weaponId));
    return weapons.size >= 4;
  } },
  { id: 'three-hits', labelKey: 'dailyThreeHits', reward: 20, complete: (context) => (context.matchStats[context.localTeam]?.hits ?? 0) >= 3 },
];

function seededShuffle(date: string): ChallengeDefinition[] {
  let seed = 2166136261;
  for (let index = 0; index < date.length; index++) seed = Math.imul(seed ^ date.charCodeAt(index), 16777619);
  const random = (): number => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const shuffled = [...definitions];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swap]] = [shuffled[swap]!, shuffled[index]!];
  }
  return shuffled;
}

export function getDailyChallenges(date = localDateString()): DailyChallenge[] {
  return seededShuffle(date).slice(0, 3).map(({ id, labelKey, reward }) => ({ id, labelKey, reward }));
}

export function completedDailyChallenges(challenges: readonly DailyChallenge[], context: DailyChallengeContext): string[] {
  return challenges.flatMap((challenge) => {
    const definition = definitions.find((item) => item.id === challenge.id);
    return definition?.complete(context) ? [challenge.id] : [];
  });
}