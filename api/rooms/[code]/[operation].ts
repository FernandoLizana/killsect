import { action } from '../../_lib/action.js';
import { body, fail, handler, method, optionalText, query, text, type Request, type Response } from '../../_lib/http.js';
import { authenticate, host, join, load, locked, maxPlayers, roomCode, save, waiting } from '../../_lib/rooms.js';
import type { TurnAction } from '../../../src/game/TurnAction';

export default async function operation(req: Request, res: Response): Promise<void> {
  await handler(req, res, async (redis) => {
    const id = roomCode(query(req.query.code)); const op = query(req.query.operation);
    if (op === 'join') { method(req, 'POST'); return join(redis, id, body(req)); }
    if (op === 'state') {
      method(req, 'GET');
      const raw = query(req.query.since) ?? '-1';
      if (!/^-1$|^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) return fail(400, 'Invalid since');
      return locked(redis, id, async () => {
        const stored = await load(redis, id);
        const actions = await redis.lrange<TurnAction>(`room:${id}:actions`, Number(raw) + 1, -1);
        await save(redis, stored);
        return { room: stored.room, actions };
      });
    }
    if (!['ready', 'settings', 'start', 'actions'].includes(op ?? '')) return fail(404, 'Endpoint not found');
    method(req, 'POST'); const data = body(req);
    return locked(redis, id, async () => {
      const stored = await load(redis, id); const room = stored.room;
      if (op === 'ready') {
        const player = authenticate(stored, data.playerToken); waiting(room);
        if (typeof data.ready !== 'boolean') return fail(400, 'Invalid ready');
        player.ready = data.ready;
      } else if (op === 'settings') {
        host(stored, data.playerToken); waiting(room);
        room.schemeId = optionalText(data.schemeId, 'schemeId', 64, room.schemeId);
        room.levelId = optionalText(data.levelId, 'levelId', 64, room.levelId);
        if (data.scheme !== undefined) room.scheme = data.scheme;
        if (data.kickPlayerId !== undefined) {
          const kicked = text(data.kickPlayerId, 'kickPlayerId', 64);
          if (kicked === room.hostId) return fail(400, 'Cannot kick host');
          if (!room.players.some((player) => player.id === kicked)) return fail(404, 'Player not found');
          room.players = room.players.filter((player) => player.id !== kicked);
          for (const [token, playerId] of Object.entries(stored.tokens)) if (playerId === kicked) delete stored.tokens[token];
        }
        room.maxPlayers = maxPlayers(data.maxPlayers, room.maxPlayers);
        if (room.maxPlayers < room.players.length) return fail(409, 'maxPlayers is below player count');
      } else if (op === 'start') {
        host(stored, data.playerToken); waiting(room);
        if (room.players.length < 2 || room.players.some((player) => !player.ready)) return fail(409, 'At least two players must be ready');
        room.players.forEach((player, index) => { player.team = index; });
        room.roundSeed = crypto.getRandomValues(new Uint32Array(1))[0]; room.status = 'in_match';
      } else {
        const player = authenticate(stored, data.playerToken);
        if (room.status !== 'in_match') return fail(409, 'Match is not in progress');
        const turn = action(data.action);
        const length = await redis.llen(`room:${id}:actions`);
        if (turn.seq !== length || player.team !== length % room.players.length) return fail(409, 'Out-of-order action or wrong team');
        await redis.rpush(`room:${id}:actions`, turn);
      }
      await save(redis, stored);
      return { room };
    });
  });
}