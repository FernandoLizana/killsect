import { handler, method, query, type Request, type Response } from '../../_lib/http.js';
import { load, roomCode } from '../../_lib/rooms.js';

export default async function room(req: Request, res: Response): Promise<void> {
  await handler(req, res, async (redis) => {
    method(req, 'GET');
    const id = roomCode(query(req.query.code));
    return (await load(redis, id)).room;
  });
}