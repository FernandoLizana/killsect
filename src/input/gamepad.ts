import type { Action, ControlSettings } from './bindings';
import { applyCalibratedJoysticks, browserFamily, resetJoystickSnapshot, type DeviceProfile, type JoystickSnapshot } from './joystick';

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
const PAD_BUTTON_NAMES = Object.keys(padButtonIndices) as PadButton[];
const EMPTY_PADS: readonly (Gamepad | null)[] = [];

function standardAxis(pad: Gamepad, index: number): number {
  const value = pad.axes[index] ?? 0;
  return Number.isFinite(value) && Math.abs(value) > padProfiles.standard.deadZone ? Math.max(-1, Math.min(1, value)) : 0;
}

export type PadSnapshot = JoystickSnapshot & { buttons: Set<PadButton>; leftX: number; leftY: number; rightX: number; rightY: number };
export function createPadSnapshot(): PadSnapshot {
  return { buttons: new Set(), actions: new Set(), deviceKey: null, deviceKind: null, leftX: 0, leftY: 0, rightX: 0, rightY: 0, walk: 0, aim: null, aimVectorX: 0, aimVectorY: 0, aimPoint: false, throttle: null };
}
export function copyPadSnapshot(source: PadSnapshot, target: PadSnapshot): void {
  target.buttons.clear(); source.buttons.forEach(target.buttons.add, target.buttons);
  target.actions.clear(); source.actions.forEach(target.actions.add, target.actions);
  target.deviceKey = source.deviceKey; target.deviceKind = source.deviceKind;
  target.leftX = source.leftX; target.leftY = source.leftY; target.rightX = source.rightX; target.rightY = source.rightY;
  target.walk = source.walk; target.aim = source.aim; target.aimVectorX = source.aimVectorX; target.aimVectorY = source.aimVectorY;
  target.aimPoint = source.aimPoint; target.throttle = source.throttle;
}
export function padBindingsFor(controls: ControlSettings): PadProfile['buttons'] {
  return { ...padProfiles.standard.buttons, ...controls.padCustom };
}
export function livePads(): readonly (Gamepad | null)[] {
  try { return typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : EMPTY_PADS; }
  catch { return EMPTY_PADS; }
}
export function readStandardPad(live: readonly (Gamepad | null)[], result: PadSnapshot, profiles: Readonly<Record<string, DeviceProfile>> = {}): void {
  result.buttons.clear(); result.actions.clear();
  result.leftX = 0; result.leftY = 0; result.rightX = 0; result.rightY = 0;
  resetJoystickSnapshot(result);
  for (const pad of live) {
    if (!pad?.connected || pad.mapping !== 'standard') continue;
    const key = `${browserFamily()}|${pad.id}`;
    if (profiles[key]) continue;
    let active = false;
    for (const name of PAD_BUTTON_NAMES) {
      const button = pad.buttons[padButtonIndices[name]];
      if (button && (button.pressed || button.value >= 0.35)) { result.buttons.add(name); active = true; }
    }
    const leftX = standardAxis(pad, 0); const leftY = standardAxis(pad, 1);
    const rightX = standardAxis(pad, 2); const rightY = standardAxis(pad, 3);
    if (Math.abs(leftX) > Math.abs(result.leftX)) result.leftX = leftX;
    if (Math.abs(leftY) > Math.abs(result.leftY)) result.leftY = leftY;
    if (Math.abs(rightX) > Math.abs(result.rightX)) result.rightX = rightX;
    if (Math.abs(rightY) > Math.abs(result.rightY)) result.rightY = rightY;
    if (leftX || leftY || rightX || rightY) active = true;
    if (active && result.deviceKey === null) {
      result.deviceKey = `${browserFamily()}|${pad.id}`;
      result.deviceKind = 'standard';
    }
  }
}

export function readJoystickProfiles(live: readonly (Gamepad | null)[], profiles: Readonly<Record<string, DeviceProfile>>, validActions: readonly Action[], result: PadSnapshot, onUncalibrated?: (key: string, name: string) => void): void {
  applyCalibratedJoysticks(live, profiles, validActions, result, onUncalibrated);
}

export function padActionDown(pad: PadSnapshot, action: Action, bindings = padProfiles.standard.buttons): boolean {
  if (pad.actions.has(action)) return true;
  const button = bindings[action];
  if (button && pad.buttons.has(button)) return true;
  if (action === 'walkLeft') return pad.leftX < 0 || pad.walk < 0;
  if (action === 'walkRight') return pad.leftX > 0 || pad.walk > 0;
  if (action === 'aimUp') return pad.leftY < 0;
  if (action === 'aimDown') return pad.leftY > 0;
  return false;
}

export function padInUse(pad: PadSnapshot): boolean {
  return pad.buttons.size > 0 || pad.actions.size > 0 || !!(pad.leftX || pad.leftY || pad.rightX || pad.rightY || pad.walk || pad.aim || pad.aimPoint);
}