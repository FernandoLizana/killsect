import { handler, method, query, type Request, type Response } from '../../_lib/http.js';
import { load, locked, roomCode, save } from '../../_lib/rooms.js';

export default async function room(req: Request, res: Response): Promise<void> {
  await handler(req, res, async (redis) => {
    method(req, 'GET');
    const id = roomCode(query(req.query.code));
    return locked(redis, id, async () => { const stored = await load(redis, id); await save(redis, stored); return stored.room; });
  });
}