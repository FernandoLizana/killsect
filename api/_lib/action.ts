import type { TurnAction } from '../../src/game/TurnAction';
import { fail, object, text } from './http.js';

function integer(value: unknown): boolean { return Number.isSafeInteger(value) && (value as number) >= 0; }
function number(value: unknown): boolean { return typeof value === 'number' && Number.isFinite(value); }
export function action(value: unknown): TurnAction {
  const item = object(value);
  if (!integer(item.turn) || !integer(item.seq) || !integer(item.team) || !integer(item.insectId)) return fail(400, 'Invalid action identifiers');
  if (typeof item.weaponId !== 'string' || !/^[a-z0-9_]{1,32}$/.test(item.weaponId)) return fail(400, 'Invalid weaponId');
  text(item.hash, 'hash', 128);
  if (!Array.isArray(item.moves) || item.moves.length > 20000) return fail(400, 'Invalid moves');
  let last = -1;
  for (const entry of item.moves) {
    const move = object(entry); const input = object(move.input);
    if (!integer(move.tick) || (move.tick as number) <= last || ![-1, 0, 1].includes(input.walk as number) || ![-1, -0.5, 0, 0.5, 1].includes(input.aim as number) || typeof input.jump !== 'boolean' || typeof input.charge !== 'boolean' || (input.cancelCharge !== undefined && typeof input.cancelCharge !== 'boolean')) return fail(400, 'Invalid move');
    last = move.tick as number;
  }
  if (item.fire !== null) {
    const fire = object(item.fire);
    if (!integer(fire.tick) || !number(fire.angle) || !number(fire.power)) return fail(400, 'Invalid fire');
    if (fire.params !== undefined) object(fire.params);
  }
  return item as unknown as TurnAction;
}