import Phaser from 'phaser';
import { state, saveSettings } from '../config/matchConfig';
import { actions, bindingsFor, isKnownKeyCode, type Action, type ControlProfile, type ControlSettings } from '../input/bindings';
import { t, type TextKey } from '../i18n';
import { controlsHelpGroups, deviceActionGlyph, formatKeyCode } from '../ui/ControlsHelp';
import { MenuScene } from './menu';
import { FONT_TITLE, textStyle } from '../ui/theme';
import { copyPadSnapshot, createPadSnapshot, livePads, padActionDown, padBindingsFor, padInUse, readJoystickProfiles, readStandardPad, type PadButton } from '../input/gamepad';
import { getLastUsedDevice, markLastUsedDevice } from '../input/joystick';

type CapTarget = { action: Action; slot: 0 | 1 | 2 };
type ButtonId = 'profile' | 'reset' | 'accept' | 'swap' | 'cancelConflict' | 'joystick';
type FocusTarget = { kind: 'cap'; action: Action; slot: 0 | 1 | 2 } | { kind: 'button'; id: ButtonId };
type CapView = { targetIndex: number; x: number; y: number; background: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text };
type ButtonView = { targetIndex: number; x: number; y: number; width: number; height: number; background: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text };
type BindingConflict = { target: CapTarget; key: string; otherAction: Action; otherSlot: 0 | 1 | 2 };

export class Controls extends MenuScene {
  private caller = 'Options';
  private optionsCaller = 'MainMenu';
  private draft: ControlSettings = { profile: 'artillery' };
  private focusIndex = 0;
  private focusTargets: FocusTarget[] = [];
  private capViews: CapView[] = [];
  private buttonViews: ButtonView[] = [];
  private listening: CapTarget | null = null;
  private conflict: BindingConflict | null = null;
  private status: TextKey | null = null;

  constructor() { super('Controls'); }

  init(data: { caller?: string; optionsCaller?: string }): void {
    this.caller = data.caller ?? 'Options';
    this.optionsCaller = data.optionsCaller ?? 'MainMenu';
    this.draft = structuredClone(state.settings.controls);
    this.focusIndex = 0; this.listening = null; this.conflict = null; this.status = null;
  }

  create(): void {
    this.resetTransition();
    this.layer = this.add.container();
    this.render();
    this.layer.setAlpha(0).setY(state.settings.reducedMotion ? 0 : 20);
    this.tweens.add({ targets: this.layer, alpha: 1, y: 0, duration: 200, ease: 'Sine.Out' });
    let lastDeviceKey = getLastUsedDevice()?.key ?? '';
    const keyboard = this.input.keyboard!;
    const handleKey = (event: KeyboardEvent): void => { lastDeviceKey = ''; markLastUsedDevice(null); this.handleKey(event); };
    keyboard.on('keydown', handleKey);
    const previous = createPadSnapshot(); const pad = createPadSnapshot();
    let profiles = state.settings.controls.devices ?? {};
    const initialDevices = livePads();
    readStandardPad(initialDevices, pad, profiles); readJoystickProfiles(initialDevices, profiles, actions, pad);
    copyPadSnapshot(pad, previous);
    const updatePad = (): void => {
      profiles = state.settings.controls.devices ?? {};
      copyPadSnapshot(pad, previous);
      const devices = livePads();
      readStandardPad(devices, pad, profiles);
      readJoystickProfiles(devices, profiles, actions, pad);
      const bindings = padBindingsFor(state.settings.controls);
      const actionDown = (snapshot: typeof pad, action: Action): boolean => padActionDown(snapshot, action, bindings);
      const actionPressed = (action: Action): boolean => actionDown(pad, action) && !actionDown(previous, action);
      if (padInUse(pad) && pad.deviceKey && pad.deviceKey !== lastDeviceKey) {
        lastDeviceKey = pad.deviceKey; markLastUsedDevice(pad.deviceKey, pad.deviceKind === 'standard');
        if (!this.listening && !this.conflict) this.rebuild();
      }
      const newButton = [...pad.buttons].find((button) => !previous.buttons.has(button));
      if (this.listening?.slot === 2 && newButton) this.requestPadBinding(this.listening, newButton);
      else if (!this.listening && newButton) {
        if (newButton === 'B') { if (this.conflict) this.dismissConflict(); else this.finish(false); }
        else if (newButton === 'A') {
          const target = this.focusTargets[this.focusIndex];
          if (target?.kind === 'cap') this.startListening(target);
          else if (target?.kind === 'button') this.activateButton(target.id);
        }
      }
      if (this.conflict && newButton && ['Left', 'Right', 'Up', 'Down'].includes(newButton)) {
        const swap = this.focusTargets.findIndex((target) => target.kind === 'button' && target.id === 'swap');
        const cancel = this.focusTargets.findIndex((target) => target.kind === 'button' && target.id === 'cancelConflict');
        this.focusIndex = this.focusIndex === swap ? cancel : swap;
        this.updateFocus();
      }
      if (!this.listening && !this.conflict) {
        if (actionPressed('pause')) { if (this.conflict) this.dismissConflict(); else this.finish(false); }
        else if (actionPressed('fire')) {
          const target = this.focusTargets[this.focusIndex];
          if (target?.kind === 'cap') this.startListening(target);
          else if (target?.kind === 'button') this.activateButton(target.id);
        }
        const left = actionDown(pad, 'walkLeft'); const right = actionDown(pad, 'walkRight');
        const up = actionDown(pad, 'aimUp') || (pad.aim !== null && pad.aim < 0);
        const down = actionDown(pad, 'aimDown') || (pad.aim !== null && pad.aim > 0);
        const beforeLeft = actionDown(previous, 'walkLeft'); const beforeRight = actionDown(previous, 'walkRight');
        const beforeUp = actionDown(previous, 'aimUp') || (previous.aim !== null && previous.aim < 0);
        const beforeDown = actionDown(previous, 'aimDown') || (previous.aim !== null && previous.aim > 0);
        const direction = right && !beforeRight ? 1 : left && !beforeLeft ? -1 : down && !beforeDown ? 1 : up && !beforeUp ? -1 : 0;
        if (direction) { this.focusIndex = (this.focusIndex + direction + this.focusTargets.length) % this.focusTargets.length; this.updateFocus(); }
      }
    };
    this.events.on('update', updatePad);
    this.events.once('shutdown', () => { keyboard.off('keydown', handleKey); this.events.off('update', updatePad); });
  }

  protected back(): void { this.finish(false); }

  protected render(): void {
    this.focusTargets = []; this.capViews = []; this.buttonViews = [];
    this.background('bg-title', 0.62);
    this.panel(960, 540, 1700, 980);
    this.text(960, 82, t('controlsHelpTitle'), 58, '#72e0cb', FONT_TITLE);
    const profileKey: TextKey = this.draft.profile === 'artillery' ? 'controlsProfileArtillery'
      : this.draft.profile === 'modern' ? 'controlsProfileModern' : 'controlsProfileCustom';
    this.text(960, 125, this.listening ? t(this.listening.slot === 2 ? 'padListening' : 'controlsListening') : this.status ? t(this.status) : '', 22, '#ffe080');

    controlsHelpGroups.forEach((group, column) => {
      const left = 145 + column * 410;
      this.text(left + 180, 158, t(group.title), 22, '#ffe080').setOrigin(0.5);
      const rows = group.rows.filter((row): row is typeof row & { action: Action } => row.action !== undefined);
      rows.forEach((row, rowIndex) => {
        const rowY = 198 + rowIndex * 47;
        const label = this.add.text(left, rowY, t(row.label), {
          ...textStyle(17, { color: '#e5eaf2' }), fixedWidth: 195,
        }).setOrigin(0, 0.5);
        this.layer.add(label);
        this.addCap({ action: row.action, slot: 0 }, left + 220, rowY);
        this.addCap({ action: row.action, slot: 1 }, left + 282, rowY);
        this.addCap({ action: row.action, slot: 2 }, left + 344, rowY);
      });
    });

    this.addButton('profile', `${t('controlsProfile')}: ${t(profileKey)}`, 410, 930, 500, 60);
    this.addButton('reset', t('resetControls'), 970, 930, 250, 60);
    this.addButton('accept', t('accept'), 1510, 930, 300, 60);
    this.addButton('joystick', t('joystickSetup'), 960, 855, 470, 58);
    if (this.conflict) this.renderConflict();
    this.focusIndex = Phaser.Math.Clamp(this.focusIndex, 0, Math.max(0, this.focusTargets.length - 1));
    if (this.conflict) this.focusIndex = this.focusTargets.findIndex((target) => target.kind === 'button' && target.id === 'swap');
    this.updateFocus();
  }

  private addCap(target: CapTarget, x: number, y: number): void {
    const targetIndex = this.focusTargets.push({ kind: 'cap', ...target }) - 1;
    const background = this.add.graphics();
    const lastDevice = getLastUsedDevice();
    const deviceProfile = lastDevice && !lastDevice.standard ? state.settings.controls.devices?.[lastDevice.key] : undefined;
    const glyph = target.slot === 2 && deviceProfile ? deviceActionGlyph(deviceProfile, target.action) : null;
    const key = target.slot === 2
      ? lastDevice && !lastDevice.standard ? glyph ? `${glyph.kind === 'hat' ? '◯' : ''}${glyph.label}` : '—' : padBindingsFor(this.draft)[target.action]
      : bindingsFor(this.draft)[target.action][target.slot];
    const isListening = this.listening?.action === target.action && this.listening.slot === target.slot;
    const label = this.add.text(x, y, isListening ? '…' : key ? formatKeyCode(key) : t('controlsEmpty'), {
      ...textStyle(17, { color: '#fff2c9' }), align: 'center', fixedWidth: 56, fixedHeight: 34,
    }).setOrigin(0.5);
    const zone = this.add.zone(x, y, 58, 38).setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => { if (!this.conflict) { this.focusIndex = targetIndex; this.updateFocus(); } });
    zone.on('pointerdown', () => { if (!this.conflict) { this.focusIndex = targetIndex; this.startListening(target); } });
    this.layer.add([background, label, zone]);
    this.capViews.push({ targetIndex, x, y, background, label });
  }

  private addButton(id: ButtonId, value: string, x: number, y: number, width: number, height: number): void {
    const targetIndex = this.focusTargets.push({ kind: 'button', id }) - 1;
    const background = this.add.graphics();
    const label = this.add.text(x, y, value, {
      ...textStyle(23, { color: '#e5eaf2' }), align: 'center', fixedWidth: width - 18, fixedHeight: height - 12,
    }).setOrigin(0.5);
    const zone = this.add.zone(x, y, width, height).setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => {
      if (this.conflict && id !== 'swap' && id !== 'cancelConflict') return;
      this.focusIndex = targetIndex; this.updateFocus();
    });
    zone.on('pointerdown', () => {
      if (this.conflict && id !== 'swap' && id !== 'cancelConflict') return;
      this.focusIndex = targetIndex; this.activateButton(id);
    });
    this.layer.add([background, label, zone]);
    this.buttonViews.push({ targetIndex, x, y, width, height, background, label });
  }

  private renderConflict(): void {
    const shade = this.add.graphics().fillStyle(0x080b14, 0.82).fillRect(0, 0, 1920, 1080);
    this.layer.add(shade);
    this.panel(960, 540, 660, 300);
    const message = `${t('controlsUsedBy')}: ${t(this.actionLabel(this.conflict!.otherAction))}`;
    this.text(960, 465, message, 27, '#ffe080');
    this.addButton('swap', t('swapControls'), 800, 595, 230, 64);
    this.addButton('cancelConflict', t('cancel'), 1120, 595, 230, 64);
  }

  private actionLabel(action: Action): TextKey {
    return controlsHelpGroups.flatMap((group) => group.rows).find((row) => row.action === action)?.label ?? 'controlPause';
  }

  private updateFocus(): void {
    for (const view of this.capViews) {
      const active = view.targetIndex === this.focusIndex;
      view.background.clear().fillStyle(active ? 0x3f6b3a : 0x253d55, 1).fillRect(view.x - 29, view.y - 19, 58, 38)
        .lineStyle(active ? 3 : 1, active ? 0xffcf6b : 0x9cae8c, 0.9).strokeRect(view.x - 29, view.y - 19, 58, 38);
      view.label.setColor(active ? '#fff2c9' : '#d8e4ed');
    }
    for (const view of this.buttonViews) {
      const active = view.targetIndex === this.focusIndex;
      view.background.clear().fillStyle(active ? 0x3f6b3a : 0x253d55, 1).fillRect(view.x - view.width / 2, view.y - view.height / 2, view.width, view.height)
        .lineStyle(active ? 3 : 1, active ? 0xffcf6b : 0x9cae8c, 0.9).strokeRect(view.x - view.width / 2, view.y - view.height / 2, view.width, view.height);
      view.label.setColor(active ? '#ffe080' : '#e5eaf2');
    }
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    if (this.conflict) {
      if (event.key === 'Escape') { event.preventDefault(); this.dismissConflict(); }
      else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault(); const target = this.focusTargets[this.focusIndex];
        if (target?.kind === 'button') this.activateButton(target.id);
      }
      else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'].includes(event.key)) {
        event.preventDefault(); this.focusIndex = this.focusIndex === this.focusTargets.findIndex((target) => target.kind === 'button' && target.id === 'swap')
          ? this.focusTargets.findIndex((target) => target.kind === 'button' && target.id === 'cancelConflict')
          : this.focusTargets.findIndex((target) => target.kind === 'button' && target.id === 'swap');
        this.updateFocus();
      }
      return;
    }
    if (this.listening) {
      if (event.key === 'Escape') { event.preventDefault(); this.listening = null; this.status = null; this.rebuild(); return; }
      if (this.listening.slot === 2) return;
      if (event.code === 'F11' || event.code === 'F12') { this.status = 'controlsReserved'; this.rebuild(); return; }
      if (event.ctrlKey || event.metaKey || event.altKey || /^(?:Control|Meta|Alt)/.test(event.code)) {
        this.status = 'controlsReserved'; this.rebuild(); return;
      }
      if (!this.isSupportedCode(event.code)) { this.status = 'controlsReserved'; this.rebuild(); return; }
      event.preventDefault();
      this.requestBinding(this.listening, event.code);
      return;
    }
    if (event.key === 'Escape') { event.preventDefault(); this.finish(false); return; }
    if (event.code === 'Backspace') { event.preventDefault(); this.clearFocusedCap(); return; }
    if (['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Tab'].includes(event.key)) {
      event.preventDefault();
      const delta = event.key === 'ArrowLeft' || event.key === 'ArrowUp' || (event.key === 'Tab' && event.shiftKey) ? -1 : 1;
      this.focusIndex = (this.focusIndex + delta + this.focusTargets.length) % this.focusTargets.length;
      this.updateFocus(); return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const target = this.focusTargets[this.focusIndex];
      if (target?.kind === 'cap') this.startListening(target);
      else if (target?.kind === 'button') this.activateButton(target.id);
    }
  }

  private isSupportedCode(code: string): boolean {
    return code !== 'Escape' && code !== 'F11' && code !== 'F12' && code !== 'ControlLeft' && code !== 'ControlRight' &&
      code !== 'MetaLeft' && code !== 'MetaRight' && code !== 'AltLeft' && code !== 'AltRight' &&
      isKnownKeyCode(code);
  }

  private startListening(target: CapTarget): void {
    this.listening = target; this.status = null; this.rebuild();
  }

  private clearFocusedCap(): void {
    const target = this.focusTargets[this.focusIndex];
    if (target?.kind !== 'cap') return;
    if (target.slot === 2) {
      this.ensureCustomProfile();
      this.draft.padCustom = { ...this.draft.padCustom, [target.action]: null };
      this.status = null; this.rebuild(); return;
    }
    const key = bindingsFor(this.draft)[target.action][target.slot];
    if (target.action === 'pause' && key === 'Escape') { this.status = 'controlsReserved'; this.rebuild(); return; }
    this.ensureCustomProfile();
    this.writeSlot(target.action, target.slot, undefined);
    this.status = null; this.rebuild();
  }

  private requestBinding(target: CapTarget, key: string): void {
    if (target.slot === 2) return;
    if (target.action === 'pause' && target.slot === 0 && bindingsFor(this.draft).pause[0] === 'Escape') {
      this.listening = null; this.status = 'controlsReserved'; this.rebuild(); return;
    }
    const current = bindingsFor(this.draft)[target.action];
    if (current.includes(key)) { this.listening = null; this.status = null; this.rebuild(); return; }
    for (const action of actions) {
      if (action === target.action || this.contextualPair(action, target.action)) continue;
      const keys = bindingsFor(this.draft)[action];
      const slot = keys.findIndex((bound) => bound === key);
      if (slot >= 0) {
        this.listening = null;
        this.conflict = { target, key, otherAction: action, otherSlot: slot as 0 | 1 };
        this.rebuild(); return;
      }
    }
    this.ensureCustomProfile();
    this.writeSlot(target.action, target.slot, key);
    this.listening = null; this.status = null; this.rebuild();
  }

  private contextualPair(first: Action, second: Action): boolean {
    return (first === 'weaponPanel' && second === 'nextWeapon') || (first === 'nextWeapon' && second === 'weaponPanel');
  }

  private ensureCustomProfile(): void {
    if (this.draft.profile === 'custom') return;
    const current = bindingsFor(this.draft);
    const custom: Partial<Record<Action, string[]>> = {};
    for (const action of actions) custom[action] = [...current[action]];
    this.draft = { ...this.draft, profile: 'custom', custom };
  }

  private requestPadBinding(target: CapTarget, key: PadButton): void {
    const bindings = padBindingsFor(this.draft);
    if (bindings[target.action] === key) { this.listening = null; this.rebuild(); return; }
    const otherAction = actions.find((action) => action !== target.action && bindings[action] === key);
    this.listening = null;
    if (otherAction) this.conflict = { target, key, otherAction, otherSlot: 2 };
    else {
      this.ensureCustomProfile();
      this.draft.padCustom = { ...this.draft.padCustom, [target.action]: key };
    }
    this.rebuild();
  }

  private writeSlot(action: Action, slot: 0 | 1, key: string | undefined): void {
    const keys = [...bindingsFor(this.draft)[action]] as (string | undefined)[];
    while (keys.length <= slot) keys.push(undefined);
    keys[slot] = key;
    const custom = { ...this.draft.custom, [action]: [...new Set(keys.filter((value): value is string => value !== undefined))].slice(0, 2) };
    this.draft = { ...this.draft, profile: 'custom', custom };
  }

  private dismissConflict(): void {
    const target = this.conflict?.target;
    this.conflict = null; this.status = null;
    if (target) this.focusIndex = this.findCapIndex(target);
    this.rebuild();
  }

  private swapConflict(): void {
    const conflict = this.conflict;
    if (!conflict) return;
    if (conflict.target.slot === 2) {
      const oldKey = padBindingsFor(this.draft)[conflict.target.action] ?? null;
      this.ensureCustomProfile();
      this.draft.padCustom = { ...this.draft.padCustom, [conflict.target.action]: conflict.key as PadButton, [conflict.otherAction]: oldKey };
      this.conflict = null; this.status = null; this.focusIndex = this.findCapIndex(conflict.target); this.rebuild(); return;
    }
    const oldKey = bindingsFor(this.draft)[conflict.target.action][conflict.target.slot];
    this.ensureCustomProfile();
    this.writeSlot(conflict.target.action, conflict.target.slot, conflict.key);
    if (conflict.otherSlot !== 2) this.writeSlot(conflict.otherAction, conflict.otherSlot, oldKey);
    for (const action of actions) {
      if (action === conflict.target.action || action === conflict.otherAction) continue;
      const keys = bindingsFor(this.draft)[action];
      if (keys.includes(conflict.key)) this.draft.custom = { ...this.draft.custom, [action]: keys.filter((key) => key !== conflict.key) };
    }
    this.conflict = null; this.status = null; this.focusIndex = this.findCapIndex(conflict.target);
    this.rebuild();
  }

  private findCapIndex(target: CapTarget): number {
    return this.focusTargets.findIndex((item) => item.kind === 'cap' && item.action === target.action && item.slot === target.slot);
  }

  private activateButton(id: ButtonId): void {
    if (id === 'profile') {
      const profiles: ControlProfile[] = ['artillery', 'modern', 'custom'];
      const currentIndex = profiles.indexOf(this.draft.profile);
      const next = profiles[(currentIndex + 1) % profiles.length]!;
      if (next === 'custom' && this.draft.custom) this.draft = { ...this.draft, profile: 'custom' };
      else if (next === 'custom') this.ensureCustomProfile();
      else this.draft = { ...this.draft, profile: next };
      this.status = null; this.rebuild();
    } else if (id === 'reset') {
      this.draft = { profile: this.draft.profile === 'custom' ? 'artillery' : this.draft.profile };
      this.listening = null; this.conflict = null; this.status = null; this.rebuild();
    } else if (id === 'accept') this.finish(true);
    else if (id === 'swap') this.swapConflict();
    else if (id === 'cancelConflict') this.dismissConflict();
    else if (id === 'joystick') {
      this.scene.launch('JoystickSetup', { caller: 'Controls' });
      this.scene.pause('Controls');
    }
  }

  private rebuild(): void {
    this.layer.removeAll(true);
    this.render();
  }

  private finish(accept: boolean): void {
    if (accept) {
      const controls = structuredClone(this.draft);
      controls.devices = state.settings.controls.devices;
      state.settings.controls = controls; saveSettings();
    }
    this.fadeOut(() => {
      if (this.caller === 'Game') {
        this.scene.stop();
        const game = this.scene.get('Game') as Phaser.Scene;
        game.events.emit('controls-closed');
      } else this.scene.start('Options', { caller: this.optionsCaller });
    });
  }
}