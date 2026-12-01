export interface InputState {
  walk: number; jump: boolean; aim: number; charge: boolean; backflip?: boolean; precise?: boolean;
  cancelCharge?: boolean; confirmSkip?: boolean; rally?: boolean; pointAngle?: number; point?: { x: number; y: number }; aimTo?: number;
}
export interface TurnAction {
  turn: number;
  seq: number;
  team: number;
  insectId: number;
  weaponId: string;
  selects?: { tick: number; weaponId: string }[];
  moves: { tick: number; input: InputState }[];
  fire: { tick: number; angle: number; power: number; params?: Record<string, unknown> } | null;
  shots?: { tick: number; angle: number; power: number; params?: Record<string, unknown> }[];
  reserved?: Record<string, unknown>;
  weather?: { wind: { x: number; y: number }; drag: number };
  hash: string;
}

export interface StateSnapshot {
  actors: { id: string; position: { x: number; y: number }; velocity: { x: number; y: number }; hp: number; planetIndex: number }[];
  carves: { planetIndex: number; x: number; y: number; radius: number }[];
  activeInsectId: number;
  startingTeam: number;
  turn: number;
  weaponId: string;
  reserved: { statuses: unknown; worldObjects: unknown; ammo: unknown[]; wind?: unknown; particles?: unknown; [key: string]: unknown };
}

export function stateHash(snapshot: StateSnapshot | string): string {
  const value = typeof snapshot === 'string' ? snapshot : JSON.stringify(snapshot);
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}