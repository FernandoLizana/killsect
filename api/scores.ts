import { body, fail, handler, method, optionalText, text, type Request, type Response } from './_lib/http.js';
import { findPlayer, load, roomCode } from './_lib/rooms.js';

function amount(value: unknown, name: string, max: number): number {
  if (value === undefined) return 0;
  if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) > max) return fail(400, `Invalid ${name}`);
  return value as number;
}
export default async function scores(req: Request, res: Response): Promise<void> {
  await handler(req, res, async (redis) => {
    method(req, 'POST'); const data = body(req);
    const name = text(data.playerName, 'playerName', 16);
    if (!['win', 'loss', 'draw'].includes(data.result as string)) return fail(400, 'Invalid result');
    if (data.mode !== 'local' && data.mode !== 'online') return fail(400, 'Invalid mode');
    if (data.mode === 'online' && data.result === 'win') {
      const stored = await load(redis, roomCode(data.roomCode));
      const player = findPlayer(stored, data.playerToken);
      if (stored.room.status !== 'finished' || player.team === undefined || player.team !== stored.room.winnerTeam || player.name !== name) return fail(403, 'Invalid match result');
    }
    if (data.insectNames !== undefined) {
      if (!Array.isArray(data.insectNames) || data.insectNames.length > 32) return fail(400, 'Invalid insectNames');
      data.insectNames.forEach((value) => text(value, 'insect name', 16));
    }
    if (data.teamName !== undefined) text(data.teamName, 'teamName', 24);
    if (data.levelId !== undefined) text(data.levelId, 'levelId', 64);
    if (data.schemeId !== undefined) text(data.schemeId, 'schemeId', 64);
    const species = optionalText(data.species, 'species', 64, '');
    const rounds = amount(data.roundsWon, 'roundsWon', 9);
    const damage = amount(data.damageDealt, 'damageDealt', 20000); const kills = amount(data.kills, 'kills', 64);
    const points = (data.result === 'win' ? 3 : data.result === 'draw' ? 1 : 0) + kills + Math.floor(damage / 50);
    await redis.eval(`
      redis.call('ZINCRBY', KEYS[1], ARGV[1], ARGV[2])
      redis.call('HINCRBY', KEYS[2], 'matches', 1)
      redis.call('HINCRBY', KEYS[2], 'wins', ARGV[3])
      redis.call('HINCRBY', KEYS[2], 'kills', ARGV[4])
      redis.call('HINCRBY', KEYS[2], 'damage', ARGV[5])
      redis.call('HINCRBY', KEYS[2], 'roundsWon', ARGV[6])
      if ARGV[7] ~= '' then
        local count = redis.call('HINCRBY', KEYS[2], 'species:' .. ARGV[7], 1)
        local best = tonumber(redis.call('HGET', KEYS[2], 'favouriteSpeciesCount') or '0')
        if count > best then redis.call('HSET', KEYS[2], 'favouriteSpecies', ARGV[7], 'favouriteSpeciesCount', count) end
      end
      return 1
    `, ['scores:leaderboard', `scores:player:${name}`], [points, name, data.result === 'win' ? 1 : 0, kills, damage, rounds, species]);
    return { points };
  });
}