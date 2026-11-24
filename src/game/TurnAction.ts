export interface InputState { walk: number; jump: boolean; aim: number; charge: boolean }
export interface TurnAction {
  turn: number;
  insectId: number;
  moves: { tick: number; input: InputState }[];
  fire: { tick: number; angle: number; power: number } | null;
  hash: string;
}

export function stateHash(actors: { position: { x: number; y: number }; hp: number }[], carves: { x: number; y: number; radius: number }[]): string {
  const value = JSON.stringify([actors.map((actor) => [Math.round(actor.position.x * 100), Math.round(actor.position.y * 100), actor.hp]), carves]);
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}