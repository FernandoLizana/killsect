import { body, handler, method, text, HttpError, type Request, type Response } from './_lib/http.js';
import { create, join, publicRooms } from './_lib/rooms.js';

export default async function quick(req: Request, res: Response): Promise<void> {
  await handler(req, res, async (redis) => {
    method(req, 'POST'); const data = body(req); const name = text(data.name, 'player name', 16);
    const rooms = await publicRooms(redis, false, true);
    for (const room of rooms) {
      if (room.players.length >= room.maxPlayers) continue;
      try { const result = await join(redis, room.code, { name, profile: data.profile }); return { code: room.code, playerToken: result.playerToken, isHost: false }; }
      catch (error) { if (!(error instanceof HttpError) || ![404, 409].includes(error.status)) throw error; }
    }
    return create(redis, { name: `${name}'s room`.slice(0, 24), visibility: 'public', hostName: name, profile: data.profile });
  });
}