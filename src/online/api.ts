export interface OnlinePlayer {
  id: string;
  name: string;
  ready: boolean;
  isHost: boolean;
  team?: number;
  profile?: unknown;
  lastSeen?: number;
}

export interface OnlineRoom {
  code: string;
  name: string;
  visibility: 'public' | 'private';
  status: 'waiting' | 'in_match' | 'finished';
  hostId: string;
  maxPlayers: number;
  schemeId: string;
  scheme: unknown | null;
  levelId: string;
  playlist?: boolean;
  planetSeed: number;
  roundSeed: number | null;
  players: OnlinePlayer[];
  winnerTeam?: number;
  finishedReason?: string;
}

export interface PublicRoom {
  code: string;
  name: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  levelId: string;
  playlist?: boolean;
  schemeId: string;
  status: string;
}

export interface OnlineStartPayload {
  roundSeed: number;
  planetSeed: number;
  levelId: string;
  playlist?: boolean;
  schemeId: string;
  scheme: unknown | null;
  roster: OnlinePlayer[];
  order: string[];
}

export class OnlineApiError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export async function onlineRequest<T>(path: string, data?: Record<string, unknown>, playerToken?: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: data ? 'POST' : 'GET',
      headers: { ...(data ? { 'Content-Type': 'application/json' } : {}), ...(playerToken ? { 'x-player-token': playerToken } : {}) },
      body: data ? JSON.stringify(data) : undefined,
    });
  } catch {
    throw new OnlineApiError(0, 'Network error');
  }
  let result: unknown;
  try { result = await response.json(); } catch { result = null; }
  if (!response.ok) {
    const message = result && typeof result === 'object' && 'error' in result && typeof result.error === 'string'
      ? result.error : 'Online request failed';
    throw new OnlineApiError(response.status, message);
  }
  return result as T;
}

export function normalizeRoomCode(value: string): { code: string | null; ambiguous: boolean } {
  const code = value.trim().toUpperCase().replace(/\s/g, '');
  if (/[O01I]/.test(code)) return { code: null, ambiguous: true };
  return { code: /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(code) ? code : null, ambiguous: false };
}