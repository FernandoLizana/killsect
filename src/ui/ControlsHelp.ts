import Phaser from 'phaser';
import { state } from '../config/matchConfig';
import { bindingsFor, type Action } from '../input/bindings';
import { weaponCategories } from '../input/weaponCategories';
import { t, type TextKey } from '../i18n';
import { textStyle } from './theme';
import { padBindingsFor } from '../input/gamepad';
import type { DeviceProfile } from '../input/joystick';
import { accessibleTextSize } from './accessibility';

export type ControlsHelpRow = { action?: Action; label: TextKey; keys?: string[] };
export type ControlsHelpGroup = { title: TextKey; rows: ControlsHelpRow[] };
export type ControlsHelpOptions = {
  x: number; y: number; width: number; height: number; compact?: boolean; background?: boolean; title?: boolean;
  rowHeight?: number; fontSize?: number; onRebind?: () => void; gamepad?: boolean;
  deviceProfile?: DeviceProfile | null;
};

export type DeviceGlyph = { label: string; kind: 'button' | 'axis' | 'hat' };
const HAT_GLYPHS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'] as const;

export function deviceActionGlyph(profile: DeviceProfile, action: Action): DeviceGlyph | null {
  const button = profile.buttons[action]?.[0];
  if (button !== undefined) return { label: `B${button + 1}`, kind: 'button' };
  const axisAction = profile.axisActions?.[action];
  if (axisAction) return { label: `${t('joystickAxis')} ${axisAction.index + 1}${axisAction.direction > 0 ? '+' : '−'}`, kind: 'axis' };
  const hatIndex = profile.hatActions?.[action]?.[0] ?? (action === 'aimUp' ? 0 : action === 'walkRight' ? 2 : action === 'aimDown' ? 4 : action === 'walkLeft' ? 6 : -1);
  if (profile.hat && hatIndex >= 0) return { label: HAT_GLYPHS[hatIndex]!, kind: 'hat' };
  const map = action === 'walkLeft' || action === 'walkRight' ? profile.axes.walk
    : action === 'aimUp' || action === 'aimDown' ? profile.axes.twist ?? profile.axes.aimY : undefined;
  if (map) {
    const expected = action === 'walkLeft' || action === 'aimUp' ? -1 : 1;
    const rawDirection = expected * (map.invert ? -1 : 1);
    return { label: `${t('joystickAxis')} ${map.index + 1}${rawDirection > 0 ? '+' : '−'}`, kind: 'axis' };
  }
  return null;
}

export const controlsHelpGroups: ControlsHelpGroup[] = [
  { title: 'controlsGroupMove', rows: [
    { action: 'walkLeft', label: 'controlMove' }, { action: 'walkRight', label: 'controlMoveRight' },
    { action: 'jump', label: 'controlJump' }, { action: 'backflip', label: 'controlBackflip' }, { action: 'rally', label: 'rally' },
  ] },
  { title: 'controlsGroupAim', rows: [
    { action: 'aimUp', label: 'controlAimUp' }, { action: 'aimDown', label: 'controlAimDown' },
    { action: 'fire', label: 'controlFire' }, { action: 'precise', label: 'controlPrecise' }, { label: 'controlMouseFire', keys: ['Mouse 1'] },
  ] },
  { title: 'controlsGroupWeapons', rows: [
    { action: 'weaponPanel', label: 'controlWeaponPanel' }, { label: 'controlMousePanel', keys: ['Mouse 2'] }, { action: 'nextWeapon', label: 'controlNextWeapon' },
    ...weaponCategories.map((category) => ({ action: category.action, label: category.label })),
    { action: 'fuse1', label: 'controlFuse1' }, { action: 'fuse2', label: 'controlFuse2' },
    { action: 'fuse3', label: 'controlFuse3' }, { action: 'fuse4', label: 'controlFuse4' }, { action: 'fuse5', label: 'controlFuse5' },
    { action: 'bounceToggle', label: 'controlBounce' },
  ] },
  { title: 'controlsGroupCamera', rows: [
    { action: 'frame', label: 'controlFrame' }, { action: 'zoomIn', label: 'controlZoomIn' }, { action: 'zoomOut', label: 'controlZoomOut' },
    { action: 'centerCamera', label: 'controlCenterCamera' }, { action: 'help', label: 'controlHelp' }, { action: 'pause', label: 'controlPause' },
  ] },
];

export function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const names: Record<string, string> = {
    ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', Backspace: 'Backspace',
    Enter: 'Enter', Escape: 'Esc', ShiftLeft: 'Shift', ShiftRight: 'Shift', Equal: '+', Minus: '−', NumpadAdd: 'Num +', NumpadSubtract: 'Num −',
  };
  return names[code] ?? code;
}

export function createControlsHelp(scene: Phaser.Scene, parent: Phaser.GameObjects.Container | Phaser.GameObjects.Layer, options: ControlsHelpOptions): Phaser.GameObjects.Container {
  const { x, y, width, height, compact = false, background = false, title = false, onRebind, gamepad = false, deviceProfile = null } = options;
  if (gamepad) createPadGlyphs(scene);
  const fontSize = accessibleTextSize(options.fontSize ?? (compact ? 15 : 17));
  const rowHeight = Math.max(options.rowHeight ?? (compact ? 23 : 27), fontSize * 1.4);
  const bindings = bindingsFor(state.settings.controls);
  const root = scene.add.container(x, y);
  parent.add(root);
  if (background) {
    const panel = scene.add.graphics().fillStyle(0x0b1220, 0.94).fillRect(-width / 2, -height / 2, width, height)
      .lineStyle(3, 0x5a3d2b).strokeRect(-width / 2, -height / 2, width, height)
      .lineStyle(1, 0x9cae8c, 0.8).strokeRect(-width / 2 + 5, -height / 2 + 5, width - 10, height - 10);
    root.add(panel);
  }
  let contentTop = -height / 2 + 16;
  if (title) {
    root.add(scene.add.text(0, contentTop + 14, t('controlsHelpTitle'), { ...textStyle(accessibleTextSize(34), { color: '#72e0cb' }) }).setOrigin(0.5));
    const deviceHelp = deviceProfile ? deviceActionGlyph(deviceProfile, 'help')?.label
      : gamepad ? padBindingsFor(state.settings.controls).help : undefined;
    const helpKeys = deviceHelp ?? bindings.help.map(formatKeyCode).join(' / ');
    root.add(scene.add.text(width / 2 - 22, contentTop + 14, `${helpKeys} · ${t('controlsClose')}`, {
      ...textStyle(accessibleTextSize(18), { color: '#aab6c8' }), align: 'right',
    }).setOrigin(1, 0.5));
    contentTop += 48;
  }
  const columns = compact ? [[controlsHelpGroups[0]!, controlsHelpGroups[1]!], [controlsHelpGroups[2]!, controlsHelpGroups[3]!]] : controlsHelpGroups.map((group) => [group]);
  const columnWidth = width / columns.length;
  columns.forEach((columnGroups, columnIndex) => {
    const columnLeft = -width / 2 + columnIndex * columnWidth + 12;
    let cursorY = contentTop;
    for (const group of columnGroups) {
      root.add(scene.add.text(columnLeft, cursorY, t(group.title), {
        ...textStyle(fontSize + 3, { color: '#ffe080' }),
      }).setOrigin(0, 0));
      cursorY += rowHeight + 3;
      for (const row of group.rows) {
        const rowY = cursorY + rowHeight / 2;
        const padKey = row.action ? padBindingsFor(state.settings.controls)[row.action] : undefined;
        const customGlyph = deviceProfile && row.action ? deviceActionGlyph(deviceProfile, row.action) : null;
        const keys = deviceProfile && row.action ? [customGlyph?.label ?? '—']
          : gamepad && row.action ? (padKey ? [padKey] : ['—']) : row.action ? bindings[row.action].slice(0, 2).map(formatKeyCode) : [...(row.keys ?? [])];
        if (!keys.length) keys.push('—');
        let right = columnLeft + columnWidth - 18;
        for (const key of keys.reverse()) {
          const capWidth = Math.max(34, Math.min(82, key.length * (fontSize * 0.58) + 12));
          if (!deviceProfile && gamepad && /^[ABXY]$/.test(key)) {
            root.add(scene.add.image(right - 12, rowY, `pad-glyph-${key}`).setDisplaySize(24, 24));
            root.add(scene.add.text(right - 12, rowY, key, { ...textStyle(14, { color: '#ffffff' }), align: 'center' }).setOrigin(0.5));
            right -= 29;
            continue;
          }
          const glyph = deviceProfile && row.action ? deviceActionGlyph(deviceProfile, row.action) : null;
          const cap = scene.add.graphics().fillStyle(0x293d4d, 1).fillRect(right - capWidth, rowY - 12, capWidth, 24)
            .lineStyle(2, 0x9cae8c, 0.9).strokeRect(right - capWidth, rowY - 12, capWidth, 24);
          if (glyph?.kind === 'hat') cap.lineStyle(2, 0xffcf6b, 1).strokeCircle(right - capWidth / 2, rowY, 10);
          root.add(cap);
          root.add(scene.add.text(right - capWidth / 2, rowY, key, {
            ...textStyle(fontSize - 1, { color: '#fff2c9' }), align: 'center', fixedWidth: capWidth - 4,
          }).setOrigin(0.5));
          right -= capWidth + 5;
        }
        root.add(scene.add.text(columnLeft, rowY, t(row.label), {
          ...textStyle(fontSize, { color: '#e5eaf2' }), fixedWidth: Math.max(64, right - columnLeft - 8),
        }).setOrigin(0, 0.5));
        cursorY += rowHeight;
      }
      cursorY += 8;
    }
  });
  if (onRebind) {
    const button = scene.add.text(0, height / 2 - 28, t('editControls'), {
      ...textStyle(accessibleTextSize(20), { color: '#ffe080' }), backgroundColor: '#253d55', padding: { x: 14, y: 7 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    button.on('pointerdown', onRebind);
    root.add(button);
  }
  return root;
}

function createPadGlyphs(scene: Phaser.Scene): void {
  const colors: Record<string, number> = { A: 0x58ab65, B: 0xd65353, X: 0x5886ce, Y: 0xd4b246 };
  for (const [label, color] of Object.entries(colors)) {
    const key = `pad-glyph-${label}`;
    if (scene.textures.exists(key)) continue;
    const graphics = scene.make.graphics({ x: 0, y: 0 });
    graphics.fillStyle(color).fillCircle(16, 16, 15).lineStyle(2, 0xffffff).strokeCircle(16, 16, 14);
    graphics.generateTexture(key, 32, 32); graphics.destroy();
  }
}