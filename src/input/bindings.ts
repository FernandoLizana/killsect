import { padButtonIndices, type PadButton } from './gamepad';
import { sanitizeDeviceProfiles, type DeviceProfile } from './joystick';

export const actions = [
  'walkLeft', 'walkRight', 'aimUp', 'aimDown', 'jump', 'backflip', 'fire', 'precise', 'rally', 'weaponPanel', 'nextWeapon',
  'category1', 'category2', 'category3', 'category4', 'category5', 'category6',
  'fuse1', 'fuse2', 'fuse3', 'fuse4', 'fuse5', 'bounceToggle', 'frame', 'zoomIn', 'zoomOut', 'centerCamera', 'help', 'pause',
] as const;

export type Action = typeof actions[number];
export type ControlProfile = 'artillery' | 'modern' | 'custom';
export type ControlSettings = { profile: ControlProfile; custom?: Partial<Record<Action, string[]>>; padCustom?: Partial<Record<Action, PadButton | null>>; devices?: Record<string, DeviceProfile> };
export type ActionBindings = Record<Action, string[]>;

const artillery: ActionBindings = {
  walkLeft: ['ArrowLeft'], walkRight: ['ArrowRight'], aimUp: ['ArrowUp'], aimDown: ['ArrowDown'], jump: ['Enter'],
  backflip: ['Backspace'], fire: ['Space'], precise: ['ShiftLeft', 'ShiftRight'], rally: ['KeyT'], weaponPanel: ['Tab'], nextWeapon: ['Tab'],
  category1: ['F1'], category2: ['F2'], category3: ['F3'], category4: ['F4'], category5: ['F5'], category6: ['F6'],
  fuse1: ['Digit1'], fuse2: ['Digit2'], fuse3: ['Digit3'], fuse4: ['Digit4'], fuse5: ['Digit5'], bounceToggle: ['KeyB'],
  frame: ['KeyZ'], zoomIn: ['Equal', 'NumpadAdd'], zoomOut: ['Minus', 'NumpadSubtract'], centerCamera: ['Home'], help: ['KeyH'], pause: ['Escape'],
};

const modern: ActionBindings = {
  ...artillery,
  walkLeft: ['KeyA', 'ArrowLeft'], walkRight: ['KeyD', 'ArrowRight'], aimUp: ['KeyQ', 'ArrowUp'], aimDown: ['KeyE', 'ArrowDown'],
  jump: ['KeyW', 'Space'], fire: ['Enter'],
};

const knownCodes = /^(?:Key[A-Z]|Digit[0-9]|Numpad(?:[0-9]|Add|Subtract|Multiply|Divide|Decimal|Enter)|Arrow(?:Left|Right|Up|Down)|Space|Enter|Backspace|Tab|Shift(?:Left|Right)|Home|End|PageUp|PageDown|Insert|Delete|CapsLock|Escape|F(?:[1-9]|10)|Equal|Minus|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash)$/;

export function isKnownKeyCode(code: string): boolean { return knownCodes.test(code); }

export function sanitizeControls(value: unknown, fallback: ControlProfile = 'artillery'): ControlSettings {
  const record = value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const profile: ControlProfile = record.profile === 'artillery' || record.profile === 'modern' || record.profile === 'custom' ? record.profile : fallback;
  const customRecord = record.custom !== null && typeof record.custom === 'object' && !Array.isArray(record.custom)
    ? record.custom as Record<string, unknown>
    : {};
  const custom: Partial<Record<Action, string[]>> = {};
  for (const action of actions) {
    const keys = customRecord[action];
    if (Array.isArray(keys)) custom[action] = [...new Set(keys.filter((key): key is string => typeof key === 'string' && knownCodes.test(key) && (action === 'pause' || key !== 'Escape')))].slice(0, 2);
  }
  const padRecord = record.padCustom !== null && typeof record.padCustom === 'object' && !Array.isArray(record.padCustom)
    ? record.padCustom as Record<string, unknown> : {};
  const padCustom: Partial<Record<Action, PadButton | null>> = {};
  for (const action of actions) {
    const button = padRecord[action];
    if (button === null || (typeof button === 'string' && Object.hasOwn(padButtonIndices, button))) padCustom[action] = button as PadButton | null;
  }
  const devices = sanitizeDeviceProfiles(record.devices, actions);
  return { profile, ...(Object.keys(custom).length ? { custom } : {}), ...(Object.keys(padCustom).length ? { padCustom } : {}), ...(Object.keys(devices).length ? { devices } : {}) };
}

export function bindingsFor(controls: ControlSettings): ActionBindings {
  const base = controls.profile === 'modern' ? modern : artillery;
  const bindings = { ...base };
  if (controls.profile !== 'custom') return bindings;
  for (const action of actions) {
    const override = controls.custom?.[action];
    if (override) bindings[action] = action === 'pause'
      ? [...new Set(['Escape', ...override.filter((code) => code !== 'Escape')])].slice(0, 2)
      : override;
  }
  return bindings;
}

export function codeKeyCode(code: string): number | undefined {
  if (/^Key[A-Z]$/.test(code)) return code.charCodeAt(3);
  if (/^Digit[0-9]$/.test(code)) return code.charCodeAt(5);
  if (/^F(?:[1-9]|10)$/.test(code)) return 111 + Number(code.slice(1));
  if (/^Numpad[0-9]$/.test(code)) return 96 + Number(code.slice(6));
  const values: Record<string, number> = {
    ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Space: 32, Enter: 13, Backspace: 8, Tab: 9,
    ShiftLeft: 16, ShiftRight: 16, Home: 36, End: 35, PageUp: 33, PageDown: 34, Insert: 45, Delete: 46, CapsLock: 20,
    Escape: 27, Equal: 187, Minus: 189, BracketLeft: 219, BracketRight: 221, Backslash: 220, Semicolon: 186, Quote: 222,
    Backquote: 192, Comma: 188, Period: 190, Slash: 191, NumpadAdd: 107, NumpadSubtract: 109, NumpadMultiply: 106,
    NumpadDivide: 111, NumpadDecimal: 110, NumpadEnter: 13,
  };
  return values[code];
}