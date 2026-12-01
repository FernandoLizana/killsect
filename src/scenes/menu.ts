import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { artKey, type ArtKey } from '../assets/art';
import { state } from '../config/matchConfig';
import { FONT_UI, palette, textStyle } from '../ui/theme';
import { accessibleTextSize } from '../ui/accessibility';
import { actions } from '../input/bindings';
import { copyPadSnapshot, createPadSnapshot, livePads, padActionDown, padBindingsFor, padInUse, readJoystickProfiles, readStandardPad } from '../input/gamepad';
import { claimJoystickPrompt, joystickLabel, markLastUsedDevice } from '../input/joystick';
import { t, type TextKey } from '../i18n';
import { isTouchDevice } from '../ui/device';
import { loadScenes } from './loadScenes';

type Item = { x: number; y: number; container: Phaser.GameObjects.Container; panel: Phaser.GameObjects.Graphics; glow: Phaser.GameObjects.Image | null; label: Phaser.GameObjects.Text; value?: Phaser.GameObjects.Text; focusMark?: Phaser.GameObjects.Text; hit: Phaser.GameObjects.Zone; action: () => void; hover?: () => void; adjust?: (direction: number) => void };

function drawFrame(graphics: Phaser.GameObjects.Graphics, x: number, y: number, width: number, height: number, button = false, active = false): void {
  const left = Math.round(x - width / 2); const top = Math.round(y - height / 2);
  graphics.clear();
  graphics.fillStyle(0x000000, 0.3).fillRect(left + 6, top + 7, width, height);
  graphics.fillStyle(button ? 0x3f6b3a : 0x0b1220, button ? 1 : 0.86).fillRect(left, top, width, height);
  graphics.lineStyle(3, 0x5a3d2b).strokeRect(left, top, width, height);
  graphics.lineStyle(1, active ? 0xffcf6b : 0x9cae8c, button ? 0.9 : 0.72)
    .strokeRect(left + 5, top + 5, width - 10, height - 10);
  if (active) graphics.lineStyle(2, 0xffffff, 1).strokeRect(left + 2, top + 2, width - 4, height - 4);
  const trim = active ? 0x8fd16a : 0x527a48;
  graphics.fillStyle(trim).fillRect(left + 10, top + 2, 20, 3).fillRect(left + 2, top + 10, 3, 20)
    .fillRect(left + width - 30, top + height - 5, 20, 3).fillRect(left + width - 5, top + height - 30, 3, 20);
  if (!button) {
    graphics.fillStyle(0x8fd16a).fillRect(left + 14, top + 13, 7, 2).fillRect(left + 16, top + 11, 2, 7)
      .fillRect(left + width - 21, top + height - 15, 7, 2).fillRect(left + width - 18, top + height - 18, 2, 7);
  }
}

function fitText(text: Phaser.GameObjects.Text, fontSize: number, maxWidth: number, maxHeight: number): void {
  if (!text.width || !text.height) return;
  const scale = Math.min(1, maxWidth / text.width, maxHeight / text.height);
  if (scale < 1) text.setFontSize(Math.max(12, Math.floor(fontSize * scale)));
}

export abstract class MenuScene extends Phaser.Scene {
  protected layer!: Phaser.GameObjects.Container;
  private items: Item[] = [];
  private selected = 0;
  private transitionPending = false;
  protected abstract render(): void;
  protected abstract back(): void;
  protected initialSelection(): number { return 0; }
  protected resetTransition(): void { this.transitionPending = false; }
  create(): void {
    if (this.scene.key !== 'Pause' && this.scene.key !== 'Options') sfx.setMusic('menu');
    this.items = []; this.selected = 0; this.transitionPending = false;
    this.layer = this.add.container();
    this.render();
    if (this.items.length) this.select(Math.min(this.initialSelection(), this.items.length - 1));
    this.layer.setAlpha(0).setY(state.settings.reducedMotion ? 0 : 24);
    this.tweens.add({
      targets: this.layer, alpha: 1, y: 0, duration: 220, ease: 'Sine.Out',
    });
    let lastDeviceKey = '';
    const keyboard = this.input.keyboard!;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(event.target.tagName))) return;
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      lastDeviceKey = ''; markLastUsedDevice(null);
      if (event.key === 'Escape') { this.back(); return; }
      if (event.key === 'Enter' || event.key === ' ') { this.items[this.selected]?.action(); return; }
      const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const direction = directions[event.key];
      if (!direction || !this.items.length) return;
      event.preventDefault();
      const current = this.items[this.selected];
      if (direction[0] !== 0 && current?.adjust) current.adjust(direction[0]);
      else this.moveFocus(direction[0], direction[1]);
    };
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
      readJoystickProfiles(devices, profiles, actions, pad, (key) => {
        if (!claimJoystickPrompt(key)) return;
        const id = key.slice(key.indexOf('|') + 1);
        const notice = this.add.text(960, 100, `${t('joystick')} ${joystickLabel(id)} · ${t('joystickNeedsCalibration')}`, { ...textStyle(22), backgroundColor: '#182736', padding: { x: 16, y: 9 } }).setOrigin(0.5).setDepth(20000).setInteractive({ useHandCursor: true });
        notice.on('pointerdown', () => { void loadScenes(this.game).then(() => { if (this.sys.isActive()) { this.scene.launch('JoystickSetup', { caller: this.scene.key }); this.scene.pause(this.scene.key); } }); });
        this.tweens.add({ targets: notice, alpha: 0, delay: 3000, duration: 300, onComplete: () => notice.destroy() });
      });
      const bindings = padBindingsFor(state.settings.controls);
      const actionDownFor = (snapshot: typeof pad, action: Parameters<typeof padActionDown>[1]): boolean => padActionDown(snapshot, action, bindings);
      const actionDown = (action: Parameters<typeof padActionDown>[1]): boolean => actionDownFor(pad, action);
      const actionPressed = (action: Parameters<typeof padActionDown>[1]): boolean => actionDown(action) && !padActionDown(previous, action, bindings);
      if (padInUse(pad) && pad.deviceKey && pad.deviceKey !== lastDeviceKey) {
        lastDeviceKey = pad.deviceKey; markLastUsedDevice(pad.deviceKey, pad.deviceKind === 'standard');
      }
      const left = actionDown('walkLeft') || (pad.aimPoint && pad.aimVectorX < -0.5);
      const right = actionDown('walkRight') || (pad.aimPoint && pad.aimVectorX > 0.5);
      const up = actionDown('aimUp') || (pad.aim !== null && pad.aim < 0) || (pad.aimPoint && pad.aimVectorY < -0.5);
      const down = actionDown('aimDown') || (pad.aim !== null && pad.aim > 0) || (pad.aimPoint && pad.aimVectorY > 0.5);
      const wasLeft = actionDownFor(previous, 'walkLeft') || (previous.aimPoint && previous.aimVectorX < -0.5);
      const wasRight = actionDownFor(previous, 'walkRight') || (previous.aimPoint && previous.aimVectorX > 0.5);
      const wasUp = actionDownFor(previous, 'aimUp') || (previous.aim !== null && previous.aim < 0) || (previous.aimPoint && previous.aimVectorY < -0.5);
      const wasDown = actionDownFor(previous, 'aimDown') || (previous.aim !== null && previous.aim > 0) || (previous.aimPoint && previous.aimVectorY > 0.5);
      if (pad.buttons.has('B') && !previous.buttons.has('B') || actionPressed('pause')) this.back();
      else if (pad.buttons.has('A') && !previous.buttons.has('A') || actionPressed('fire')) this.items[this.selected]?.action();
      else if (left && !wasLeft) { const adjust = this.items[this.selected]?.adjust; if (adjust) adjust(-1); else this.moveFocus(-1, 0); }
      else if (right && !wasRight) { const adjust = this.items[this.selected]?.adjust; if (adjust) adjust(1); else this.moveFocus(1, 0); }
      else if (up && !wasUp) this.moveFocus(0, -1);
      else if (down && !wasDown) this.moveFocus(0, 1);
    };
    this.events.on('update', updatePad);
    this.events.once('shutdown', () => { keyboard.off('keydown', handleKey); this.events.off('update', updatePad); });
  }
  private moveFocus(x: number, y: number): void {
    const current = this.items[this.selected];
    if (!current) return;
    let best = -1; let score = Infinity;
    this.items.forEach((item, index) => {
      const dx = item.x - current.x; const dy = item.y - current.y;
      const forward = dx * x + dy * y;
      const sideways = Math.abs(dx * y - dy * x);
      if (forward > 0 && forward + sideways * 2 < score) { best = index; score = forward + sideways * 2; }
    });
    if (best >= 0) this.select(best);
  }
  protected refresh(): void {
    const selected = this.selected;
    for (const item of this.items) {
      this.tweens.killTweensOf(item.container);
    }
    this.layer.removeAll(true); this.items = []; this.selected = selected; this.render();
    if (this.items.length) this.select(Math.min(this.selected, this.items.length - 1));
  }
  protected startScene(key: string, data?: object): void {
    if (key === 'Game') key = 'MatchLoading';
    if (key === 'Title' || key === 'MainMenu') { this.fadeOut(() => this.scene.start(key, data)); return; }
    if (this.transitionPending) return;
    this.transitionPending = true;
    void loadScenes(this.game).then(() => {
      if (!this.sys.isActive()) return;
      this.transitionPending = false;
      this.fadeOut(() => this.scene.start(key, data));
    }).catch(() => { this.transitionPending = false; });
  }
  protected fadeOut(action: () => void): void {
    if (this.transitionPending) return;
    this.transitionPending = true;
    const layer = this.layer;
    this.tweens.add({ targets: layer, alpha: 0, duration: 160, ease: 'Sine.In', onComplete: () => {
      if (layer.active && this.layer === layer && this.sys.isActive()) action();
    } });
  }
  protected background(key: ArtKey = 'bg-title', dimAlpha = 0.5): boolean {
    const resolved = artKey(this, key);
    if (resolved) {
      const source = this.textures.get(resolved).getSourceImage();
      const scale = Math.max(1920 / source.width, 1080 / source.height);
      const image = this.add.image(960, 540, resolved).setDisplaySize(source.width * scale, source.height * scale);
      this.layer.add(image);
      if (dimAlpha > 0) {
        const overlay = this.add.graphics();
        overlay.fillStyle(0x080b14, dimAlpha).fillRect(0, 0, 1920, 1080);
        this.layer.add(overlay);
      }
      return true;
    }
    const g = this.add.graphics(); this.layer.add(g);
    g.fillStyle(0x080b14); g.fillRect(0, 0, 1920, 1080);
    const random = new Phaser.Math.RandomDataGenerator(['killsect-menu']);
    for (let i = 0; i < 140; i++) { g.fillStyle(0xb9d3e8, random.realInRange(0.2, 0.7)); g.fillCircle(random.between(0, 1920), random.between(0, 1080), random.realInRange(1, 2)); }
    return false;
  }
  protected image(key: ArtKey, x: number, y: number, width: number, height: number): Phaser.GameObjects.Image | null {
    const resolved = artKey(this, key);
    if (!resolved) return null;
    const image = this.add.image(x, y, resolved).setDisplaySize(width, height);
    this.layer.add(image);
    return image;
  }
  protected text(x: number, y: number, value: string, size = 32, color = '#e5eaf2', fontFamily = FONT_UI): Phaser.GameObjects.Text {
    const text = this.add.text(Math.round(x), Math.round(y), value, { ...textStyle(accessibleTextSize(size), { color, fontFamily, shadow: true }), align: 'center' }).setOrigin(0.5);
    this.layer.add(text); return text;
  }
  protected panel(x: number, y: number, w: number, h: number): void {
    const g = this.add.graphics(); drawFrame(g, x, y, w, h); this.layer.add(g);
  }
  protected button(x: number, y: number, w: number, h: number, label: string, action: () => void, hover?: () => void, compactTouch = false, value?: string): Phaser.GameObjects.Container {
    const container = this.add.container(x, y); this.layer.add(container);
    const glow = this.textures.exists('hd2d2-common-glow')
      ? this.add.image(0, 0, 'hd2d2-common-glow').setDisplaySize(w * 1.4, h * 1.4).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD)
      : null;
    if (glow) container.add(glow);
    const panel = this.add.graphics(); container.add(panel);
    const labelSize = accessibleTextSize(value ? 17 : h > 100 ? 38 : 28);
    const text = this.add.text(0, value ? -17 : 0, label, { ...textStyle(labelSize, { shadow: true }), align: 'center' }).setOrigin(0.5);
    fitText(text, labelSize, w - 68, value ? h / 2 - 7 : h - 12);
    container.add(text);
    const valueText = value ? this.add.text(0, 15, value, { ...textStyle(accessibleTextSize(20), { color: palette.amber, shadow: true }), align: 'center' }).setOrigin(0.5) : undefined;
    if (valueText) {
      fitText(valueText, accessibleTextSize(20), w - 68, h / 2 - 7);
      container.add(valueText);
    }
    const focusMark = label.length > 1 || value ? this.add.text(-w / 2 + 17, -h / 2 + Math.min(20, h / 2 - 2), '▶', { ...textStyle(accessibleTextSize(15), { color: '#ffffff', shadow: true }), align: 'center' }).setOrigin(0.5).setVisible(false) : undefined;
    if (focusMark) container.add(focusMark);
    const hit = this.add.zone(0, 0, w, isTouchDevice() && !compactTouch ? Math.max(h, 120) : h).setInteractive({ useHandCursor: true }); container.add(hit);
    const item: Item = { x, y, container, panel, glow, label: text, ...(valueText ? { value: valueText } : {}), focusMark, hit, action, hover };
    const index = this.items.push(item) - 1;
    panel.setData('w', w); panel.setData('h', h); this.paint(item, index === this.selected);
    hit.on('pointerover', () => this.select(index));
    hit.on('pointerdown', () => {
      sfx.play('click');
      if (!state.settings.reducedMotion) this.tweens.add({ targets: container, scaleY: 0.94, duration: 70, yoyo: true, ease: 'Sine.InOut' });
      action();
    });
    return container;
  }
  protected tabs(labels: readonly TextKey[], active: number, onSelect: (index: number) => void, y = 170): void {
    const gap = 12; const width = (1680 - gap * (labels.length - 1)) / labels.length;
    labels.forEach((key, index) => {
      const x = 960 - (width * (labels.length - 1) + gap * (labels.length - 1)) / 2 + index * (width + gap);
      this.button(x, y, width, 66, `${index === active ? '◆ ' : ''}${t(key)}`, () => onSelect(index));
    });
  }
  protected slider(x: number, y: number, width: number, height: number, label: string, value: number, onChange: (value: number) => void, step = 5, compactTouch = false): void {
    const container = this.add.container(x, y); this.layer.add(container);
    const glow = this.textures.exists('hd2d2-common-glow')
      ? this.add.image(0, 0, 'hd2d2-common-glow').setDisplaySize(width * 1.4, height * 1.4).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD)
      : null;
    if (glow) container.add(glow);
    const panel = this.add.graphics(); container.add(panel);
    panel.setData('w', width); panel.setData('h', height);
    const text = this.add.text(0, -15, '', { ...textStyle(accessibleTextSize(25), { shadow: true }), align: 'center' }).setOrigin(0.5);
    container.add(text);
    const track = this.add.graphics(); container.add(track);
    const focusMark = this.add.text(-width / 2 + 20, 0, '▶', { ...textStyle(accessibleTextSize(17), { color: '#ffffff', shadow: true }), align: 'center' }).setOrigin(0.5).setVisible(false);
    container.add(focusMark);
    const hit = this.add.zone(0, 0, width, isTouchDevice() && !compactTouch ? Math.max(height, 120) : height).setInteractive({ useHandCursor: true }); container.add(hit);
    let current = Math.max(0, Math.min(100, Math.round(value)));
    const left = -width / 2 + 55; const right = width / 2 - 55;
    const draw = (): void => {
      text.setText(`${label}: ${current}%`);
      track.clear().lineStyle(8, 0x52667c).lineBetween(left, 23, right, 23);
      track.lineStyle(8, 0x72e0cb).lineBetween(left, 23, left + (right - left) * current / 100, 23);
      track.fillStyle(0x72e0cb).fillCircle(left + (right - left) * current / 100, 23, 12);
    };
    const set = (next: number): void => {
      current = Math.max(0, Math.min(100, Math.round(next / step) * step));
      onChange(current); draw();
    };
    const updatePointer = (pointer: Phaser.Input.Pointer): void => set((pointer.worldX - (x + left)) * 100 / (right - left));
    const item: Item = {
      x, y, container, panel, glow, label: text, focusMark, hit,
      action: () => set(current + step), adjust: (direction) => set(current + direction * step),
    };
    const index = this.items.push(item) - 1; this.paint(item, index === this.selected); draw();
    hit.on('pointerover', () => this.select(index));
    hit.on('pointerdown', (pointer: Phaser.Input.Pointer) => { this.select(index); sfx.play('click'); updatePointer(pointer); });
    hit.on('pointermove', (pointer: Phaser.Input.Pointer) => { if (pointer.isDown) updatePointer(pointer); });
  }
  private paint(item: Item, active: boolean): void {
    const w = item.panel.getData('w') as number | undefined; const h = item.panel.getData('h') as number | undefined;
    if (!w || !h) return;
    drawFrame(item.panel, 0, 0, w, h, true, active);
    item.label.setColor(active ? palette.amber : palette.text);
    item.value?.setColor(active ? '#ffffff' : palette.amber);
    item.focusMark?.setVisible(active);
    item.glow?.setAlpha(active ? 0.25 : 0);
  }
  private select(index: number): void {
    const changed = index !== this.selected;
    if (changed) sfx.play('hover');
    this.selected = index; this.items.forEach((item, i) => this.paint(item, i === index));
    if (changed) {
      this.items.forEach((item, i) => {
        const active = i === index;
        this.tweens.killTweensOf(item.container);
        const lift = active && !state.settings.reducedMotion ? 2 : 0;
        this.tweens.add({ targets: item.container, y: item.y - lift, scale: active && !state.settings.reducedMotion ? 1.04 : 1, duration: 100, ease: 'Sine.Out' });
      });
    }
    this.items[index]?.hover?.();
  }
}