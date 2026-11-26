import type Phaser from 'phaser';
import type { Action, ControlSettings } from './bindings';

export type PadButton = 'A' | 'B' | 'X' | 'Y' | 'LB' | 'RB' | 'LT' | 'RT' | 'Select' | 'Start' | 'Up' | 'Down' | 'Left' | 'Right';
export type PadProfile = { buttons: Partial<Record<Action, PadButton | null>>; deadZone: number };

export const padProfiles: Record<'standard', PadProfile> = {
  standard: { deadZone: 0.35, buttons: {
    walkLeft: 'Left', walkRight: 'Right', aimUp: 'Up', aimDown: 'Down', jump: 'A', backflip: 'B', fire: 'RT', precise: 'LT',
    weaponPanel: 'X', nextWeapon: 'RB', centerCamera: 'Y', help: 'Select', pause: 'Start',
  } },
};

export const padButtonIndices: Record<PadButton, number> = {
  A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, Select: 8, Start: 9, Up: 12, Down: 13, Left: 14, Right: 15,
};

export type PadSnapshot = { buttons: Set<PadButton>; leftX: number; leftY: number; rightX: number; rightY: number };
export function padBindingsFor(controls: ControlSettings): PadProfile['buttons'] {
  return { ...padProfiles.standard.buttons, ...controls.padCustom };
}
export function livePads(): readonly (Gamepad | null)[] {
  try { return typeof navigator !== 'undefined' && navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; }
  catch { return []; }
}
let nonstandardPadWarned = false;
export function takeNonstandardPadWarning(): boolean {
  if (nonstandardPadWarned || !livePads().some((pad) => pad?.connected && pad.mapping !== 'standard')) return false;
  nonstandardPadWarned = true;
  return true;
}
export function readStandardPad(plugin: Phaser.Input.Gamepad.GamepadPlugin | null): PadSnapshot {
  const result: PadSnapshot = { buttons: new Set(), leftX: 0, leftY: 0, rightX: 0, rightY: 0 };
  const live = livePads();
  for (const device of plugin?.gamepads ?? []) {
    const pad = device && live[device.index];
    if (!pad?.connected || pad.mapping !== 'standard') continue;
    for (const name of Object.keys(padButtonIndices) as PadButton[]) {
      const button = pad.buttons[padButtonIndices[name]];
      if (button && (button.pressed || button.value >= 0.35)) result.buttons.add(name);
    }
    const axis = (index: number): number => {
      const value = pad.axes[index] ?? 0;
      return Number.isFinite(value) && Math.abs(value) > padProfiles.standard.deadZone ? Math.max(-1, Math.min(1, value)) : 0;
    };
    for (const [field, index] of [['leftX', 0], ['leftY', 1], ['rightX', 2], ['rightY', 3]] as const) {
      const value = axis(index);
      if (Math.abs(value) > Math.abs(result[field])) result[field] = value;
    }
  }
  return result;
}

export function padActionDown(pad: PadSnapshot, action: Action, bindings = padProfiles.standard.buttons): boolean {
  const button = bindings[action];
  if (button && pad.buttons.has(button)) return true;
  if (action === 'walkLeft') return pad.leftX < 0;
  if (action === 'walkRight') return pad.leftX > 0;
  if (action === 'aimUp') return pad.leftY < 0;
  if (action === 'aimDown') return pad.leftY > 0;
  return false;
}

export function padInUse(pad: PadSnapshot): boolean {
  return pad.buttons.size > 0 || !!(pad.leftX || pad.leftY || pad.rightX || pad.rightY);
}