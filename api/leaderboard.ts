import { fail, handler, method, query, type Request, type Response } from './_lib/http.js';

export default async function leaderboard(req: Request, res: Response): Promise<void> {
  await handler(req, res, async (redis) => {
    method(req, 'GET'); const raw = query(req.query.limit) ?? '20';
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) < 1) return fail(400, 'Invalid limit');
    const limit = Math.min(Number(raw), 50);
    const names = await redis.zrange<string[]>('scores:leaderboard', 0, limit - 1, { rev: true });
    return Promise.all(names.map(async (playerName) => {
      const [points, totals] = await Promise.all([redis.zscore('scores:leaderboard', playerName), redis.hgetall<Record<string, string | number>>(`scores:player:${playerName}`)]);
      return { playerName, points, wins: Number(totals?.wins ?? 0), matches: Number(totals?.matches ?? 0), kills: Number(totals?.kills ?? 0),
        damage: Number(totals?.damage ?? 0), roundsWon: Number(totals?.roundsWon ?? 0), favouriteSpecies: totals?.favouriteSpecies ?? null };
    }));
  });
}