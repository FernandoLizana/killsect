import type { InputState, TurnAction } from './TurnAction';
import { bindingsFor, type Action, type ActionBindings, type ControlSettings } from '../input/bindings';
import { padActionDown, padBindingsFor, type PadProfile, type PadSnapshot } from '../input/gamepad';

export type KeyBindings = Set<string>;

export interface InputProvider { read(localUp?: { x: number; y: number }): InputState }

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

  read(localUp?: { x: number; y: number }): InputState {
    if (this.suspended) return { walk: 0, jump: false, aim: 0, charge: false, backflip: false, precise: false, rally: false };
    const pad = this.pad?.();
    const down = (action: Action): boolean => this.isDown(action) || (!!pad && padActionDown(pad, action, this.padBindings));
    const fire = this.pointerDown() || down('fire');
    const joystickWalk = pad?.walk ?? 0;
    const walk = Number(down('walkRight')) - Number(down('walkLeft'));
    const keyboardAim = Number(down('aimDown')) - Number(down('aimUp'));
    const aim = Math.max(-1, Math.min(1, Math.round((keyboardAim + (pad?.aim ?? 0)) * 2) / 2));
    let aimTo: number | undefined;
    if (pad?.aimPoint && localUp) {
      const worldAngle = Math.atan2(pad.aimVectorY, pad.aimVectorX);
      const difference = worldAngle - Math.atan2(localUp.y, localUp.x);
      const localAngle = ((difference + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      const turn = Math.PI * 2 / 256;
      aimTo = Math.round(localAngle / turn) * turn;
    }
    return {
      walk: Math.sign(walk || joystickWalk),
      jump: down('jump'),
      aim,
      charge: fire,
      backflip: down('backflip'),
      precise: down('precise'),
      rally: down('rally'),
      ...(aimTo !== undefined ? { aimTo } : {}),
    };
  }
}

export class ReplayInputSource implements InputProvider {
  constructor(private readonly action: TurnAction, private readonly tick: () => number) {}

  read(): InputState {
    let input: InputState = { walk: 0, jump: false, aim: 0, charge: false, backflip: false, precise: false, rally: false };
    for (const move of this.action.moves) {
      if (move.tick > this.tick()) break;
      input = { ...move.input, backflip: move.input.backflip ?? false, precise: move.input.precise ?? false };
    }
    return input;
  }
}