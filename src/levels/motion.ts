import type { LevelMotionDef } from './LevelDef';
import type { Vec2 } from '../weapons/types';

export interface LevelMotionState {
  turn: number;
  steps: number[];
  offsets: Vec2[];
  acidRadius: number;
}

export function motionDue(motion: LevelMotionDef, turn: number): boolean {
  return motion.every > 0 && turn >= motion.startTurn && (turn - motion.startTurn) % motion.every === 0;
}

export function dueMotions(motions: readonly LevelMotionDef[], turn: number): number[] {
  return motions.flatMap((motion, index) => motionDue(motion, turn) ? [index] : []);
}