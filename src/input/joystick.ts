import type { Action } from './bindings';

export type JoystickKind = 'standard' | 'arcade' | 'flight' | 'generic';
export interface AxisMap { index: number; invert: boolean; center: number; min: number; max: number }
export interface AxisActionMap extends AxisMap { direction: -1 | 1 }
export interface DeviceProfile {
  key: string;
  name: string;
  kind: JoystickKind;
  buttons: Partial<Record<Action, number[]>>;
  axisActions?: Partial<Record<Action, AxisActionMap>>;
  hatActions?: Partial<Record<Action, number[]>>;
  axes: { walk?: AxisMap; aimY?: AxisMap; aimX?: AxisMap; twist?: AxisMap; throttle?: AxisMap };
  hat?: { axis: number; values: number[]; rest: number };
  deadZone: number;
  aimMode: 'rate' | 'point';
  buttonCount?: number;
  axisCount?: number;
}

export interface JoystickSnapshot {
  actions: Set<Action>;
  deviceKey: string | null;
  deviceKind: JoystickKind | 'standard' | null;
  walk: number;
  aim: number | null;
  aimVectorX: number;
  aimVectorY: number;
  aimPoint: boolean;
  throttle: number | null;
}

export function browserFamily(): string {
  if (cachedBrowserFamily) return cachedBrowserFamily;
  if (typeof navigator === 'undefined') return 'unknown';
  const agent = navigator.userAgent;
  cachedBrowserFamily = /firefox/i.test(agent) ? 'gecko' : /edg\//i.test(agent) ? 'edge'
    : /chrome|chromium|crios/i.test(agent) ? 'chromium' : /safari/i.test(agent) ? 'webkit' : 'other';
  return cachedBrowserFamily;
}

let cachedBrowserFamily = '';
const deviceKeys = new Map<string, string>();
export function deviceProfileKey(id: string): string {
  let key = deviceKeys.get(id);
  if (!key) { key = `${browserFamily()}|${id}`; deviceKeys.set(id, key); }
  return key;
}

let lastUsedDevice: { key: string; standard: boolean } | null = null;
export function markLastUsedDevice(key: string | null, standard = false): void {
  lastUsedDevice = key ? { key, standard } : null;
}
export function getLastUsedDevice(): { key: string; standard: boolean } | null { return lastUsedDevice; }
export function joystickLabel(id: string): string {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++) hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  return (hash >>> 0).toString(16).slice(-4).toUpperCase();
}

const promptedDevices = new Set<string>();
export function claimJoystickPrompt(key: string): boolean {
  if (promptedDevices.has(key)) return false;
  promptedDevices.add(key);
  return true;
}

export function resetJoystickSnapshot(snapshot: JoystickSnapshot): void {
  snapshot.actions.clear();
  snapshot.deviceKey = null;
  snapshot.deviceKind = null;
  snapshot.walk = 0;
  snapshot.aim = null;
  snapshot.aimVectorX = 0;
  snapshot.aimVectorY = 0;
  snapshot.aimPoint = false;
  snapshot.throttle = null;
}

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function cleanAxisMap(value: unknown): AxisMap | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const axis = value as Record<string, unknown>;
  const index = axis.index;
  const min = finite(axis.min, NaN); const center = finite(axis.center, NaN); const max = finite(axis.max, NaN);
  if (!Number.isInteger(index) || (index as number) < 0 || (index as number) > 31 || !Number.isFinite(min) || !Number.isFinite(center) || !Number.isFinite(max) || min >= max || center < min || center > max) return undefined;
  return { index: index as number, invert: axis.invert === true, center, min, max };
}

export function sanitizeDeviceProfiles(value: unknown, validActions: readonly Action[]): Record<string, DeviceProfile> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const entries = Object.entries(value as Record<string, unknown>);
  const profiles: Record<string, DeviceProfile> = {};
  for (const [storageKey, value] of entries.slice(-8)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const record = value as Record<string, unknown>;
    const key = typeof record.key === 'string' && record.key.length <= 256 ? record.key : storageKey;
    if (!key || key.length > 256 || key !== storageKey) continue;
    const axesRecord = record.axes && typeof record.axes === 'object' && !Array.isArray(record.axes) ? record.axes as Record<string, unknown> : {};
    const axes: DeviceProfile['axes'] = {};
    for (const name of ['walk', 'aimY', 'aimX', 'twist', 'throttle'] as const) {
      const map = cleanAxisMap(axesRecord[name]);
      if (map) axes[name] = map;
    }
    const buttonRecord = record.buttons && typeof record.buttons === 'object' && !Array.isArray(record.buttons) ? record.buttons as Record<string, unknown> : {};
    const buttons: DeviceProfile['buttons'] = {};
    for (const action of validActions) {
      const indices = buttonRecord[action];
      if (Array.isArray(indices)) {
        const clean = [...new Set(indices.filter((index): index is number => Number.isInteger(index) && index >= 0 && index < 128))].slice(0, 16);
        if (clean.length) buttons[action] = clean;
      }
    }
    const axisActionRecord = record.axisActions && typeof record.axisActions === 'object' && !Array.isArray(record.axisActions) ? record.axisActions as Record<string, unknown> : {};
    const axisActions: DeviceProfile['axisActions'] = {};
    for (const action of validActions) {
      const map = cleanAxisMap(axisActionRecord[action]);
      const direction = (axisActionRecord[action] as Record<string, unknown> | undefined)?.direction;
      if (map && (direction === -1 || direction === 1)) axisActions[action] = { ...map, direction };
    }
    const hatActionRecord = record.hatActions && typeof record.hatActions === 'object' && !Array.isArray(record.hatActions) ? record.hatActions as Record<string, unknown> : {};
    const hatActions: DeviceProfile['hatActions'] = {};
    for (const action of validActions) {
      const indices = hatActionRecord[action];
      if (Array.isArray(indices)) {
        const clean = [...new Set(indices.filter((index): index is number => Number.isInteger(index) && index >= 0 && index < 8))].slice(0, 8);
        if (clean.length) hatActions[action] = clean;
      }
    }
    const hatRecord = record.hat && typeof record.hat === 'object' && !Array.isArray(record.hat) ? record.hat as Record<string, unknown> : null;
    let hat: DeviceProfile['hat'];
    if (hatRecord && Number.isInteger(hatRecord.axis) && (hatRecord.axis as number) >= 0 && (hatRecord.axis as number) <= 31 && Array.isArray(hatRecord.values)) {
      const values = hatRecord.values.filter((item): item is number => typeof item === 'number' && Number.isFinite(item)).slice(0, 8);
      const rest = finite(hatRecord.rest, NaN);
      if (values.length === 8 && Number.isFinite(rest)) hat = { axis: hatRecord.axis as number, values, rest };
    }
    if (!Object.keys(buttons).length && !Object.keys(axisActions).length && !Object.keys(hatActions).length && !Object.keys(axes).length && !hat) continue;
    const profile: DeviceProfile = {
      key, name: typeof record.name === 'string' ? record.name.slice(0, 100) : key.split('|').at(-1) ?? key,
      kind: record.kind === 'standard' || record.kind === 'arcade' || record.kind === 'flight' ? record.kind : 'generic',
      buttons, axes, deadZone: Math.max(0.05, Math.min(0.6, finite(record.deadZone, 0.18))),
      ...(Object.keys(axisActions).length ? { axisActions } : {}), ...(Object.keys(hatActions).length ? { hatActions } : {}),
      aimMode: record.aimMode === 'point' ? 'point' : 'rate',
      ...(hat ? { hat } : {}),
      ...(Number.isInteger(record.buttonCount) && (record.buttonCount as number) >= 0 ? { buttonCount: record.buttonCount as number } : {}),
      ...(Number.isInteger(record.axisCount) && (record.axisCount as number) >= 0 ? { axisCount: record.axisCount as number } : {}),
    };
    profiles[key] = profile;
  }
  return profiles;
}

function normalizeAxis(raw: number, map: AxisMap): number {
  const value = Number.isFinite(raw) ? raw : map.center;
  const normalized = value >= map.center
    ? (value - map.center) / Math.max(0.0001, map.max - map.center)
    : (value - map.center) / Math.max(0.0001, map.center - map.min);
  return Math.max(-1, Math.min(1, map.invert ? -normalized : normalized));
}

function deadZone(value: number, threshold: number): number {
  const absolute = Math.abs(value);
  return absolute <= threshold ? 0 : Math.sign(value) * (absolute - threshold) / (1 - threshold);
}

function quantizeAim(value: number): number { return Math.max(-1, Math.min(1, Math.round(value * 2) / 2)); }

const HAT_ACTIONS: readonly (readonly Action[])[] = [
  ['aimUp'], ['aimUp', 'walkRight'], ['walkRight'], ['aimDown', 'walkRight'],
  ['aimDown'], ['aimDown', 'walkLeft'], ['walkLeft'], ['aimUp', 'walkLeft'],
];

function readHat(value: number, hat: NonNullable<DeviceProfile['hat']>): number {
  const restDistance = Math.abs(value - hat.rest);
  let nearest = -1; let nearestDistance = Infinity;
  for (let index = 0; index < hat.values.length; index++) {
    const distance = Math.abs(value - hat.values[index]!);
    if (distance < nearestDistance) { nearest = index; nearestDistance = distance; }
  }
  if (nearest < 0 || nearestDistance >= restDistance) return -1;
  return nearest;
}

function applyHatDirection(nearest: number, actions: Set<Action>): void {
  if (nearest < 0 || nearest >= HAT_ACTIONS.length) return;
  for (const action of HAT_ACTIONS[nearest]!) actions.add(action);
}

export function applyCalibratedJoysticks(
  devices: readonly (Gamepad | null)[], profiles: Readonly<Record<string, DeviceProfile>>, validActions: readonly Action[],
  result: JoystickSnapshot, onUncalibrated?: (key: string, name: string) => void,
): void {
  for (const pad of devices) {
    if (!pad?.connected) continue;
    const key = deviceProfileKey(pad.id);
    const profile = profiles[key];
    if (!profile) {
      if (pad.mapping !== 'standard') onUncalibrated?.(key, pad.id);
      continue;
    }
    if ((profile.buttonCount !== undefined && profile.buttonCount !== pad.buttons.length) || (profile.axisCount !== undefined && profile.axisCount !== pad.axes.length)) {
      onUncalibrated?.(key, pad.id);
      continue;
    }
    const actionsBefore = result.actions.size;
    const walkBefore = result.walk;
    const aimBefore = result.aim;
    const pointBefore = result.aimPoint;
    for (const action of validActions) {
      for (const index of profile.buttons[action] ?? []) {
        const button = pad.buttons[index];
        if (button && (button.pressed || button.value >= 0.5)) result.actions.add(action);
      }
    }
    const hatDirection = profile.hat && pad.axes[profile.hat.axis] !== undefined ? readHat(pad.axes[profile.hat.axis]!, profile.hat) : -1;
    applyHatDirection(hatDirection, result.actions);
    if (hatDirection >= 0) {
      for (const action of validActions) if (profile.hatActions?.[action]?.includes(hatDirection)) result.actions.add(action);
    }
    for (const action of validActions) {
      const map = profile.axisActions?.[action];
      if (map && pad.axes[map.index] !== undefined && normalizeAxis(pad.axes[map.index]!, map) * map.direction >= 0.6) result.actions.add(action);
    }
    const walkMap = profile.axes.walk;
    if (walkMap && pad.axes[walkMap.index] !== undefined) {
      const value = deadZone(normalizeAxis(pad.axes[walkMap.index]!, walkMap), profile.deadZone);
      if (Math.abs(value) > Math.abs(result.walk)) result.walk = value;
    }
    const aimXMap = profile.axes.aimX;
    const aimYMap = profile.axes.aimY;
    let aimX = aimXMap && pad.axes[aimXMap.index] !== undefined ? normalizeAxis(pad.axes[aimXMap.index]!, aimXMap) : 0;
    let aimY = aimYMap && pad.axes[aimYMap.index] !== undefined ? normalizeAxis(pad.axes[aimYMap.index]!, aimYMap) : 0;
    if (aimXMap && aimYMap) {
      const magnitude = Math.hypot(aimX, aimY);
      if (magnitude <= profile.deadZone) { aimX = 0; aimY = 0; }
      else {
        const scaled = (magnitude - profile.deadZone) / (magnitude * (1 - profile.deadZone));
        aimX *= scaled; aimY *= scaled;
      }
    } else {
      if (aimXMap) aimX = deadZone(aimX, profile.deadZone);
      if (aimYMap) aimY = deadZone(aimY, profile.deadZone);
    }
    if (profile.aimMode === 'point' && aimXMap && aimYMap && Math.hypot(aimX, aimY) > 0) {
      if (!result.aimPoint || Math.hypot(aimX, aimY) > Math.hypot(result.aimVectorX, result.aimVectorY)) {
        result.aimVectorX = aimX; result.aimVectorY = aimY; result.aimPoint = true;
      }
    } else {
      const rateAxis = profile.axes.twist && pad.axes[profile.axes.twist.index] !== undefined
        ? deadZone(normalizeAxis(pad.axes[profile.axes.twist.index]!, profile.axes.twist), profile.deadZone)
        : aimY;
      if (Math.abs(rateAxis) > Math.abs(result.aim ?? 0)) result.aim = quantizeAim(rateAxis);
    }
    if (profile.axes.throttle && pad.axes[profile.axes.throttle.index] !== undefined && result.throttle === null) {
      const map = profile.axes.throttle;
      let value = Math.max(0, Math.min(1, (pad.axes[map.index]! - map.min) / Math.max(0.0001, map.max - map.min)));
      if (map.invert) value = 1 - value;
      result.throttle = value;
    }
    if (result.deviceKey === null && (result.actions.size > actionsBefore || result.walk !== walkBefore || result.aim !== aimBefore || (!pointBefore && result.aimPoint))) {
      result.deviceKey = key;
      result.deviceKind = pad.mapping === 'standard' ? profile.kind : profile.kind;
    }
  }
}