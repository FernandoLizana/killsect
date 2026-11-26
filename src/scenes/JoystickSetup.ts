import Phaser from 'phaser';
import { saveSettings, state } from '../config/matchConfig';
import { actions, type Action } from '../input/bindings';
import { livePads } from '../input/gamepad';
import { AxisMap, AxisActionMap, DeviceProfile, deviceProfileKey, sanitizeDeviceProfiles } from '../input/joystick';
import { t, type TextKey } from '../i18n';
import { textStyle } from '../ui/theme';

type WizardStep = 'pick' | 'center' | 'range' | 'bind' | 'tune';
type InputHit = { kind: 'button'; index: number } | { kind: 'axis'; index: number; direction: -1 | 1 } | { kind: 'hat'; axis: number; value: number };
type Conflict = { action: Action; other: Action; input: InputHit };
type WizardButton = { text: Phaser.GameObjects.Text; zone: Phaser.GameObjects.Zone; handler: () => void };

const BIND_ACTIONS: readonly Action[] = [
  'walkLeft', 'walkRight', 'aimUp', 'aimDown', 'fire', 'jump', 'backflip', 'weaponPanel', 'nextWeapon', 'precise', 'frame', 'pause', 'help',
];
const ACTION_LABELS: Partial<Record<Action, TextKey>> = {
  walkLeft: 'controlMove', walkRight: 'controlMoveRight', aimUp: 'controlAimUp', aimDown: 'controlAimDown', fire: 'controlFire',
  jump: 'controlJump', backflip: 'controlBackflip', weaponPanel: 'controlWeaponPanel', nextWeapon: 'controlNextWeapon',
  precise: 'controlPrecise', frame: 'controlFrame', pause: 'controlPause', help: 'controlHelp',
};
const CARDINALS: readonly Action[] = ['aimUp', 'walkRight', 'aimDown', 'walkLeft'];
const BUTTON_X = [180, 430, 680, 930, 1180, 1430, 1680] as const;
const BUTTON_WIDTH = 205;

function safeDeviceId(id: string): string {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++) hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  return (hash >>> 0).toString(16).slice(-4).toUpperCase();
}

function guessKind(pad: Gamepad): DeviceProfile['kind'] {
  if (pad.axes.length <= 2 && pad.buttons.length >= 6) return 'arcade';
  if (pad.axes.length >= 3 && pad.axes.some((axis) => Math.abs(axis) >= 0.8)) return 'flight';
  return 'generic';
}

function actionLabel(action: Action): string {
  const key = ACTION_LABELS[action];
  return key ? t(key) : action;
}

export class JoystickSetup extends Phaser.Scene {
  private caller = 'Options';
  private devices: readonly (Gamepad | null)[] = [];
  private selectedIndex = -1;
  private step: WizardStep = 'pick';
  private profile: DeviceProfile | null = null;
  private headline!: Phaser.GameObjects.Text;
  private instruction!: Phaser.GameObjects.Text;
  private deviceList!: Phaser.GameObjects.Text;
  private actionName!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private rawLabels!: Phaser.GameObjects.Text;
  private rawBars!: Phaser.GameObjects.Graphics;
  private testGraphics!: Phaser.GameObjects.Graphics;
  private buttons: WizardButton[] = [];
  private centerElapsed = 0;
  private rangeElapsed = 0;
  private bindElapsed = 0;
  private axisRest: number[] = [];
  private axisMin: number[] = [];
  private axisMax: number[] = [];
  private axisValueSets: Set<number>[] = [];
  private centerSums: number[] = [];
  private centerSamples = 0;
  private previousButtons: boolean[] = [];
  private previousAxes: number[] = [];
  private bindIndex = 0;
  private invertIndex = 0;
  private conflict: Conflict | null = null;
  private hatAxis = -1;
  private hatObserved: Partial<Record<Action, number>> = {};
  private toastText = '';
  private deviceSignature = '';

  constructor() { super('JoystickSetup'); }

  init(data: { caller?: string }): void {
    this.caller = data.caller ?? 'Options';
    this.step = 'pick'; this.selectedIndex = -1; this.profile = null; this.bindIndex = 0; this.conflict = null;
    this.toastText = ''; this.hatObserved = {}; this.hatAxis = -1; this.deviceSignature = '';
  }

  create(): void {
    this.add.rectangle(960, 540, 1920, 1080, 0x080b14, 0.97);
    this.add.graphics().fillStyle(0x0b1220, 0.96).fillRect(90, 50, 1740, 970)
      .lineStyle(4, 0x5a3d2b).strokeRect(90, 50, 1740, 970).lineStyle(1, 0x9cae8c, 0.8).strokeRect(98, 58, 1724, 954);
    this.add.text(960, 95, t('joystickSetup'), { ...textStyle(54, { title: true, color: '#72e0cb' }) }).setOrigin(0.5);
    this.headline = this.add.text(960, 160, '', textStyle(25, { color: '#ffe080' })).setOrigin(0.5);
    this.instruction = this.add.text(960, 205, '', textStyle(22, { color: '#e5eaf2' })).setOrigin(0.5);
    this.deviceList = this.add.text(960, 270, '', { ...textStyle(19, { color: '#aab6c8' }), align: 'center', fixedWidth: 1400 }).setOrigin(0.5);
    this.actionName = this.add.text(960, 325, '', { ...textStyle(30, { color: '#ffe080' }), backgroundColor: '#253d55', padding: { x: 16, y: 8 } }).setOrigin(0.5);
    this.rawLabels = this.add.text(475, 390, '', { ...textStyle(12, { color: '#aab6c8' }), align: 'right', lineSpacing: 4, fixedWidth: 105 }).setOrigin(1, 0);
    this.rawBars = this.add.graphics();
    this.testGraphics = this.add.graphics();
    this.status = this.add.text(960, 860, '', textStyle(21, { color: '#ffe080' })).setOrigin(0.5);
    for (let index = 0; index < BUTTON_X.length; index++) {
      const text = this.add.text(BUTTON_X[index]!, 970, '', { ...textStyle(19, { color: '#fff2c9' }), backgroundColor: '#253d55', padding: { x: 10, y: 12 }, fixedWidth: BUTTON_WIDTH, align: 'center' }).setOrigin(0.5);
      const zone = this.add.zone(BUTTON_X[index]!, 970, BUTTON_WIDTH, 62).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.buttons[index]?.handler());
      this.buttons.push({ text, zone, handler: () => undefined });
    }
    const keyboard = this.input.keyboard;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && this.step !== 'bind') { event.preventDefault(); this.finish(false); }
    };
    keyboard?.on('keydown', onKey);
    this.events.once('shutdown', () => keyboard?.off('keydown', onKey));
    if (this.caller === 'Game') {
      const game = this.scene.get('Game') as Phaser.Scene;
      game.events.emit('joystick-wizard-open');
    }
    this.devices = this.currentDevices();
    this.updateDeviceSelection();
    this.updateView();
  }

  update(_time: number, delta: number): void {
    this.devices = this.currentDevices();
    this.refreshConnectedDevice();
    const pad = this.selectedPad();
    if (pad) {
      this.drawRawBars(pad);
      this.detectPause(pad);
      if (this.step === 'center') this.sampleCenter(pad, delta);
      else if (this.step === 'range') this.sampleRange(pad, delta);
      else if (this.step === 'bind') this.listenForBinding(pad, delta);
      else if (this.step === 'tune') this.drawTest(pad);
      this.rememberRawState(pad);
    } else {
      this.rawBars.clear(); this.testGraphics.clear();
    }
    this.updateView();
  }

  private currentDevices(): readonly (Gamepad | null)[] {
    if (this.caller === 'Game') {
      const game = this.scene.get('Game') as Phaser.Scene & { getPolledGamepads?: () => readonly (Gamepad | null)[] };
      const devices = game.getPolledGamepads?.();
      if (devices) return devices;
    }
    return livePads();
  }

  private connectedDevices(): Gamepad[] {
    const result: Gamepad[] = [];
    for (const pad of this.devices) if (pad?.connected) result.push(pad);
    return result;
  }

  private selectedPad(): Gamepad | null {
    for (const pad of this.devices) if (pad?.connected && pad.index === this.selectedIndex) return pad;
    return null;
  }

  private refreshConnectedDevice(): void {
    let signature = '';
    for (const pad of this.devices) if (pad?.connected) signature += `${pad.index}:${pad.id.length}:${pad.id};`;
    if (signature === this.deviceSignature) return;
    this.deviceSignature = signature;
    const wasSelected = this.selectedIndex;
    if (!this.selectedPad()) this.selectedIndex = this.connectedDevices()[0]?.index ?? -1;
    if (wasSelected !== this.selectedIndex && this.step !== 'pick') { this.step = 'pick'; this.profile = null; this.status.setText(t('joystickNoDevice')); }
    this.updateDeviceSelection();
  }

  private updateDeviceSelection(direction = 0): void {
    const connected = this.connectedDevices();
    if (connected.length && (direction || !connected.some((pad) => pad.index === this.selectedIndex))) {
      let position = connected.findIndex((pad) => pad.index === this.selectedIndex);
      position = position < 0 ? 0 : (position + direction + connected.length) % connected.length;
      this.selectedIndex = connected[position]!.index;
      this.prepareRawState(connected[position]!);
    }
    const selected = this.selectedPad();
    const rows = connected.map((pad) => {
      const marker = pad.index === this.selectedIndex ? '▶ ' : '  ';
      const kind = guessKind(pad);
      const kindKey: TextKey = kind === 'arcade' ? 'joystickKindArcade' : kind === 'flight' ? 'joystickKindFlight' : 'joystickKindGeneric';
      return `${marker}${t('joystick')} · ${safeDeviceId(pad.id)} · ${t(kindKey)} · ${pad.buttons.length} ${t('joystickButton').toLowerCase()} · ${pad.axes.length} ${t('joystickAxis').toLowerCase()}`;
    });
    this.deviceList.setText(`${t('joystickDevices')}\n${rows.length ? rows.join('\n') : t('joystickNoDevice')}`);
    if (selected) this.status.setText(`${t('joystick')}: ${safeDeviceId(selected.id)}`);
    this.updateView();
  }

  private prepareRawState(pad: Gamepad): void {
    this.previousButtons.length = pad.buttons.length;
    this.previousAxes.length = pad.axes.length;
    for (let index = 0; index < pad.buttons.length; index++) {
      const button = pad.buttons[index];
      this.previousButtons[index] = !!button && (button.pressed || button.value >= 0.5);
    }
    for (let index = 0; index < pad.axes.length; index++) this.previousAxes[index] = pad.axes[index] ?? 0;
  }

  private startCalibration(): void {
    const pad = this.selectedPad();
    if (!pad) return;
    const key = deviceProfileKey(pad.id);
    this.profile = {
      key, name: `${t('joystick')} ${safeDeviceId(pad.id)}`, kind: guessKind(pad), buttons: {}, axes: {}, deadZone: 0.18,
      aimMode: 'rate', buttonCount: pad.buttons.length, axisCount: pad.axes.length,
    };
    this.hatAxis = -1; this.hatObserved = {}; this.bindIndex = 0; this.conflict = null;
    this.centerElapsed = 0; this.centerSamples = 0;
    this.centerSums = Array.from({ length: pad.axes.length }, () => 0);
    this.axisRest = Array.from({ length: pad.axes.length }, () => 0);
    this.axisMin = Array.from({ length: pad.axes.length }, () => Infinity);
    this.axisMax = Array.from({ length: pad.axes.length }, () => -Infinity);
    this.axisValueSets = Array.from({ length: pad.axes.length }, () => new Set<number>());
    this.prepareRawState(pad);
    this.step = 'center'; this.status.setText('');
    this.updateView();
  }

  private sampleCenter(pad: Gamepad, delta: number): void {
    if (!this.profile || pad.index !== this.selectedIndex) return;
    this.centerElapsed += delta; this.centerSamples++;
    for (let index = 0; index < pad.axes.length; index++) this.centerSums[index] = this.centerSums[index]! + (pad.axes[index] ?? 0);
    if (this.centerElapsed >= 1500) {
      for (let index = 0; index < this.axisRest.length; index++) {
        this.axisRest[index] = this.centerSums[index]! / Math.max(1, this.centerSamples);
        this.axisMin[index] = this.axisRest[index]!; this.axisMax[index] = this.axisRest[index]!;
      }
      this.step = 'range'; this.rangeElapsed = 0; this.prepareRawState(pad); this.updateView();
    }
  }

  private sampleRange(pad: Gamepad, delta: number): void {
    this.rangeElapsed += delta;
    for (let index = 0; index < pad.axes.length; index++) {
      const value = pad.axes[index] ?? 0;
      this.axisMin[index] = Math.min(this.axisMin[index]!, value);
      this.axisMax[index] = Math.max(this.axisMax[index]!, value);
      this.axisValueSets[index]!.add(Math.round(value * 100) / 100);
    }
  }

  private finishRange(): void {
    const pad = this.selectedPad();
    if (!pad) return;
    this.hatAxis = -1;
    for (let index = 0; index < this.axisValueSets.length; index++) {
      const values = this.candidateHatValues(index);
      if (values.length === 8) { this.hatAxis = index; break; }
    }
    if (this.profile?.kind === 'flight') {
      for (let index = 0; index < this.axisRest.length; index++) {
        if (Math.abs(this.axisRest[index]!) < 0.8) continue;
        const throttle = this.axisMap(index, this.axisRest[index]! >= this.axisMax[index]! - 0.05);
        this.profile.axes.throttle = throttle;
        break;
      }
    }
    this.step = 'bind'; this.bindIndex = 0; this.bindElapsed = 0; this.prepareRawState(pad); this.updateView();
  }

  private candidateHatValues(axis: number): number[] {
    const values = [...(this.axisValueSets[axis] ?? [])].filter((value) => Math.abs(value - this.axisRest[axis]!) > 0.02);
    return values.length === 8 ? values : [];
  }

  private listenForBinding(pad: Gamepad, delta: number): void {
    if (!this.profile || this.conflict) return;
    this.bindElapsed += delta;
    if (this.bindElapsed >= 10000) { this.skipBinding(); this.status.setText(t('joystickTimedOut')); return; }
    const action = BIND_ACTIONS[this.bindIndex];
    if (!action) { this.finishBindings(); return; }
    let hit: InputHit | null = null;
    for (let index = 0; index < pad.buttons.length; index++) {
      const button = pad.buttons[index];
      const pressed = !!button && (button.pressed || button.value >= 0.5);
      if (pressed && !this.previousButtons[index]) { hit = { kind: 'button', index }; break; }
    }
    if (!hit && this.hatAxis >= 0 && pad.axes[this.hatAxis] !== undefined) {
      const value = pad.axes[this.hatAxis]!;
      const rest = this.axisRest[this.hatAxis]!;
      if (Math.abs(value - rest) > 0.02 && Math.abs(value - this.previousAxes[this.hatAxis]!) > 0.02 && this.candidateHatValues(this.hatAxis).some((candidate) => Math.abs(candidate - value) <= 0.02)) {
        hit = { kind: 'hat', axis: this.hatAxis, value };
      }
    }
    if (!hit) {
      for (let index = 0; index < pad.axes.length; index++) {
        const value = pad.axes[index] ?? 0;
        const difference = value - this.axisRest[index]!;
        if (Math.abs(difference) > 0.6 && Math.abs(this.previousAxes[index]! - this.axisRest[index]!) <= 0.6) {
          hit = { kind: 'axis', index, direction: difference > 0 ? 1 : -1 }; break;
        }
      }
    }
    if (hit) this.acceptInput(action, hit);
  }

  private acceptInput(action: Action, input: InputHit): void {
    const other = this.findConflict(action, input);
    if (other) { this.conflict = { action, other, input }; this.updateView(); return; }
    this.storeInput(action, input);
    this.advanceBinding();
  }

  private findConflict(action: Action, input: InputHit): Action | null {
    if (!this.profile) return null;
    if (input.kind === 'button') {
      for (const other of BIND_ACTIONS) if (other !== action && this.profile.buttons[other]?.includes(input.index)) return other;
    } else if (input.kind === 'axis') {
      for (const other of BIND_ACTIONS) {
        if (other === action) continue;
        const map = this.profile.axisActions?.[other];
        if (map && map.index === input.index && map.direction === input.direction) return other;
      }
    } else {
      const index = this.profile.hat?.values.findIndex((value) => Math.abs(value - input.value) <= 0.02) ?? -1;
      if (index >= 0) for (const other of BIND_ACTIONS) if (other !== action && this.profile.hatActions?.[other]?.includes(index)) return other;
    }
    return null;
  }

  private storeInput(action: Action, input: InputHit): void {
    if (!this.profile) return;
    if (input.kind === 'button') {
      const buttons = this.profile.buttons[action] ?? [];
      if (!buttons.includes(input.index)) this.profile.buttons[action] = [...buttons, input.index];
    } else if (input.kind === 'hat') {
      this.hatObserved[action] = input.value;
      this.buildHatProfile(input.axis);
      const index = this.profile.hat?.values.findIndex((value) => Math.abs(value - input.value) <= 0.02) ?? -1;
      if (index >= 0 && !CARDINALS.includes(action)) {
        const indices = this.profile.hatActions?.[action] ?? [];
        if (!indices.includes(index)) this.profile.hatActions = { ...this.profile.hatActions, [action]: [...indices, index] };
      }
    } else {
      const map = this.axisMap(input.index, false);
      const expected = action === 'walkLeft' || action === 'aimUp' ? -1 : 1;
      map.invert = input.direction !== expected;
      if (action === 'walkLeft' || action === 'walkRight') this.profile.axes.walk = map;
      else if (action === 'aimUp' || action === 'aimDown') {
        if (this.profile.kind === 'flight' && input.index >= 2) this.profile.axes.twist = map;
        else this.profile.axes.aimY = map;
      } else {
        const axisMap: AxisActionMap = { ...map, invert: false, direction: input.direction };
        this.profile.axisActions = { ...this.profile.axisActions, [action]: axisMap };
      }
    }
    this.status.setText(this.inputGlyph(input));
  }

  private axisMap(index: number, invert: boolean): AxisMap {
    return { index, invert, center: this.axisRest[index] ?? 0, min: this.axisMin[index] ?? -1, max: this.axisMax[index] ?? 1 };
  }

  private buildHatProfile(axis: number): void {
    if (!this.profile) return;
    const candidates = this.candidateHatValues(axis);
    if (candidates.length !== 8) return;
    const ordered = [...candidates].sort((a, b) => a - b);
    const observed = this.hatObserved;
    const up = observed.aimUp; const right = observed.walkRight;
    let values = ordered;
    if (up !== undefined && right !== undefined) {
      const upIndex = ordered.findIndex((value) => Math.abs(value - up) <= 0.02);
      const rightIndex = ordered.findIndex((value) => Math.abs(value - right) <= 0.02);
      if (upIndex >= 0 && rightIndex >= 0) {
        const ascendingClockwise = (rightIndex - upIndex + 8) % 8 === 2;
        values = Array.from({ length: 8 }, (_value, index) => ordered[(upIndex + (ascendingClockwise ? index : -index) + 16) % 8]!);
        for (const action of CARDINALS) {
          const target = action === 'aimUp' ? 0 : action === 'walkRight' ? 2 : action === 'aimDown' ? 4 : 6;
          const raw = observed[action];
          if (raw !== undefined) values[target] = raw;
        }
      }
    }
    this.profile.hat = { axis, values, rest: this.axisRest[axis]! };
  }

  private inputGlyph(input: InputHit): string {
    if (input.kind === 'button') return `B${input.index + 1}`;
    if (input.kind === 'axis') return `${t('joystickAxis')} ${input.index + 1}${input.direction > 0 ? '+' : '−'}`;
    return `${t('joystickHat')} ${Math.round(input.value * 100) / 100}`;
  }

  private advanceBinding(): void {
    this.bindIndex++; this.bindElapsed = 0; this.conflict = null;
    if (this.bindIndex >= BIND_ACTIONS.length) this.finishBindings();
    this.prepareRawState(this.selectedPad()!);
    this.updateView();
  }

  private skipBinding(): void {
    this.bindIndex++; this.bindElapsed = 0; this.conflict = null;
    if (this.bindIndex >= BIND_ACTIONS.length) this.finishBindings();
    this.prepareRawState(this.selectedPad()!);
    this.updateView();
  }

  private finishBindings(): void {
    if (this.profile?.aimMode === 'point' && !this.profile.axes.aimX) {
      this.profile.axes.aimX = this.profile.axes.walk ?? this.axisMap(Math.max(0, this.profile.axes.aimY?.index === 0 ? 1 : 0), false);
    }
    this.step = 'tune'; this.conflict = null; this.updateView();
  }

  private swapConflict(): void {
    if (!this.profile || !this.conflict) return;
    const { action, other, input } = this.conflict;
    if (input.kind === 'button') {
      this.profile.buttons[other] = this.profile.buttons[other]?.filter((index) => index !== input.index);
      if (!this.profile.buttons[other]?.length) delete this.profile.buttons[other];
    } else if (input.kind === 'axis') {
      delete this.profile.axisActions?.[other];
    } else {
      const index = this.profile.hat?.values.findIndex((value) => Math.abs(value - input.value) <= 0.02) ?? -1;
      if (index >= 0) this.profile.hatActions = { ...this.profile.hatActions, [other]: this.profile.hatActions?.[other]?.filter((item) => item !== index) };
    }
    this.conflict = null; this.storeInput(action, input); this.advanceBinding();
  }

  private previousBinding(): void {
    if (this.bindIndex <= 0) { this.step = 'range'; this.updateView(); return; }
    this.bindIndex--; this.bindElapsed = 0; this.conflict = null;
    const action = BIND_ACTIONS[this.bindIndex]!;
    if (this.profile) {
      delete this.profile.buttons[action]; delete this.profile.axisActions?.[action]; delete this.profile.hatActions?.[action];
      if (action === 'walkLeft' || action === 'walkRight') delete this.profile.axes.walk;
      if (action === 'aimUp' || action === 'aimDown') { delete this.profile.axes.aimY; delete this.profile.axes.twist; }
      delete this.hatObserved[action];
    }
    this.updateView();
  }

  private toggleInvert(): void {
    if (!this.profile) return;
    const maps: AxisMap[] = [];
    for (const key of ['walk', 'aimY', 'aimX', 'twist', 'throttle'] as const) if (this.profile.axes[key]) maps.push(this.profile.axes[key]!);
    for (const action of BIND_ACTIONS) if (this.profile.axisActions?.[action]) maps.push(this.profile.axisActions[action]!);
    if (!maps.length) { this.status.setText(t('controlsEmpty')); return; }
    const map = maps[this.invertIndex % maps.length]!;
    map.invert = !map.invert;
    this.invertIndex = (this.invertIndex + 1) % maps.length;
    this.status.setText(`${t('joystickInvert')} · ${t('joystickAxis')} ${map.index + 1}`);
  }

  private adjustDeadZone(amount: number): void {
    if (this.profile) this.profile.deadZone = Math.max(0.05, Math.min(0.6, Math.round((this.profile.deadZone + amount) * 100) / 100));
    this.updateView();
  }

  private toggleAimMode(): void {
    if (!this.profile) return;
    this.profile.aimMode = this.profile.aimMode === 'rate' ? 'point' : 'rate';
    if (this.profile.aimMode === 'point' && !this.profile.axes.aimX) this.profile.axes.aimX = this.profile.axes.walk ?? this.axisMap(this.profile.axes.aimY?.index === 0 ? 1 : 0, false);
    this.updateView();
  }

  private resetProfile(): void {
    if (!this.profile) return;
    const devices = { ...state.settings.controls.devices };
    delete devices[this.profile.key];
    state.settings.controls.devices = sanitizeDeviceProfiles(devices, actions);
    saveSettings(); this.profile = null; this.status.setText(t('joystickResetDone'));
  }

  private saveProfile(): void {
    if (!this.profile) return;
    if (this.profile.aimMode === 'point' && !this.profile.axes.aimX) this.profile.axes.aimX = this.profile.axes.walk ?? this.axisMap(0, false);
    const devices = { ...state.settings.controls.devices };
    delete devices[this.profile.key]; devices[this.profile.key] = this.profile;
    state.settings.controls.devices = sanitizeDeviceProfiles(devices, actions);
    saveSettings(); this.status.setText(t('joystickSaved')); this.finish(true);
  }

  private rememberRawState(pad: Gamepad): void {
    for (let index = 0; index < pad.buttons.length; index++) {
      const button = pad.buttons[index]; this.previousButtons[index] = !!button && (button.pressed || button.value >= 0.5);
    }
    for (let index = 0; index < pad.axes.length; index++) this.previousAxes[index] = pad.axes[index] ?? 0;
  }

  private drawRawBars(pad: Gamepad): void {
    this.rawBars.clear();
    const left = 500; const right = 1420; const top = 390;
    this.rawBars.fillStyle(0xffcf6b).fillRect(left, top - 8, 820, 2);
    const buttonCount = pad.buttons.length;
    const labels: string[] = [];
    for (let index = 0; index < buttonCount; index++) {
      const button = pad.buttons[index]!; const y = top + index * 17;
      labels.push(`B${index + 1}  ${button.value.toFixed(2)}`);
      this.rawBars.fillStyle(0x9cae8c, 0.3).fillRect(left, y, 820, 11);
      this.rawBars.fillStyle(button.pressed ? 0x8fd16a : 0x72e0cb, 0.88).fillRect(left, y, 820 * Phaser.Math.Clamp(button.value, 0, 1), 11);
      this.rawBars.fillStyle(0xffffff, 0.35).fillRect(left, y, Math.min(820, (index + 1) * 22), 1);
    }
    const axesTop = top + buttonCount * 17 + 20;
    const axisCount = pad.axes.length;
    for (let index = 0; index < axisCount; index++) {
      const value = pad.axes[index] ?? 0; const y = axesTop + index * 20;
      labels.push(`${t('joystickAxis')} ${index + 1}  ${value.toFixed(2)}`);
      this.rawBars.fillStyle(0x9cae8c, 0.3).fillRect(left, y, 820, 12);
      this.rawBars.fillStyle(0xffcf6b, 0.9).fillRect(left + 410, y, value >= 0 ? 410 * Math.min(value, 1) : 410 * Math.max(value, -1), 12);
      this.rawBars.fillStyle(0xffffff, 0.8).fillRect(left + 405, y - 2, 2, 16);
    }
    this.rawBars.fillStyle(0x72e0cb).fillRect(right, top - 8, 2, axesTop + axisCount * 20 - top + 8);
    this.rawLabels.setText(labels.join('\n'));
  }

  private drawTest(pad: Gamepad): void {
    if (!this.profile) return;
    this.testGraphics.clear();
    const centerX = 960; const centerY = 690;
    const walkMap = this.profile.axes.walk;
    const walk = walkMap ? this.applyDeadZone(this.normalized(pad, walkMap)) : 0;
    const insectX = centerX + Phaser.Math.Clamp(walk, -1, 1) * 180;
    this.testGraphics.lineStyle(3, 0x8fd16a, 0.75).lineBetween(centerX - 200, centerY + 50, centerX + 200, centerY + 50);
    this.testGraphics.fillStyle(0x8fd16a).fillEllipse(insectX, centerY, 48, 28).fillCircle(insectX + 22, centerY - 5, 12);
    let x = 1; let y = 0;
    if (this.profile.aimMode === 'point') {
      const aimX = this.profile.axes.aimX; const aimY = this.profile.axes.aimY;
      x = aimX ? this.applyDeadZone(this.normalized(pad, aimX)) : 1;
      y = aimY ? this.applyDeadZone(this.normalized(pad, aimY)) : 0;
    } else if (this.profile.axes.aimY) y = this.applyDeadZone(this.normalized(pad, this.profile.axes.aimY));
    const length = Math.hypot(x, y) || 1;
    x /= length; y /= length;
    this.testGraphics.lineStyle(4, 0xffcf6b, 0.95).lineBetween(insectX, centerY - 6, insectX + x * 140, centerY - 6 + y * 140);
    this.testGraphics.fillStyle(0xffcf6b).fillCircle(insectX + x * 140, centerY - 6 + y * 140, 7);
    this.testGraphics.lineStyle(1, 0xffffff, 0.7).strokeCircle(centerX, centerY, 200);
  }

  private normalized(pad: Gamepad, map: AxisMap): number {
    const raw = pad.axes[map.index] ?? map.center;
    const value = raw >= map.center ? (raw - map.center) / Math.max(0.0001, map.max - map.center) : (raw - map.center) / Math.max(0.0001, map.center - map.min);
    return Phaser.Math.Clamp(map.invert ? -value : value, -1, 1);
  }

  private applyDeadZone(value: number): number {
    const magnitude = Math.abs(value);
    return magnitude <= (this.profile?.deadZone ?? 0.18) ? 0 : Math.sign(value) * (magnitude - (this.profile?.deadZone ?? 0.18)) / (1 - (this.profile?.deadZone ?? 0.18));
  }

  private setButton(index: number, label: string, handler: () => void, visible = true): void {
    const button = this.buttons[index]!;
    button.text.setText(label).setVisible(visible);
    button.zone.setVisible(visible);
    if (visible && !button.zone.input?.enabled) button.zone.setInteractive({ useHandCursor: true });
    if (!visible) button.zone.disableInteractive();
    button.handler = handler;
  }

  private updateView(): void {
    const stepLabel: TextKey = this.step === 'pick' ? 'joystickStepPick' : this.step === 'center' ? 'joystickStepCenter'
      : this.step === 'range' ? 'joystickStepRange' : this.step === 'bind' ? 'joystickStepBind' : 'joystickStepTune';
    this.headline.setText(t(stepLabel));
    const pad = this.selectedPad();
    this.deviceList.setVisible(this.step === 'pick' || this.step === 'center' || this.step === 'range');
    this.rawBars.setVisible(!!pad && this.step !== 'tune');
    this.testGraphics.setVisible(this.step === 'tune');
    this.actionName.setVisible(this.step === 'bind' || this.step === 'tune');
    this.status.setText(this.toastText || (this.conflict ? t('joystickSwapPrompt') : this.status.text));
    this.toastText = '';
    if (this.step === 'pick') {
      this.instruction.setText(t('joystickSelectDevice'));
      this.setButton(0, '◀', () => this.updateDeviceSelection(-1), !!pad);
      this.setButton(1, '▶', () => this.updateDeviceSelection(1), !!pad);
      this.setButton(2, t('joystickSetup'), () => this.startCalibration(), !!pad);
      this.setButton(6, t('joystickCancel'), () => this.finish(false));
    } else if (this.step === 'center') {
      this.instruction.setText(t('joystickCenterPrompt'));
      this.setButton(6, t('joystickCancel'), () => this.finish(false));
    } else if (this.step === 'range') {
      this.instruction.setText(t('joystickRangePrompt'));
      this.setButton(0, t('joystickBack'), () => { this.step = 'center'; this.centerElapsed = 0; this.centerSamples = 0; this.centerSums.fill(0); this.updateView(); });
      this.setButton(2, t('joystickNext'), () => this.finishRange());
      this.setButton(6, t('joystickCancel'), () => this.finish(false));
    } else if (this.step === 'bind') {
      const action = BIND_ACTIONS[this.bindIndex];
      this.instruction.setText(this.conflict ? t('joystickSwapPrompt') : t('joystickBindPrompt'));
      this.actionName.setText(action ? actionLabel(action) : t('joystickStepTune'));
      this.setButton(0, t('joystickBack'), () => this.previousBinding());
      this.setButton(1, t('joystickSkip'), () => this.skipBinding());
      this.setButton(2, this.conflict ? t('joystickSwap') : '', () => this.swapConflict(), !!this.conflict);
      this.setButton(3, this.conflict ? t('joystickCancel') : '', () => { this.conflict = null; this.updateView(); }, !!this.conflict);
      this.setButton(6, t('joystickCancel'), () => this.finish(false));
      if (!this.conflict) this.status.setText(`${t('joystickListening')} · ${Math.max(0, Math.ceil((10000 - this.bindElapsed) / 1000))} s`);
    } else {
      const mode = this.profile?.aimMode === 'point' ? t('joystickAimPoint') : t('joystickAimRate');
      this.instruction.setText(t('joystickTestArea'));
      this.actionName.setText(`${t('joystickAimMode')}: ${mode}`);
      this.setButton(0, `${t('joystickDeadZone')} −`, () => this.adjustDeadZone(-0.05));
      this.setButton(1, `${t('joystickDeadZone')} +`, () => this.adjustDeadZone(0.05));
      this.setButton(2, t('joystickInvert'), () => this.toggleInvert());
      this.setButton(3, t('joystickAimMode'), () => this.toggleAimMode());
      this.setButton(4, t('joystickReset'), () => this.resetProfile());
      this.setButton(5, t('joystickSave'), () => this.saveProfile(), !!this.profile);
      this.setButton(6, t('joystickCancel'), () => this.finish(false));
      if (this.profile) this.status.setText(`${t('joystickDeadZone')}: ${this.profile.deadZone.toFixed(2)} · ${this.profile.axes.throttle ? `${t('joystickAxis')} ${this.profile.axes.throttle.index + 1} · ${t('joystickKindFlight')}` : ''}`);
    }
    if (this.conflict) {
      this.setButton(2, t('joystickSwap'), () => this.swapConflict());
      this.setButton(3, t('joystickCancel'), () => { this.conflict = null; this.updateView(); });
    }
  }

  private detectPause(pad: Gamepad): void {
    if (this.step === 'bind') return;
    const pauseIndex = this.profile?.buttons.pause?.[0] ?? 9;
    const button = pad.buttons[pauseIndex];
    const pressed = !!button && (button.pressed || button.value >= 0.5);
    if (pressed && !this.previousButtons[pauseIndex]) this.finish(false);
  }

  private finish(accepted: boolean): void {
    if (this.caller === 'Game') {
      const game = this.scene.get('Game') as Phaser.Scene;
      game.events.emit('joystick-wizard-close', accepted);
    }
    this.scene.stop();
    if (this.caller !== 'Game') this.scene.resume(this.caller);
  }
}