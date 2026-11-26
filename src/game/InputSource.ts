import type { InputState, TurnAction } from './TurnAction';
import { bindingsFor, type Action, type ActionBindings, type ControlSettings } from '../input/bindings';
import { padActionDown, padBindingsFor, type PadProfile, type PadSnapshot } from '../input/gamepad';

export type KeyBindings = Set<string>;

export interface InputProvider { read(): InputState }

export class InputSource implements InputProvider {
  suspended = false;

  private bindings: ActionBindings;
  private padBindings: PadProfile['buttons'];

  constructor(private readonly keys: KeyBindings, private readonly pointerDown: () => boolean, controls: ControlSettings,
    private readonly pad?: () => PadSnapshot) {
    this.bindings = bindingsFor(controls);
    this.padBindings = padBindingsFor(controls);
  }

  setControls(controls: ControlSettings): void { this.bindings = bindingsFor(controls); this.padBindings = padBindingsFor(controls); }

  isDown(action: Action): boolean {
    return this.bindings[action].some((code) => this.keys.has(code));
  }

  isBound(action: Action, code: string): boolean { return this.bindings[action].includes(code); }
  hasBinding(code: string): boolean { return Object.values(this.bindings).some((keys) => keys.includes(code)); }

  hasAnyKey(): boolean { return this.keys.size > 0; }

  read(): InputState {
    if (this.suspended) return { walk: 0, jump: false, aim: 0, charge: false, backflip: false, precise: false };
    const pad = this.pad?.();
    const down = (action: Action): boolean => this.isDown(action) || (!!pad && padActionDown(pad, action, this.padBindings));
    const fire = this.pointerDown() || down('fire');
    return {
      walk: Number(down('walkRight')) - Number(down('walkLeft')),
      jump: down('jump'),
      aim: Number(down('aimDown')) - Number(down('aimUp')),
      charge: fire,
      backflip: down('backflip'),
      precise: down('precise'),
    };
  }
}

export class ReplayInputSource implements InputProvider {
  constructor(private readonly action: TurnAction, private readonly tick: () => number) {}

  read(): InputState {
    let input: InputState = { walk: 0, jump: false, aim: 0, charge: false, backflip: false, precise: false };
    for (const move of this.action.moves) {
      if (move.tick > this.tick()) break;
      input = { ...move.input, backflip: move.input.backflip ?? false, precise: move.input.precise ?? false };
    }
    return input;
  }
}