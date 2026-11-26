import { t, type TextKey } from '../i18n';
import { viewRandom } from '../fx/viewRandom';

export type NemesisTauntEvent = 'start' | 'rivalHits' | 'playerHits' | 'rivalDies' | 'rivalWins' | 'rivalLoses';

const taunts: Record<NemesisTauntEvent, readonly [TextKey, TextKey, TextKey, TextKey, TextKey, TextKey]> = {
  start: ['nemesisTauntStart1', 'nemesisTauntStart2', 'nemesisTauntStart3', 'nemesisTauntStart4', 'nemesisTauntStart5', 'nemesisTauntStart6'],
  rivalHits: ['nemesisTauntRivalHits1', 'nemesisTauntRivalHits2', 'nemesisTauntRivalHits3', 'nemesisTauntRivalHits4', 'nemesisTauntRivalHits5', 'nemesisTauntRivalHits6'],
  playerHits: ['nemesisTauntPlayerHits1', 'nemesisTauntPlayerHits2', 'nemesisTauntPlayerHits3', 'nemesisTauntPlayerHits4', 'nemesisTauntPlayerHits5', 'nemesisTauntPlayerHits6'],
  rivalDies: ['nemesisTauntRivalDies1', 'nemesisTauntRivalDies2', 'nemesisTauntRivalDies3', 'nemesisTauntRivalDies4', 'nemesisTauntRivalDies5', 'nemesisTauntRivalDies6'],
  rivalWins: ['nemesisTauntRivalWins1', 'nemesisTauntRivalWins2', 'nemesisTauntRivalWins3', 'nemesisTauntRivalWins4', 'nemesisTauntRivalWins5', 'nemesisTauntRivalWins6'],
  rivalLoses: ['nemesisTauntRivalLoses1', 'nemesisTauntRivalLoses2', 'nemesisTauntRivalLoses3', 'nemesisTauntRivalLoses4', 'nemesisTauntRivalLoses5', 'nemesisTauntRivalLoses6'],
};

export function selectNemesisTaunt(event: NemesisTauntEvent): string {
  const choices = taunts[event];
  return t(choices[Math.floor(viewRandom() * choices.length)]!);
}