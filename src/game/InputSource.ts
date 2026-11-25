import type { InputState, TurnAction } from './TurnAction';

interface KeyState { isDown: boolean }
export type KeyBindings = Record<string, KeyState>;

export interface InputProvider { read(): InputState }

export class InputSource implements InputProvider {
  suspended = false;

  constructor(private readonly keys: KeyBindings, private readonly pointerDown: () => boolean) {}

  read(): InputState {
    if (this.suspended) return { walk: 0, jump: false, aim: 0, charge: false };
    const fire = this.pointerDown() || this.keys.ENTER.isDown;
    return {
      walk: Number(this.keys.D.isDown || this.keys.RIGHT.isDown) - Number(this.keys.A.isDown || this.keys.LEFT.isDown),
      jump: this.keys.W.isDown || this.keys.SPACE.isDown,
      aim: Number(this.keys.E.isDown || this.keys.DOWN.isDown) - Number(this.keys.Q.isDown || this.keys.UP.isDown),
      charge: fire,
    };
  }
}

export class ReplayInputSource implements InputProvider {
  constructor(private readonly action: TurnAction, private readonly tick: () => number) {}

  read(): InputState {
    let input: InputState = { walk: 0, jump: false, aim: 0, charge: false };
    for (const move of this.action.moves) {
      if (move.tick > this.tick()) break;
      input = move.input;
    }
    return input;
  }
}