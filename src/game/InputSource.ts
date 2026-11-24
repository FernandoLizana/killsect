import type { InputState } from './TurnAction';

interface KeyState { isDown: boolean }
export type KeyBindings = Record<string, KeyState>;

export interface InputSample extends InputState {
  fire: boolean;
}

export interface InputProvider { read(): InputSample }

export class InputSource implements InputProvider {
  constructor(private readonly keys: KeyBindings, private readonly pointerDown: () => boolean) {}

  read(): InputSample {
    const fire = this.pointerDown() || this.keys.ENTER.isDown;
    return {
      walk: Number(this.keys.D.isDown || this.keys.RIGHT.isDown) - Number(this.keys.A.isDown || this.keys.LEFT.isDown),
      jump: this.keys.W.isDown || this.keys.SPACE.isDown,
      aim: Number(this.keys.E.isDown || this.keys.DOWN.isDown) - Number(this.keys.Q.isDown || this.keys.UP.isDown),
      charge: fire,
      fire,
    };
  }
}