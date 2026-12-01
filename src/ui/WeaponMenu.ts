import Phaser from 'phaser';
import { t } from '../i18n';
import type { WeaponDef } from '../weapons/types';
import type { WeaponIconId } from './weaponIcons';
import { textStyle } from './theme';
import { weaponCategories } from '../input/weaponCategories';
import { bindingsFor } from '../input/bindings';
import { state } from '../config/matchConfig';

type Stock = { ammo: number | 'infinite'; delay: number };
type Card = {
  weapon: WeaponDef; zone: Phaser.GameObjects.Zone; background: Phaser.GameObjects.Graphics;
  icon: Phaser.GameObjects.Image; name: Phaser.GameObjects.Text; ammo: Phaser.GameObjects.Text;
  lockOverlay: Phaser.GameObjects.Graphics; lock: Phaser.GameObjects.Text; selectable: boolean;
  focused: boolean; state: string; column: number; row: number;
};
type ControlValue = number | 'low' | 'high';

const descriptions: Record<WeaponIconId, Parameters<typeof t>[0]> = {
  bazooka: 'flavourBazooka', gall_grenade: 'flavourGall', egg_sac: 'flavourEgg', skip: 'flavourSkip',
  formic_spit: 'flavourSpit', hopper_kick: 'flavourKick', blast_cocoon: 'flavourCocoon',
  antlion_pit: 'flavourPit', insecticide: 'flavourInsecticide', flamethrower: 'flavourFlamethrower', wings: 'flavourWings', silk_line: 'flavourSilkLine',
};

export class WeaponMenu {
  private readonly buttonBackground: Phaser.GameObjects.Graphics;
  private readonly buttonZone: Phaser.GameObjects.Zone;
  private readonly buttonIcon: Phaser.GameObjects.Image;
  private readonly buttonLabel: Phaser.GameObjects.Text;
  private readonly panel: Phaser.GameObjects.Container;
  private readonly title: Phaser.GameObjects.Text;
  private readonly keyHint: Phaser.GameObjects.Text;
  private readonly description: Phaser.GameObjects.Text;
  private readonly info: Phaser.GameObjects.Text;
  private readonly cards: Card[] = [];
  private opened = false;
  private readonly controls: { text: Phaser.GameObjects.Text; color: string; visible: boolean; label: string; locked: boolean }[] = [];
  private readonly confirm: Phaser.GameObjects.Text;
  private selectedId = '';
  private selectedName = '';
  private selectedIcon = '';
  private descriptionText = '';
  private focusIndex = 0;
  private touchMode = false;
  private inventory: Record<string, Stock> = {};
  private infoState = '';
  private longPress: Phaser.Time.TimerEvent | null = null;
  private heldCard = -1;
  private holdTriggered = false;
  private fuseLocked = false;
  private textScale = 1;

  constructor(
    private readonly scene: Phaser.Scene,
    layer: Phaser.GameObjects.Layer,
    weapons: WeaponDef[],
    private readonly select: (id: string) => void,
    private readonly configure: (value: ControlValue) => void,
    confirm: () => void,
    private readonly canOpen: () => boolean,
    private readonly reducedMotion: () => boolean,
    private readonly onOpenChange: (open: boolean) => void,
  ) {
    this.buttonBackground = scene.add.graphics();
    this.buttonIcon = scene.add.image(0, 0, 'wicon-bazooka');
    this.buttonLabel = scene.add.text(0, 0, '', textStyle(24)).setOrigin(0, 0);
    this.buttonZone = scene.add.zone(0, 0, 10, 10).setInteractive({ useHandCursor: true });
    this.buttonZone.setData('weaponMenuButton', true);
    layer.add([this.buttonBackground, this.buttonIcon, this.buttonLabel, this.buttonZone]);
    this.buttonZone.on('pointerdown', () => this.toggle());

    this.panel = scene.add.container(510, 540).setVisible(false).setAlpha(0);
    layer.add(this.panel);
    const background = scene.add.graphics();
    background.fillStyle(0x111c2c, 0.97).fillRoundedRect(-380, -325, 760, 650, 18);
    background.lineStyle(2, 0x52667c).strokeRoundedRect(-380, -325, 760, 650, 18);
    background.fillStyle(0x111c2c, 0.97).fillRoundedRect(380, -325, 360, 650, 18);
    background.lineStyle(2, 0x52667c).strokeRoundedRect(380, -325, 360, 650, 18);
    this.panel.add(background);
    this.title = scene.add.text(-330, -310, t('weapons'), { ...textStyle(34, { color: '#72e0cb' }) }).setOrigin(0, 0.5);
    this.keyHint = scene.add.text(330, -310, t('weaponPanelHint'), { ...textStyle(20, { color: '#aab6c8' }) }).setOrigin(1, 0.5);
    this.description = scene.add.text(0, 158, '', { ...textStyle(20, { color: '#d8e4ed' }), align: 'center', fixedWidth: 700 }).setOrigin(0.5);
    this.info = scene.add.text(405, -270, '', { ...textStyle(18, { color: '#d8e4ed' }), lineSpacing: 12, wordWrap: { width: 310 } });
    this.panel.add([this.title, this.keyHint, this.description, this.info]);

    const bindings = bindingsFor(state.settings.controls);
    weaponCategories.forEach((category, column) => {
      const x = -315 + column * 126;
      const keys = bindings[category.action].map((code) => this.keyLabel(code)).join(' / ');
      const header = scene.add.text(x, -252, `${keys}\n${t(category.label)}`, {
        ...textStyle(16, { color: '#a9cad3' }), align: 'center', fixedWidth: 116, fixedHeight: 48,
      }).setOrigin(0.5);
      this.panel.add(header);
      category.weapons.forEach((id, row) => {
        const weapon = weapons.find((entry) => entry.id === id);
        if (weapon) this.createCard(weapon, column, row, this.cards.length);
      });
    });
    const controlValues: ControlValue[] = [1, 2, 3, 4, 5, 'low', 'high'];
    controlValues.forEach((value, index) => {
      const label = typeof value === 'number' ? `⌛ ${value}s` : `${value === 'low' ? '↘' : '↗'} ${t(value)}`;
      const text = scene.add.text(-294 + index * 84, 235, label, {
        ...textStyle(18), backgroundColor: '#253d55',
        padding: { x: 5, y: 9 }, align: 'center', fixedWidth: 78, fixedHeight: 48,
      }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setVisible(false);
      text.on('pointerover', () => text.setBackgroundColor('#557b99'));
      text.on('pointerout', () => text.setBackgroundColor('#253d55'));
      text.on('pointerdown', () => this.configure(value));
      this.panel.add(text);
      this.controls.push({ text, color: '', visible: false, label, locked: false });
    });
    this.confirm = scene.add.text(0, 290, t('accept'), {
      ...textStyle(25), backgroundColor: '#253d55', padding: { x: 18, y: 10 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setVisible(false);
    this.confirm.on('pointerover', () => this.confirm.setBackgroundColor('#557b99'));
    this.confirm.on('pointerout', () => this.confirm.setBackgroundColor('#253d55'));
    this.confirm.on('pointerdown', confirm);
    this.panel.add(this.confirm);
    this.refreshBindings();
  }

  get isOpen(): boolean { return this.opened; }

  padMove(direction: -1 | 1): void { if (this.opened) this.moveFocus(0, direction); }
  padPick(): void { if (this.opened) this.pick(this.focusIndex); }

  toggle(): boolean {
    if (this.opened) { this.close(); return true; }
    if (!this.canOpen()) return false;
    this.open();
    return true;
  }

  close(): boolean {
    const wasOpen = this.opened;
    if (!wasOpen) return false;
    this.opened = false;
    this.longPress?.remove(); this.longPress = null; this.heldCard = -1;
    this.scene.tweens.killTweensOf(this.panel);
    this.panel.setVisible(false).setAlpha(0).setScale(1);
    this.onOpenChange(false);
    return true;
  }

  setTouchMode(touch: boolean): void {
    if (this.touchMode === touch) return;
    this.touchMode = touch;
    this.keyHint.setVisible(!touch);
    this.drawButton();
  }

  setTextScale(scale: number): void {
    this.textScale = Phaser.Math.Clamp(scale, 1, 1.5);
    this.info.setFontSize(18 * this.textScale).setLineSpacing(12 * this.textScale);
    this.description.setFontSize(20 * this.textScale);
    this.fitInfo();
    this.drawButton();
  }

  update(weapons: WeaponDef[], inventory: Record<string, { ammo: number | 'infinite'; delay: number }>, selected: WeaponDef, fuseMs: number, bounce: string, fuseLocked = false): void {
    this.inventory = inventory;
    this.fuseLocked = fuseLocked;
    if (this.selectedId !== selected.id) {
      this.selectedId = selected.id;
      this.selectedName = t(selected.nameKey);
      this.selectedIcon = `wicon-${selected.id}`;
      this.drawButton();
      const index = this.cards.findIndex((card) => card.weapon.id === selected.id);
      if (index >= 0) this.setFocus(index);
    }
    const fuseVisible = selected.kind === 'thrown' && !!selected.fuse?.selectable;
    this.controls.forEach((control, index) => {
      const visible = fuseVisible;
      if (control.visible !== visible) { control.visible = visible; control.text.setVisible(visible); }
      const locked = fuseLocked && fuseVisible;
      if (control.locked !== locked) {
        control.locked = locked;
        control.text.setText(locked ? t('schemeFuseLocked') : control.label).setAlpha(locked ? 0.65 : 1);
        if (locked) control.text.disableInteractive(); else control.text.setInteractive({ useHandCursor: true });
      }
      const active = index < 5 ? (index + 1) * 1000 === fuseMs : (index === 5 ? 'low' : 'high') === bounce;
      const color = active ? '#ffe080' : '#ffffff';
      if (control.color !== color) { control.color = color; control.text.setColor(color); }
    });
    const confirmVisible = selected.id === 'skip' || selected.id === 'wings' || selected.id === 'silk_line';
    if (this.confirm.visible !== confirmVisible) this.confirm.setVisible(confirmVisible);
    for (const card of this.cards) {
      const stock = inventory[card.weapon.id];
      const selectable = !!stock && stock.ammo !== 0 && stock.delay === 0;
      const state = `${stock?.ammo ?? 0}:${stock?.delay ?? 0}:${selectable}:${card.weapon.id === this.selectedId}:${card.focused}`;
      if (card.state === state) continue;
      card.state = state;
      card.selectable = selectable;
      this.drawCard(card, stock);
      card.icon.setAlpha(selectable ? 1 : 0.45);
      card.name.setAlpha(selectable ? 1 : 0.5);
      card.ammo.setAlpha(selectable ? 1 : 0.55);
      card.ammo.setText(stock?.ammo === 'infinite' ? '∞' : String(stock?.ammo ?? 0));
      card.lockOverlay.setVisible((stock?.delay ?? 0) > 0);
      card.lock.setText((stock?.delay ?? 0) > 0 ? `🔒 ${stock!.delay}` : '').setVisible((stock?.delay ?? 0) > 0);
    }
    if (weapons.length && !this.cards.some((card) => card.weapon.id === this.selectedId)) this.setFocus(0);
    if (this.opened) this.updateInfo();
  }

  handleKey(event: KeyboardEvent, nextWeapon = event.code === 'Tab'): boolean {
    if (!this.opened) return false;
    event.preventDefault();
    if (event.key === 'Escape') this.close();
    else if (nextWeapon) this.selectNext();
    else if (['ArrowLeft', 'a', 'A'].includes(event.key)) this.moveFocus(-1, 0);
    else if (['ArrowRight', 'd', 'D'].includes(event.key)) this.moveFocus(1, 0);
    else if (['ArrowUp', 'w', 'W'].includes(event.key)) this.moveFocus(0, -1);
    else if (['ArrowDown', 's', 'S'].includes(event.key)) this.moveFocus(0, 1);
    else if (event.key === 'Enter' || event.key === ' ') this.pick(this.focusIndex);
    return true;
  }

  private createCard(weapon: WeaponDef, column: number, row: number, index: number): void {
    const x = -315 + column * 126;
    const y = -116 + row * 130;
    const background = this.scene.add.graphics();
    const zone = this.scene.add.zone(x, y, 112, 124).setInteractive({ useHandCursor: true });
    const icon = this.scene.add.image(x, y - 20, `wicon-${weapon.id}`).setDisplaySize(50, 50);
    icon.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    const name = this.scene.add.text(x, y + 36, t(weapon.nameKey), {
      ...textStyle(16), align: 'center', fixedWidth: 104, fixedHeight: 42,
      wordWrap: { width: 102, useAdvancedWrap: true },
    }).setOrigin(0.5);
    const ammo = this.scene.add.text(x + 48, y - 57, '0', {
      ...textStyle(16, { color: '#fff2c9' }), backgroundColor: '#18251e', padding: { x: 5, y: 2 },
    }).setOrigin(1, 0);
    const lockOverlay = this.scene.add.graphics().setVisible(false);
    const lock = this.scene.add.text(x, y - 25, '', {
      ...textStyle(16), backgroundColor: '#101a28', padding: { x: 4, y: 3 },
    }).setOrigin(0.5).setVisible(false);
    const card: Card = { weapon, zone, background, icon, name, ammo, lockOverlay, lock, selectable: false, focused: false, state: '', column, row };
    this.cards.push(card);
    this.panel.add([background, icon, name, ammo, lockOverlay, lock, zone]);
    zone.on('pointerover', () => this.setFocus(index));
    zone.on('pointerdown', () => {
      if (!this.touchMode) { this.pick(index); return; }
      this.heldCard = index; this.holdTriggered = false;
      this.longPress?.remove();
      this.longPress = this.scene.time.delayedCall(500, () => { this.holdTriggered = true; this.setFocus(index); this.updateInfo(); });
    });
    zone.on('pointerup', () => {
      if (!this.touchMode || this.heldCard !== index) return;
      this.longPress?.remove(); this.longPress = null; this.heldCard = -1;
      if (!this.holdTriggered) this.pick(index);
    });
    zone.on('pointerout', () => { if (this.heldCard === index) { this.longPress?.remove(); this.longPress = null; this.heldCard = -1; } });
  }

  private open(): void {
    this.opened = true;
    this.onOpenChange(true);
    if (!this.cards[this.focusIndex]?.selectable) {
      const first = this.cards.findIndex((card) => card.selectable);
      if (first >= 0) this.setFocus(first);
    }
    this.panel.setVisible(true).setAlpha(0).setScale(this.reducedMotion() ? 1 : 0.96);
    this.scene.tweens.killTweensOf(this.panel);
    this.scene.tweens.add({
      targets: this.panel,
      alpha: 1,
      ...(this.reducedMotion() ? {} : { scale: 1 }),
      duration: 120,
      ease: 'Sine.Out',
    });
  }

  private pick(index: number): void {
    const card = this.cards[index];
    if (!card?.selectable || !this.canOpen()) return;
    this.select(card.weapon.id);
    this.close();
  }

  private selectNext(): void {
    if (!this.cards.length) return;
    for (let offset = 1; offset <= this.cards.length; offset++) {
      const index = (this.focusIndex + offset) % this.cards.length;
      if (this.cards[index]?.selectable) { this.setFocus(index); this.select(this.cards[index]!.weapon.id); return; }
    }
  }

  private moveFocus(dx: number, dy: number): void {
    const current = this.cards[this.focusIndex];
    if (!current) return;
    const candidates = this.cards.map((card, index) => ({ card, index })).filter(({ card }) => card.selectable &&
      (dx ? card.row === current.row && Math.sign(card.column - current.column) === dx : card.column === current.column && Math.sign(card.row - current.row) === dy));
    candidates.sort((a, b) => dx
      ? Math.abs(a.card.column - current.column) - Math.abs(b.card.column - current.column)
      : Math.abs(a.card.row - current.row) - Math.abs(b.card.row - current.row));
    const candidate = candidates[0] ?? this.cards.map((card, index) => ({ card, index })).find(({ card }) => card.selectable);
    if (candidate) this.setFocus(candidate.index);
  }

  private setFocus(index: number): void {
    if (!this.cards[index]) return;
    const previous = this.cards[this.focusIndex];
    if (previous) { previous.focused = false; previous.state = ''; }
    this.focusIndex = index;
    const next = this.cards[index]!;
    next.focused = true; next.state = '';
    const description = t(descriptions[next.weapon.id as WeaponIconId] ?? 'flavourBazooka');
    if (this.descriptionText !== description) { this.descriptionText = description; this.description.setText(description); }
    this.infoState = '';
    this.updateInfo();
    this.drawCard(next, this.inventory[next.weapon.id]);
    if (previous && previous !== next) this.drawCard(previous, this.inventory[previous.weapon.id]);
  }

  private updateInfo(): void {
    const weapon = this.cards[this.focusIndex]?.weapon;
    if (!weapon) return;
    const stock = this.inventory[weapon.id];
    const key = `${weapon.id}:${stock?.ammo}:${stock?.delay}:${this.fuseLocked}:${state.settings.language}`;
    if (key === this.infoState) return;
    this.infoState = key;
    const projectile = weapon.kind === 'projectile' || weapon.kind === 'thrown';
    const effect = projectile ? weapon.projectile.onImpact : undefined;
    const value = (number: number | undefined): string => number === undefined ? t('weaponUnknown') : String(number);
    const bar = (number: number | undefined): string => number === undefined ? '' : ` ${'▰'.repeat(Math.min(5, Math.ceil(number / 20)))}`;
    const fuse = projectile ? weapon.fuse : undefined;
    const fuseText = !fuse ? t('weaponUnknown') : fuse.selectable && !this.fuseLocked
      ? `${t('weaponVariable')} ${fuse.minMs / 1000}–${fuse.maxMs / 1000}s`
      : `${t('weaponFixed')} ${Math.max(fuse.minMs, Math.min(fuse.maxMs, 3000)) / 1000}s`;
    const bounces = weapon.kind === 'thrown';
    const wind = projectile ? Boolean(weapon.windFactor) : weapon.kind === 'spray';
    this.info.setText(`${t(weapon.nameKey)}\n\n✦ ${t('damage')}: ${value(effect?.maxDamage)}${bar(effect?.maxDamage)}\n◉ ${t('weaponRadius')}: ${value(effect?.damageRadius)}${bar(effect?.damageRadius)}\n⌛ ${t('weaponFuse')}: ${fuseText}\n↗ ${t('weaponBounce')}: ${t(bounces ? 'on' : 'off')}\n≈ ${t('weaponWind')}: ${t(wind ? 'on' : 'off')}\n▣ ${t('ammo')}: ${stock?.ammo === 'infinite' ? '∞' : stock?.ammo ?? 0}\n◷ ${t('delay')}: ${stock?.delay ?? 0}`);
    this.fitInfo();
  }

  private fitInfo(): void { this.info.setScale(Math.min(1, 570 / Math.max(1, this.info.height))); }

  private drawCard(card: Card, stock?: Stock): void {
    const x = -315 + card.column * 126;
    const y = -116 + card.row * 130 + (card.focused ? -2 : 0);
    const selected = card.weapon.id === this.selectedId;
    const highlighted = selected && card.selectable;
    card.background.clear();
    card.background.fillStyle(card.selectable ? (selected ? 0x1d3b46 : 0x162638) : 0x111a26, card.selectable ? 0.98 : 0.8)
      .fillRoundedRect(x - 56, y - 62, 112, 124, 10);
    if (highlighted) card.background.fillStyle(0x72e0cb, 0.12).fillRoundedRect(x - 53, y - 59, 106, 118, 8);
    card.background.lineStyle(highlighted ? 3 : card.focused ? 2 : 1, highlighted ? 0x72e0cb : card.focused ? 0x9bc7c3 : 0x405265, highlighted ? 1 : 0.85)
      .strokeRoundedRect(x - 56, y - 62, 112, 124, 10);
    card.zone.setPosition(x, y);
    card.icon.setPosition(x, y - 20);
    card.name.setPosition(x, y + 29);
    card.ammo.setPosition(x + 48, y - 57);
    card.lock.setPosition(x, y - 20);
    card.lockOverlay.clear();
    if ((stock?.delay ?? 0) > 0) card.lockOverlay.fillStyle(0x0b121b, 0.66).fillRoundedRect(x - 26, y - 45, 52, 52, 6);
    card.lockOverlay.setVisible((stock?.delay ?? 0) > 0);
  }

  private keyLabel(code: string): string {
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    if (code.startsWith('Arrow')) return code.slice(5);
    return code.replace('Numpad', 'Num ');
  }

  private drawButton(): void {
    const key = this.panelKeyLabel();
    const label = this.touchMode ? t('weapons') : `${this.selectedName || t('weapons')}  ${t('weaponButtonTab').replace('{key}', key)}`;
    if (this.buttonLabel.text !== label) this.buttonLabel.setText(label);
    const texture = this.selectedIcon || 'wicon-bazooka';
    if (this.buttonIcon.texture.key !== texture) this.buttonIcon.setTexture(texture);
    if (this.touchMode) {
      const x = 1640; const y = 900;
      this.buttonBackground.clear().fillStyle(0x253d55, 0.96).fillRoundedRect(x - 60, y - 60, 120, 120, 14)
        .lineStyle(2, 0x72e0cb).strokeRoundedRect(x - 60, y - 60, 120, 120, 14);
      this.buttonIcon.setDisplaySize(32, 32).setPosition(x, y - 20);
      this.buttonLabel.setOrigin(0.5).setPosition(x, y + 35).setFontSize(`${18 * this.textScale}px`);
      this.buttonZone.setPosition(x, y).setSize(120, 120);
    } else {
      const width = Math.max(220, this.buttonLabel.width + 78);
      this.buttonBackground.clear().fillStyle(0x253d55, 0.96).fillRoundedRect(35, 155, width, 58, 12)
        .lineStyle(2, 0x52667c).strokeRoundedRect(35, 155, width, 58, 12);
      this.buttonIcon.setDisplaySize(32, 32).setPosition(55, 184);
      this.buttonLabel.setOrigin(0, 0.5).setPosition(79, 184).setFontSize(`${24 * this.textScale}px`);
      this.buttonZone.setPosition(35 + width / 2, 184).setSize(width, 58);
    }
  }

  refreshBindings(): void {
    const hint = t('weaponPanelHint').replace('{key}', this.panelKeyLabel());
    if (this.keyHint.text !== hint) this.keyHint.setText(hint);
    this.drawButton();
  }

  private panelKeyLabel(): string {
    return bindingsFor(state.settings.controls).weaponPanel.map((code) => this.keyLabel(code)).join(' / ') || '—';
  }
}