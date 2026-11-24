import { Redis } from '@upstash/redis';

declare const process: { env: Record<string, string | undefined> };

export interface Request {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query: Record<string, string | string[] | undefined>;
  body?: unknown;
}
export interface Response {
  status(code: number): Response;
  json(value: unknown): void;
  setHeader(name: string, value: string): void;
}
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function fail(status: number, message: string): never { throw new HttpError(status, message); }
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail(400, 'Expected a JSON object');
  return value as Record<string, unknown>;
}
export function body(req: Request): Record<string, unknown> {
  try { return object(typeof req.body === 'string' ? JSON.parse(req.body) : req.body); }
  catch (error) { if (error instanceof HttpError) throw error; return fail(400, 'Invalid JSON body'); }
}
export function text(value: unknown, label: string, max: number): string {
  if (typeof value !== 'string') return fail(400, `Invalid ${label}`);
  const clean = Array.from(value).filter((char) => { const code = char.charCodeAt(0); return code >= 32 && (code < 127 || code > 159); }).join('').trim();
  if (!clean || clean.length > max) return fail(400, `Invalid ${label}`);
  return clean;
}
export function optionalText(value: unknown, label: string, max: number, fallback: string): string {
  return value === undefined ? fallback : text(value, label, max);
}
export function query(value: string | string[] | undefined): string | undefined { return typeof value === 'string' ? value : undefined; }
export function method(req: Request, allowed: string): void { if (req.method !== allowed) fail(405, 'Method not allowed'); }
export async function handler(req: Request, res: Response, run: (redis: Redis) => Promise<unknown>): Promise<void> {
  try {
    const origin = req.headers.origin;
    const host = req.headers.host;
    if (typeof origin === 'string') {
      let parsed: URL;
      try { parsed = new URL(origin); } catch { return fail(403, 'Invalid origin'); }
      const protocol = req.headers['x-forwarded-proto'] ?? 'https';
      if (parsed.host !== host || parsed.protocol !== `${protocol}:`) return fail(403, 'Cross-origin requests are not allowed');
    }
    const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
    if (!url || !token) return fail(503, 'Redis is not configured');
    const redis = new Redis({ url, token });
    const forwarded = req.headers['x-forwarded-for'];
    const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') || 'unknown';
    const count = Number(await redis.eval("local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], 60) end; return n", [`rl:${ip}`], []));
    if (count > 180) return fail(429, 'Rate limit exceeded');
    res.status(200).json(await run(redis));
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 503;
    res.status(status).json({ error: error instanceof HttpError ? error.message : 'Service unavailable' });
  }
}