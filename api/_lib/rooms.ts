import type { Redis } from '@upstash/redis';
import { fail, optionalText, text } from './http.js';

export type RoomVisibility = 'public' | 'private';
export type RoomStatus = 'waiting' | 'in_match' | 'finished';
export interface Player { id: string; name: string; ready: boolean; isHost: boolean; team?: number; profile?: unknown; lastSeen?: number; forfeitedAtSeq?: number }
export interface Room {
  code: string; name: string; visibility: RoomVisibility; status: RoomStatus; hostId: string;
  maxPlayers: number; schemeId: string; scheme: unknown | null; levelId: string; planetSeed: number;
  playlist?: boolean;
  roundSeed: number | null; config: unknown | null; players: Player[]; createdAt: number; updatedAt: number;
  winnerTeam?: number; finishedReason?: string;
}
export interface StoredRoom { room: Room; tokens: Record<string, string> }
export const ttl = 7200;
const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function randomId(): string { return crypto.randomUUID(); }
export function code(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}
export function maxPlayers(value: unknown, fallback = 2): number {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || (value as number) < 2 || (value as number) > 4) return fail(400, 'Invalid maxPlayers');
  return value as number;
}
export function roomCode(value: unknown): string {
  if (typeof value !== 'string' || !/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(value)) return fail(400, 'Invalid room code');
  return value;
}
export async function load(redis: Redis, id: string): Promise<StoredRoom> {
  const stored = await redis.get<StoredRoom>(`room:${id}`);
  if (!stored) return fail(404, 'Room not found');
  return stored;
}
export async function save(redis: Redis, stored: StoredRoom): Promise<void> {
  const room = stored.room;
  room.updatedAt = Date.now();
  await redis.set(`room:${room.code}`, stored, { ex: ttl });
  await redis.expire(`room:${room.code}:actions`, ttl);
  if (room.visibility === 'public' && room.status === 'waiting') await redis.zadd('rooms:public', { score: room.updatedAt, member: room.code });
  else await redis.zrem('rooms:public', room.code);
}
export async function locked<T>(redis: Redis, id: string, operation: () => Promise<T>): Promise<T> {
  const key = `room:${id}:lock`;
  const token = randomId();
  if (!await redis.set(key, token, { nx: true, ex: 30 })) return fail(409, 'Room is busy; retry');
  try { return await operation(); }
  finally { await redis.eval("if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end", [key], [token]); }
}
export function findPlayer(stored: StoredRoom, value: unknown): Player {
  if (typeof value !== 'string' || !stored.tokens[value]) return fail(401, 'Invalid player token');
  const player = stored.room.players.find((item) => item.id === stored.tokens[value]);
  if (!player) return fail(401, 'Invalid player token');
  return player;
}
export function authenticate(stored: StoredRoom, value: unknown): Player {
  const player = findPlayer(stored, value);
  player.lastSeen = Date.now();
  const previousHost = stored.room.players.find((item) => item.id === stored.room.hostId);
  if (previousHost && previousHost.id !== player.id && Date.now() - (previousHost.lastSeen ?? stored.room.createdAt) >= 30000) {
    previousHost.isHost = false;
    player.isHost = true;
    stored.room.hostId = player.id;
  }
  return player;
}
export function host(stored: StoredRoom, value: unknown): Player {
  const player = authenticate(stored, value);
  if (!player.isHost) return fail(403, 'Host only');
  return player;
}
export function waiting(room: Room): void { if (room.status !== 'waiting') fail(409, 'Room is not waiting'); }
function validateProfile(profile: unknown): void {
  if (profile === undefined) return;
  try {
    const serialized = JSON.stringify(profile);
    if (serialized === undefined || serialized.length > 4000) return fail(400, 'Invalid profile');
  } catch { return fail(400, 'Invalid profile'); }
}
export function validateScheme(scheme: unknown): void {
  if (scheme === undefined) return;
  try {
    const serialized = JSON.stringify(scheme);
    if (serialized === undefined || serialized.length > 4096) return fail(400, 'Invalid scheme');
  } catch { return fail(400, 'Invalid scheme'); }
}
export async function create(redis: Redis, data: Record<string, unknown>): Promise<{ code: string; playerToken: string; isHost: true }> {
  validateProfile(data.profile);
  validateScheme(data.scheme);
  const name = text(data.name, 'room name', 24);
  if (data.visibility !== 'public' && data.visibility !== 'private') return fail(400, 'Invalid visibility');
  const hostName = optionalText(data.hostName, 'player name', 16, 'Host');
  const schemeId = optionalText(data.schemeId, 'schemeId', 64, 'classic');
  const levelId = optionalText(data.levelId, 'levelId', 64, 'medium');
  const limit = maxPlayers(data.maxPlayers);
  const id = randomId(); const playerToken = randomId();
  for (let attempt = 0; attempt < 10; attempt++) {
    const now = Date.now(); const roomCode = code();
    const room: Room = { code: roomCode, name, visibility: data.visibility, status: 'waiting', hostId: id, maxPlayers: limit,
      schemeId, scheme: data.scheme ?? null, levelId, playlist: data.playlist === true, planetSeed: crypto.getRandomValues(new Uint32Array(1))[0], roundSeed: null,
      config: null, players: [{ id, name: hostName, ready: false, isHost: true, lastSeen: now, ...(data.profile === undefined ? {} : { profile: data.profile }) }], createdAt: now, updatedAt: now };
    if (await redis.set(`room:${roomCode}`, { room, tokens: { [playerToken]: id } }, { nx: true, ex: ttl })) {
      if (room.visibility === 'public') await redis.zadd('rooms:public', { score: now, member: roomCode });
      return { code: roomCode, playerToken, isHost: true };
    }
  }
  return fail(503, 'Could not allocate room code');
}
export async function join(redis: Redis, id: string, data: Record<string, unknown>): Promise<{ playerToken: string; room: Room }> {
  validateProfile(data.profile);
  const name = text(data.name, 'player name', 16);
  return locked(redis, id, async () => {
    const stored = await load(redis, id); waiting(stored.room);
    if (stored.room.players.length >= stored.room.maxPlayers) return fail(409, 'Room is full');
    const playerId = randomId(); const playerToken = randomId();
    stored.room.players.push({ id: playerId, name, ready: false, isHost: false, lastSeen: Date.now(), ...(data.profile === undefined ? {} : { profile: data.profile }) });
    stored.tokens[playerToken] = playerId;
    await save(redis, stored);
    return { playerToken, room: stored.room };
  });
}
export async function publicRooms(redis: Redis, newest: boolean, freeOnly = false): Promise<Room[]> {
  await redis.zremrangebyscore('rooms:public', '-inf', Date.now() - ttl * 1000);
  const result: Room[] = [];
  for (let offset = 0; result.length < 30; offset += 50) {
    const codes = await redis.zrange<string[]>('rooms:public', offset, offset + 49, newest ? { rev: true } : undefined);
    if (!codes.length) break;
    for (const id of codes) {
      const stored = await redis.get<StoredRoom>(`room:${id}`);
      if (!stored || stored.room.visibility !== 'public' || stored.room.status !== 'waiting') continue;
      if (freeOnly && stored.room.players.length >= stored.room.maxPlayers) continue;
      result.push(stored.room);
      if (result.length === 30) break;
    }
    if (codes.length < 50) break;
  }
  return result;
}