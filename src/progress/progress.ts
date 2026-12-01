import { loadNemesisMemory, saveNemesisMemory } from '../nemesis/nemesis';
import type { TextKey } from '../i18n';

export const PROGRESS_KEY = 'killsect.progress';

export type RankId = 'larva' | 'pupa' | 'worker' | 'soldier' | 'queen';
export interface ProgressDaily { date: string; done: string[] }
export interface PlayerProgress { v: 1; nectar: number; total: number; rank: RankId; unlocked: string[]; daily: ProgressDaily }
export interface ProgressReadResult { progress: PlayerProgress; available: boolean }
export type NectarReason = 'finished' | 'win' | 'kills' | 'awards' | 'nemesis' | 'daily';
export interface NectarLine { reason: NectarReason; amount: number; count?: number }
export interface MatchProgressInput { finished: boolean; won: boolean; kills: number; awards: number; nemesisBeaten?: boolean; dailyDone?: string[] }
export interface MatchProgressResult { before: PlayerProgress; after: PlayerProgress; gained: number; lines: NectarLine[]; unlocked: string[]; rankUp: boolean; dailyCompleted: string[] }

export interface ProgressUnlock { id: string; labelKey: TextKey; icon: string; at: number }
export const PROGRESS_UNLOCKS: readonly ProgressUnlock[] = [
  { id: 'accessory-moss-cape', labelKey: 'unlockMossCape', icon: '🧣', at: 150 },
  { id: 'accessory-berry-cap', labelKey: 'unlockBerryCap', icon: '🍓', at: 350 },
  { id: 'accessory-crystal-crown', labelKey: 'unlockCrystalCrown', icon: '💎', at: 550 },
  { id: 'accessory-star-mantle', labelKey: 'unlockStarMantle', icon: '🌟', at: 750 },
  { id: 'emblem-cocoon', labelKey: 'unlockCocoonEmblem', icon: '🥚', at: 950 },
  { id: 'emblem-firefly', labelKey: 'unlockFireflyEmblem', icon: '✨', at: 1150 },
  { id: 'bark-garden-mafia', labelKey: 'unlockGardenBarks', icon: '🌿', at: 1350 },
  { id: 'bark-ant-empire', labelKey: 'unlockAntBarks', icon: '🐜', at: 1550 },
  { id: 'bark-cockroach-syndicate', labelKey: 'unlockRoachBarks', icon: '🪲', at: 1750 },
  { id: 'bark-swamp-mercenaries', labelKey: 'unlockSwampBarks', icon: '🪷', at: 1950 },
  { id: 'trail-nectar', labelKey: 'unlockNectarTrail', icon: '🟡', at: 2150 },
  { id: 'trail-moon', labelKey: 'unlockMoonTrail', icon: '🌙', at: 2350 },
  { id: 'trail-crystal', labelKey: 'unlockCrystalTrail', icon: '🔷', at: 2550 },
  { id: 'tombstone-gold', labelKey: 'unlockGoldTombstone', icon: '🪦', at: 2750 },
  { id: 'nemesis-revenge', labelKey: 'unlockRevenge', icon: '⚔️', at: 2950 },
  { id: 'nemesis-avispa', labelKey: 'unlockAvispa', icon: '🐝', at: 3150 },
];

const RANKS: readonly { id: RankId; at: number }[] = [
  { id: 'larva', at: 0 }, { id: 'pupa', at: 300 }, { id: 'worker', at: 900 }, { id: 'soldier', at: 2000 }, { id: 'queen', at: 4000 },
];
const UNLOCK_IDS = new Set(PROGRESS_UNLOCKS.map((unlock) => unlock.id));
const DAILY_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_NECTAR = 1_000_000_000;

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function localDateString(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function rankForTotal(total: number): RankId {
  return [...RANKS].reverse().find((rank) => total >= rank.at)!.id;
}

export function rankThreshold(rank: RankId): number {
  return RANKS.find((item) => item.id === rank)!.at;
}

export function defaultProgress(date = localDateString()): PlayerProgress {
  return { v: 1, nectar: 0, total: 0, rank: 'larva', unlocked: [], daily: { date, done: [] } };
}

export function sanitizeProgress(value: unknown, date = localDateString()): PlayerProgress {
  const data = record(value);
  if (data.v !== 1) return defaultProgress(date);
  const nectar = typeof data.nectar === 'number' && Number.isSafeInteger(data.nectar) && data.nectar >= 0
    ? Math.min(MAX_NECTAR, data.nectar) : 0;
  const total = typeof data.total === 'number' && Number.isSafeInteger(data.total) && data.total >= 0
    ? Math.min(MAX_NECTAR, data.total) : 0;
  const storedDaily = record(data.daily);
  const savedDate = typeof storedDaily.date === 'string' && DAILY_DATE.test(storedDaily.date) ? storedDaily.date : date;
  const done = savedDate === date && Array.isArray(storedDaily.done)
    ? [...new Set(storedDaily.done.filter((item): item is string => typeof item === 'string' && item.length <= 80))].slice(0, 10)
    : [];
  const unlocked = [...new Set(Array.isArray(data.unlocked)
    ? data.unlocked.filter((id): id is string => typeof id === 'string' && UNLOCK_IDS.has(id))
    : [])].filter((id) => PROGRESS_UNLOCKS.find((unlock) => unlock.id === id)!.at <= total);
  for (const unlock of PROGRESS_UNLOCKS) if (unlock.at <= total && !unlocked.includes(unlock.id)) unlocked.push(unlock.id);
  return { v: 1, nectar, total, rank: rankForTotal(total), unlocked, daily: { date, done } };
}

function syncNemesisUnlocks(progress: PlayerProgress): void {
  if (!progress.unlocked.includes('nemesis-avispa')) return;
  const memory = loadNemesisMemory();
  if (!memory.rivals.avispa.unlocked) {
    memory.rivals.avispa.unlocked = true;
    saveNemesisMemory(memory);
  }
}

export function readProgress(): ProgressReadResult {
  const date = localDateString();
  try {
    if (typeof localStorage === 'undefined') return { progress: defaultProgress(date), available: false };
    const stored = localStorage.getItem(PROGRESS_KEY);
    const value = stored === null ? null : JSON.parse(stored) as unknown;
    const available = stored === null || record(value).v === 1;
    const progress = sanitizeProgress(value, date);
    syncNemesisUnlocks(progress);
    return { progress, available };
  } catch {
    return { progress: defaultProgress(date), available: false };
  }
}

export function loadProgress(): PlayerProgress { return readProgress().progress; }

export function saveProgress(value: unknown): PlayerProgress {
  const progress = sanitizeProgress(value);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch { /* Storage may be unavailable. */ }
  syncNemesisUnlocks(progress);
  return progress;
}

export function hasProgressUnlock(id: string, progress = loadProgress()): boolean {
  return progress.unlocked.includes(id);
}

function safeCount(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1_000_000, Math.floor(value))) : 0;
}

export function awardMatchProgress(input: MatchProgressInput): MatchProgressResult {
  const before = loadProgress();
  if (!input.finished) return { before, after: before, gained: 0, lines: [], unlocked: [], rankUp: false, dailyCompleted: [] };
  const dailyCompleted = [...new Set(input.dailyDone ?? [])]
    .filter((id) => typeof id === 'string' && id.length <= 80 && !before.daily.done.includes(id));
  const counts = {
    kills: safeCount(input.kills), awards: safeCount(input.awards),
    daily: dailyCompleted.length,
  };
  const lines: NectarLine[] = [{ reason: 'finished', amount: 30 }];
  if (input.won) lines.push({ reason: 'win', amount: 40 });
  if (counts.kills) lines.push({ reason: 'kills', amount: counts.kills * 8, count: counts.kills });
  if (counts.awards) lines.push({ reason: 'awards', amount: counts.awards * 10, count: counts.awards });
  if (input.nemesisBeaten) lines.push({ reason: 'nemesis', amount: 60 });
  if (counts.daily) lines.push({ reason: 'daily', amount: counts.daily * 20, count: counts.daily });
  const gained = lines.reduce((sum, line) => sum + line.amount, 0);
  const nextTotal = Math.min(MAX_NECTAR, before.total + gained);
  const after = saveProgress({
    ...before, nectar: Math.min(MAX_NECTAR, before.nectar + gained), total: nextTotal, rank: rankForTotal(nextTotal),
    unlocked: PROGRESS_UNLOCKS.filter((unlock) => unlock.at <= nextTotal).map((unlock) => unlock.id),
    daily: { date: before.daily.date, done: [...before.daily.done, ...dailyCompleted] },
  });
  return {
    before, after, gained, lines,
    unlocked: after.unlocked.filter((id) => !before.unlocked.includes(id)),
    rankUp: after.rank !== before.rank, dailyCompleted,
  };
}