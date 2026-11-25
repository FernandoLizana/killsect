import Phaser from 'phaser';
import { t } from '../i18n';
import type { WeaponDef } from '../weapons/types';

export class WeaponMenu {
  private readonly button: Phaser.GameObjects.Text;
  private readonly slots: Phaser.GameObjects.Text[] = [];
  private opened = false;
  private readonly controls: Phaser.GameObjects.Text[] = [];
  private readonly confirm: Phaser.GameObjects.Text;
  private buttonText = '';
  private readonly slotTexts: string[] = [];
  private readonly slotAlphas: number[] = [];
  private readonly controlColors: string[] = [];

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, weapons: WeaponDef[], select: (id: string) => void, configure: (value: number | 'low' | 'high') => void, confirm: () => void) {
    this.button = scene.add.text(35, 155, t('weapons'), { fontSize: '28px', backgroundColor: '#253d55', padding: { x: 16, y: 12 } }).setInteractive({ useHandCursor: true });
    layer.add(this.button);
    this.button.on('pointerdown', () => { this.opened = !this.opened; this.refresh(); });
    weapons.forEach((weapon, i) => {
      const slot = scene.add.text(35 + (i % 2) * 280, 220 + Math.floor(i / 2) * 80, '', { fontSize: '23px', backgroundColor: '#253d55', fixedWidth: 270, fixedHeight: 70, padding: { x: 8, y: 8 } }).setInteractive({ useHandCursor: true });
      slot.on('pointerover', () => slot.setBackgroundColor('#557b99'));
      slot.on('pointerout', () => slot.setBackgroundColor('#253d55'));
      slot.on('pointerdown', () => { select(weapon.id); this.opened = false; this.refresh(); });
      layer.add(slot); this.slots.push(slot);
    });
    [1, 2, 3, 4, 5, 'low', 'high'].forEach((value, i) => {
      const control = scene.add.text(35 + i * 95, 800, typeof value === 'number' ? `${value}s` : t(value as 'low' | 'high'), { fontSize: '22px', backgroundColor: '#253d55', padding: { x: 10, y: 10 } }).setInteractive({ useHandCursor: true });
      control.on('pointerover', () => control.setBackgroundColor('#557b99'));
      control.on('pointerout', () => control.setBackgroundColor('#253d55'));
      control.on('pointerdown', () => configure(value as number | 'low' | 'high'));
      layer.add(control); this.controls.push(control);
    });
    this.confirm = scene.add.text(35, 800, t('accept'), { fontSize: '28px', backgroundColor: '#253d55', padding: { x: 16, y: 12 } }).setInteractive({ useHandCursor: true });
    this.confirm.on('pointerover', () => this.confirm.setBackgroundColor('#557b99'));
    this.confirm.on('pointerout', () => this.confirm.setBackgroundColor('#253d55'));
    this.confirm.on('pointerdown', confirm); layer.add(this.confirm);
    this.refresh();
  }

  close(): boolean { const wasOpen = this.opened; this.opened = false; this.refresh(); return wasOpen; }
  update(weapons: WeaponDef[], inventory: Record<string, { ammo: number | 'infinite'; delay: number }>, selected: WeaponDef, fuseMs: number, bounce: string): void {
    const buttonText = `${t('weapons')}: ${t(selected.nameKey)}`;
    if (this.buttonText !== buttonText) {
      this.buttonText = buttonText;
      this.button.setText(buttonText);
    }
    weapons.forEach((weapon, i) => {
      const item = inventory[weapon.id];
      const slotText = `${t(weapon.nameKey)}\n${t('ammo')}: ${item.ammo === 'infinite' ? '∞' : item.ammo} · ${t('delay')}: ${item.delay}`;
      if (this.slotTexts[i] !== slotText) {
        this.slotTexts[i] = slotText;
        this.slots[i]!.setText(slotText);
      }
      const alpha = item.ammo === 0 || item.delay > 0 ? 0.5 : 1;
      if (this.slotAlphas[i] !== alpha) {
        this.slotAlphas[i] = alpha;
        this.slots[i]!.setAlpha(alpha);
      }
    });
    this.controls.forEach((control, i) => {
      const visible = selected.kind === 'thrown' && (i >= 5 || !!selected.fuse?.selectable);
      if (control.visible !== visible) control.setVisible(visible);
      const color = (i < 5 ? (i + 1) * 1000 === fuseMs : (i === 5 ? 'low' : 'high') === bounce) ? '#ffe080' : '#ffffff';
      if (this.controlColors[i] !== color) {
        this.controlColors[i] = color;
        control.setColor(color);
      }
    });
    const confirmVisible = selected.id === 'skip' || selected.id === 'wings';
    if (this.confirm.visible !== confirmVisible) this.confirm.setVisible(confirmVisible);
  }
  private refresh(): void { this.slots.forEach((slot) => slot.setVisible(this.opened)); }
}