import { body, fail, handler, method, query, type Request, type Response } from '../_lib/http.js';
import { create, publicRooms } from '../_lib/rooms.js';

export default async function rooms(req: Request, res: Response): Promise<void> {
  await handler(req, res, async (redis) => {
    if (req.method === 'POST') return create(redis, body(req));
    method(req, 'GET');
    if (query(req.query.status) !== 'open') return fail(400, 'Expected status=open');
    const rooms = await publicRooms(redis, true);
    return rooms.map((room) => ({ code: room.code, name: room.name, hostName: room.players[0].name, playerCount: room.players.length,
      maxPlayers: room.maxPlayers, levelId: room.levelId, schemeId: room.schemeId, status: room.status }));
  });
}