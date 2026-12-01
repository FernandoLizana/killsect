import { action } from '../../_lib/action.js';
import { body, fail, handler, HttpError, method, object, optionalText, query, text, type Request, type Response } from '../../_lib/http.js';
import { authenticate, findPlayer, host, join, load, locked, maxPlayers, roomCode, save, ttl, validateScheme, waiting } from '../../_lib/rooms.js';
import type { TurnAction } from '../../../src/game/TurnAction';

export default async function operation(req: Request, res: Response): Promise<void> {
  await handler(req, res, async (redis) => {
    const id = roomCode(query(req.query.code)); const op = query(req.query.operation);
    if (op === 'join') { method(req, 'POST'); return join(redis, id, body(req)); }
    if (op === 'resume') {
      method(req, 'POST'); const data = body(req);
      return locked(redis, id, async () => {
        const stored = await load(redis, id); const player = authenticate(stored, data.playerToken);
        await save(redis, stored);
        return { room: stored.room, playerId: player.id };
      });
    }
    if (op === 'leave') {
      method(req, 'POST'); const data = body(req);
      return locked(redis, id, async () => {
        const stored = await load(redis, id); const player = authenticate(stored, data.playerToken);
        stored.room.players = stored.room.players.filter((item) => item.id !== player.id);
        delete stored.tokens[data.playerToken as string];
        if (player.isHost) {
          const nextHost = stored.room.players[0];
          if (nextHost) {
            nextHost.isHost = true; stored.room.hostId = nextHost.id;
          } else {
            stored.room.status = 'finished'; stored.room.finishedReason = 'abandoned';
          }
        }
        await save(redis, stored);
        return { left: true };
      });
    }
    if (op === 'state') {
      method(req, 'GET');
      const raw = query(req.query.since) ?? '-1';
      if (!/^-1$|^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) return fail(400, 'Invalid since');
      const snapshotRaw = query(req.query.snapshotSince);
      if (snapshotRaw !== undefined && (!/^-1$|^\d+$/.test(snapshotRaw) || !Number.isSafeInteger(Number(snapshotRaw)))) return fail(400, 'Invalid snapshotSince');
      let stored = await load(redis, id);
      const token = req.headers['x-player-token'];
      const player = findPlayer(stored, token);
      if (Date.now() - (player.lastSeen ?? 0) > 10000) {
        try {
          stored = await locked(redis, id, async () => {
            const latest = await load(redis, id);
            const current = findPlayer(latest, token);
            if (Date.now() - (current.lastSeen ?? 0) > 10000) {
              authenticate(latest, token);
              await save(redis, latest);
            }
            return latest;
          });
        } catch (error) {
          if (!(error instanceof HttpError && error.status === 409 && error.message === 'Room is busy; retry')) throw error;
        }
      }
      const actions = await redis.lrange<TurnAction>(`room:${id}:actions`, Number(raw) + 1, -1);
      const savedSnapshot = snapshotRaw === undefined ? null : await redis.get<{ seq: number; hash: string; state: unknown }>(`room:${id}:snapshot`);
      const snapshot = savedSnapshot && savedSnapshot.seq > Number(snapshotRaw) ? savedSnapshot : undefined;
      if (stored.room.status === 'in_match') {
        const room = stored.room;
        return {
          room, actions, serverNow: Date.now(), ...(snapshot ? { snapshot } : {}), roundSeed: room.roundSeed!, planetSeed: room.planetSeed, levelId: room.levelId, playlist: room.playlist ?? false,
          schemeId: room.schemeId, scheme: room.scheme, roster: room.players, order: room.players.map((player) => player.id),
        };
      }
      return { room: stored.room, actions, serverNow: Date.now(), ...(snapshot ? { snapshot } : {}) };
    }
    if (!['ready', 'settings', 'start', 'actions', 'snapshot', 'forfeit', 'claim', 'finish'].includes(op ?? '')) return fail(404, 'Endpoint not found');
    method(req, 'POST'); const data = body(req);
    return locked(redis, id, async () => {
      const stored = await load(redis, id); const room = stored.room;
      if (op === 'snapshot') {
        const player = authenticate(stored, data.playerToken);
        if (room.status !== 'in_match') return fail(409, 'Match is not in progress');
        if (!Number.isSafeInteger(data.seq) || (data.seq as number) < 0) return fail(400, 'Invalid snapshot sequence');
        const seq = data.seq as number;
        const snapshot = object(data.snapshot);
        const hash = text(data.hash, 'hash', 128);
        if (snapshot.seq !== seq || snapshot.hash !== hash || JSON.stringify(snapshot).length > 500000) return fail(400, 'Invalid snapshot');
        const [turn] = await redis.lrange<TurnAction>(`room:${id}:actions`, seq, seq);
        if (!turn || turn.team !== player.team || turn.hash !== hash) return fail(403, 'Snapshot does not match your action');
        const existing = await redis.get<{ seq: number; hash: string }>(`room:${id}:snapshot`);
        if (existing && existing.seq > seq) return fail(409, 'A newer snapshot already exists');
        if (existing?.seq === seq && existing.hash !== hash) return fail(409, 'Conflicting snapshot');
        await redis.set(`room:${id}:snapshot`, { seq, hash, state: snapshot }, { ex: ttl });
      } else if (op === 'forfeit') {
        const player = authenticate(stored, data.playerToken);
        if (room.status === 'finished') return { room };
        if (room.status !== 'in_match' || player.team === undefined) return fail(409, 'Match is not in progress');
        if (room.players.length < 3) {
          const winner = room.players.find((item) => item.id !== player.id);
          if (!winner || winner.team === undefined) return fail(409, 'No opponent is available');
          room.status = 'finished'; room.winnerTeam = winner.team; room.finishedReason = 'forfeit';
        } else {
          player.forfeitedAtSeq ??= await redis.llen(`room:${id}:actions`);
          const remainingTeams = [...new Set(room.players.flatMap((item) => item.team !== undefined && item.forfeitedAtSeq === undefined ? [item.team] : []))];
          if (remainingTeams.length === 1) {
            room.status = 'finished'; room.winnerTeam = remainingTeams[0]; room.finishedReason = 'forfeit';
          }
        }
      } else if (op === 'claim') {
        const player = authenticate(stored, data.playerToken);
        if (room.status === 'finished') return { room };
        if (room.status !== 'in_match' || player.team === undefined) return fail(409, 'Match is not in progress');
        const opponentConnected = room.players.some((item) => item.id !== player.id && Date.now() - (item.lastSeen ?? room.createdAt) <= 40000);
        if (opponentConnected) return fail(409, 'Opponent is still connected');
        room.status = 'finished'; room.winnerTeam = player.team; room.finishedReason = 'forfeit';
      } else if (op === 'finish') {
        authenticate(stored, data.playerToken);
        if (!Number.isSafeInteger(data.winnerTeam) || (data.winnerTeam as number) < -1 || (data.winnerTeam as number) >= room.maxPlayers) return fail(400, 'Invalid winnerTeam');
        if (!Number.isSafeInteger(data.finalSeq) || (data.finalSeq as number) < -1) return fail(400, 'Invalid finalSeq');
        if (room.status === 'finished') return { room };
        if (room.status !== 'in_match') return fail(409, 'Match is not in progress');
        if ((data.finalSeq as number) !== await redis.llen(`room:${id}:actions`) - 1) return fail(409, 'Final action is not stored');
        room.status = 'finished'; room.winnerTeam = data.winnerTeam as number; room.finishedReason = 'match';
      } else if (op === 'ready') {
        const player = authenticate(stored, data.playerToken); waiting(room);
        if (typeof data.ready !== 'boolean') return fail(400, 'Invalid ready');
        player.ready = data.ready;
      } else if (op === 'settings') {
        host(stored, data.playerToken); waiting(room);
        validateScheme(data.scheme);
        room.schemeId = optionalText(data.schemeId, 'schemeId', 64, room.schemeId);
        room.levelId = optionalText(data.levelId, 'levelId', 64, room.levelId);
        if (typeof data.playlist === 'boolean') room.playlist = data.playlist;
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
        if (room.players.length !== room.maxPlayers || room.players.some((player) => !player.ready)) return fail(409, 'All seats must be filled and players ready');
        room.players.forEach((player, index) => { player.team = index; });
        room.roundSeed = crypto.getRandomValues(new Uint32Array(1))[0]; room.status = 'in_match';
      } else {
        const player = authenticate(stored, data.playerToken);
        if (room.status !== 'in_match') return fail(409, 'Match is not in progress');
        const turn = action(data.action);
        const length = await redis.llen(`room:${id}:actions`);
        if (turn.team !== player.team) return fail(403, 'Wrong team');
        if (player.forfeitedAtSeq !== undefined) return fail(403, 'Team has forfeited');
        if (turn.seq < length) {
          const existing = await redis.lrange<TurnAction>(`room:${id}:actions`, turn.seq, turn.seq);
          if (existing[0]?.hash !== turn.hash) return fail(409, 'Conflicting action sequence');
        } else {
          if (turn.seq !== length) return fail(409, 'Out-of-order action');
          await redis.rpush(`room:${id}:actions`, turn);
        }
      }
      await save(redis, stored);
      if (op === 'start') return {
        room, roundSeed: room.roundSeed!, planetSeed: room.planetSeed, levelId: room.levelId, playlist: room.playlist ?? false,
        schemeId: room.schemeId, scheme: room.scheme, roster: room.players, order: room.players.map((player) => player.id),
      };
      return { room };
    });
  });
}