import type { ProjectileBody } from '../types';

export function fuseExpired(body: ProjectileBody, elapsedMs: number): boolean {
  if (typeof body.data.fuseMs !== 'number') return false;
  body.data.fuseMs -= elapsedMs;
  return body.data.fuseMs <= 0;
}