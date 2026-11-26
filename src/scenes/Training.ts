import Phaser from 'phaser';
import { saveSettings, state } from '../config/matchConfig';
import { InputSource, type KeyBindings } from '../game/InputSource';
import { actions, bindingsFor, type Action } from '../input/bindings';
import { createPadSnapshot, livePads, padActionDown, padBindingsFor, padInUse, readJoystickProfiles, readStandardPad } from '../input/gamepad';
import { deviceActionGlyph, formatKeyCode } from '../ui/ControlsHelp';
import { FONT_TITLE, textStyle } from '../ui/theme';
import { isTouchDevice } from '../ui/device';
import { sfx } from '../audio/Sfx';
import { t, type TextKey } from '../i18n';
import { createNemesisMatch } from '../nemesis/nemesis';

type DrillAction = { label: TextKey; actions: Action[] };
type PracticeShot = { x: number; y: number; vx: number; vy: number; age: number; fuseMs: number | null; behindRock: boolean; blocked: boolean };

const width = 1920;
const height = 1080;
const groundY = 800;
const ledge = { left: 735, right: 1000, top: 660 };
const wall = { left: 1055, right: 1105, top: 570 };
const rock = { left: 1380, right: 1510, top: 650 };

const drillSteps: TextKey[] = [
  'trainingStepWalk', 'trainingStepJump', 'trainingStepBackflip', 'trainingStepStillTarget',
  'trainingStepWeapon', 'trainingStepGrenade', 'trainingStepMovingTarget',
];

export class Training extends Phaser.Scene {
  private keys: KeyBindings = new Set();
  private inputSource!: InputSource;
  private pad = createPadSnapshot();
  private readonly previousActions = new Set<Action>();
  private readonly currentActions = new Set<Action>();
  private readonly virtualKeys = new Set<string>();
  private readonly shots: PracticeShot[] = [];
  private arena!: Phaser.GameObjects.Graphics;
  private stepText!: Phaser.GameObjects.Text;
  private prompt!: Phaser.GameObjects.Text;
  private feedback!: Phaser.GameObjects.Text;
  private controls!: Phaser.GameObjects.Container;
  private panel: Phaser.GameObjects.Container | null = null;
  private skipModal: Phaser.GameObjects.Container | null = null;
  private x = 150;
  private y = groundY;
  private vx = 0;
  private vy = 0;
  private grounded = true;
  private angle = -0.22;
  private stage = 0;
  private chargeMs = 0;
  private charging = false;
  private previousCharge = false;
  private fuseMs = 3000;
  private selectedWeapon: 'bazooka' | 'grenade' = 'bazooka';
  private weaponPanelOpen = false;
  private panelChoice = 0;
  private lastInputPad = false;
  private touchEnabled = false;
  private uiPointer = false;
  private backflipUsed = false;
  private previousY = groundY;
  private targetX = 1620;
  private targetDirection = 1;
  private waitingForDuel = false;

  constructor() { super('Training'); }

  create(): void {
    this.keys.clear(); this.virtualKeys.clear(); this.previousActions.clear(); this.currentActions.clear(); this.shots.length = 0;
    this.x = 150; this.y = groundY; this.vx = 0; this.vy = 0; this.grounded = true; this.angle = -0.22;
    this.stage = 0; this.chargeMs = 0; this.charging = false; this.previousCharge = false; this.fuseMs = 3000;
    this.selectedWeapon = 'bazooka'; this.weaponPanelOpen = false; this.panelChoice = 0; this.panel = null; this.skipModal = null;
    this.lastInputPad = false; this.uiPointer = false; this.backflipUsed = false; this.previousY = groundY;
    this.targetX = 1620; this.targetDirection = 1; this.waitingForDuel = false;
    state.settings.trainingSeen = true;
    saveSettings();
    this.touchEnabled = state.settings.touchControls !== 'off' && (isTouchDevice() || state.settings.touchControls === 'on');
    this.arena = this.add.graphics();
    this.add.text(width / 2, 65, t('trainingMenu'), { ...textStyle(42, { color: '#ffcf6b' }), fontFamily: FONT_TITLE }).setOrigin(0.5);
    this.stepText = this.add.text(width / 2, 125, '', { ...textStyle(22, { color: '#9ce17b' }) }).setOrigin(0.5);
    this.prompt = this.add.text(width / 2, 190, '', { ...textStyle(34, { color: '#e5eaf2' }), align: 'center', wordWrap: { width: 1300 } }).setOrigin(0.5);
    this.controls = this.add.container(width / 2, 275);
    this.feedback = this.add.text(width / 2, 370, '', { ...textStyle(38, { color: '#ffcf6b' }), fontFamily: FONT_TITLE }).setOrigin(0.5).setVisible(false);
    this.inputSource = new InputSource(this.keys, () => !this.uiPointer && this.input.activePointer.leftButtonDown(), state.settings.controls, () => this.pad);
    this.createTouchControls();
    this.refreshStepText();
    this.drawArena();

    const keyDown = (event: KeyboardEvent): void => {
      if (event.repeat) return;
      if (event.code === 'Escape' || this.inputSource.isBound('pause', event.code)) {
        event.preventDefault();
        if (this.skipModal) this.closeSkipConfirmation(); else this.showSkipConfirmation();
        return;
      }
      if (this.lastInputPad) { this.lastInputPad = false; this.refreshControlChips(); }
      if (this.inputSource.hasBinding(event.code)) event.preventDefault();
      this.keys.add(event.code);
      if (this.skipModal && (event.code === 'Enter' || event.code === 'Space')) this.startNemesisDuel();
    };
    const keyUp = (event: KeyboardEvent): void => { this.keys.delete(event.code); };
    const pointerUp = (): void => { this.uiPointer = false; };
    this.input.keyboard?.on('keydown', keyDown);
    this.input.keyboard?.on('keyup', keyUp);
    this.input.on('pointerup', pointerUp);
    this.events.once('shutdown', () => {
      this.input.keyboard?.off('keydown', keyDown);
      this.input.keyboard?.off('keyup', keyUp);
      this.input.off('pointerup', pointerUp);
      this.releaseVirtualKeys();
    });
  }

  update(_time: number, delta: number): void {
    const elapsed = Math.min(delta, 40) / 1000;
    const devices = livePads();
    readStandardPad(devices, this.pad, state.settings.controls.devices ?? {});
    readJoystickProfiles(devices, state.settings.controls.devices ?? {}, actions, this.pad);
    if (padInUse(this.pad) && !this.lastInputPad) { this.lastInputPad = true; this.refreshControlChips(); }
    this.currentActions.clear();
    const padBindings = padBindingsFor(state.settings.controls);
    for (const action of actions) if (this.inputSource.isDown(action) || padActionDown(this.pad, action, padBindings)) this.currentActions.add(action);

    if (this.pressed('pause')) {
      if (this.skipModal) this.closeSkipConfirmation(); else this.showSkipConfirmation();
    }
    if (this.skipModal) {
      if (this.pressed('fire') || this.pressed('jump')) this.startNemesisDuel();
      this.rememberActions();
      this.drawArena();
      return;
    }
    if (this.waitingForDuel) { this.rememberActions(); return; }

    this.handleWeaponActions();
    if (this.weaponPanelOpen) { this.rememberActions(); this.drawArena(); return; }
    const input = this.inputSource.read();
    if (this.stage === 3 || this.stage === 5 || this.stage === 6) this.angle = Phaser.Math.Clamp(this.angle + input.aim * elapsed * 1.7, -1.05, 0.8);
    if (input.charge && !this.previousCharge) { this.chargeMs = 0; this.charging = true; }
    if (input.charge) this.chargeMs = Math.min(1800, this.chargeMs + delta);
    if (!input.charge && this.previousCharge && this.charging) this.firePracticeShot();
    this.previousCharge = input.charge;

    this.updatePlayer(input, elapsed);
    this.updateShots(elapsed);
    this.checkDrillProgress();
    this.drawArena();
    this.rememberActions();
  }

  private pressed(action: Action): boolean { return this.currentActions.has(action) && !this.previousActions.has(action); }

  private rememberActions(): void {
    this.previousActions.clear();
    for (const action of this.currentActions) this.previousActions.add(action);
  }

  private updatePlayer(input: ReturnType<InputSource['read']>, elapsed: number): void {
    this.previousY = this.y;
    this.vx = input.walk * (this.grounded ? 250 : 210);
    if (this.pressed('jump') && this.grounded) {
      this.vy = -570; this.grounded = false; sfx.play('jump', 44, 1.1);
    }
    if (this.pressed('backflip') && this.grounded) {
      this.vy = -640; this.vx = (input.walk || 1) * 290; this.grounded = false; this.backflipUsed = true; sfx.play('jump', 44, 1.25);
    }
    this.x = Phaser.Math.Clamp(this.x + this.vx * elapsed, 40, width - 40);
    if (!this.grounded) {
      this.vy += 980 * elapsed;
      this.y += this.vy * elapsed;
      if (this.stage === 1 && this.vy > 0 && this.previousY <= ledge.top && this.y >= ledge.top && this.x >= ledge.left - 20 && this.x <= ledge.right + 20) {
        this.y = ledge.top; this.vy = 0; this.grounded = true;
      } else if (this.y >= groundY) { this.y = groundY; this.vy = 0; this.grounded = true; }
    }
    if (this.stage === 2 && this.x > wall.left - 25 && this.x < wall.right + 25 && this.y > wall.top) {
      this.x = wall.left - 25; this.vx = 0;
    }
    this.targetX += this.targetDirection * 120 * elapsed;
    if (this.targetX > 1760 || this.targetX < 1510) this.targetDirection *= -1;
  }

  private handleWeaponActions(): void {
    if (this.stage !== 4 && this.stage !== 5) return;
    if (this.weaponPanelOpen) {
      if (this.pressed('walkLeft') || this.pressed('walkRight') || this.pressed('nextWeapon')) {
        this.panelChoice = (this.panelChoice + 1) % (this.stage === 5 ? 3 : 2);
        this.setWeaponPanel(true);
      } else if (this.pressed('jump') || this.pressed('fire')) {
        if (this.panelChoice === 2) { this.setFuse(); this.setWeaponPanel(false); }
        else this.chooseWeapon(this.panelChoice === 0 ? 'bazooka' : 'grenade');
        return;
      }
    }
    if (this.pressed('weaponPanel')) this.setWeaponPanel(!this.weaponPanelOpen);
    if (this.pressed('category1')) this.chooseWeapon('bazooka');
    if (this.pressed('category2')) this.chooseWeapon('grenade');
    if (this.stage === 5 && this.pressed('fuse2')) {
      this.setFuse();
    }
  }

  private setFuse(): void {
    this.fuseMs = 2000;
    this.feedback.setText(t('trainingFuseReady')).setVisible(true);
    this.time.delayedCall(1000, () => { if (this.feedback.active && this.stage === 5) this.feedback.setVisible(false); });
  }

  private chooseWeapon(weapon: 'bazooka' | 'grenade'): void {
    this.selectedWeapon = weapon;
    this.setWeaponPanel(false);
    if (this.stage === 4 && weapon !== 'bazooka') this.advanceStep();
  }

  private setWeaponPanel(open: boolean): void {
    this.weaponPanelOpen = open;
    this.panel?.destroy();
    this.panel = null;
    if (!open) return;
    const panel = this.add.container(width / 2, 720);
    const frame = this.add.graphics().fillStyle(0x101a24, 0.96).lineStyle(3, 0x9cae8c, 0.9).fillRoundedRect(-330, -100, 660, 200, 16).strokeRoundedRect(-330, -100, 660, 200, 16);
    panel.add(frame);
    const addChoice = (x: number, label: TextKey, choice: number, callback: () => void): void => {
      const button = this.add.text(x, 0, t(label), { ...textStyle(22, { color: '#fff2c9' }), backgroundColor: choice === this.panelChoice ? '#58793d' : '#315537', padding: { x: 10, y: 14 }, fixedWidth: 190, align: 'center' })
        .setOrigin(0.5).setInteractive({ useHandCursor: true });
      button.on('pointerdown', () => { this.uiPointer = true; callback(); });
      panel.add(button);
    };
    addChoice(-215, 'bazooka', 0, () => this.chooseWeapon('bazooka'));
    addChoice(0, 'gall', 1, () => this.chooseWeapon('grenade'));
    if (this.stage === 5) addChoice(215, 'trainingFuseReady', 2, () => { this.setFuse(); this.setWeaponPanel(false); });
    this.panel = panel;
  }

  private firePracticeShot(): void {
    this.charging = false;
    const grenade = this.stage === 5 && this.selectedWeapon === 'grenade';
    const strength = grenade ? 350 + Math.min(this.chargeMs, 1200) * 0.1 : 430 + Math.min(this.chargeMs, 900) * 0.25;
    this.shots.push({
      x: this.x + 18, y: this.y - 44,
      vx: Math.cos(this.angle) * strength, vy: Math.sin(this.angle) * strength,
      age: 0, fuseMs: grenade ? this.fuseMs : null, behindRock: false, blocked: false,
    });
  }

  private updateShots(elapsed: number): void {
    for (let index = this.shots.length - 1; index >= 0; index--) {
      const shot = this.shots[index]!;
      shot.age += elapsed * 1000;
      shot.x += shot.vx * elapsed;
      shot.y += shot.vy * elapsed;
      shot.vy += 380 * elapsed;
      if (shot.fuseMs !== null && !shot.blocked && shot.x > rock.right + 12) shot.behindRock = true;
      if (shot.fuseMs !== null && !shot.blocked && shot.x + 7 > rock.left && shot.x - 7 < rock.right && shot.y + 7 > rock.top) {
        shot.blocked = true; shot.vx *= -0.25; shot.vy = -70;
      }
      if (shot.fuseMs !== null && shot.y >= groundY - 8) {
        shot.y = groundY - 8; shot.vy = 0; shot.vx *= 0.9;
      }
      if (shot.fuseMs !== null && shot.age >= shot.fuseMs) {
        sfx.play('hit', 42, 1.2);
        if (this.stage === 5 && shot.fuseMs === 2000 && shot.behindRock && shot.x > rock.right) this.advanceStep();
        this.shots.splice(index, 1);
        continue;
      }
      const targetX = this.stage === 6 ? this.targetX : 1620;
      const targetY = 748;
      if (shot.fuseMs === null && (this.stage === 3 || this.stage === 6) && Math.hypot(shot.x - targetX, shot.y - targetY) < 38) {
        sfx.play('hit', 48, 1.4);
        this.shots.splice(index, 1);
        this.advanceStep();
        continue;
      }
      if (shot.x < 0 || shot.x > width || shot.y > height || shot.y < 0) this.shots.splice(index, 1);
    }
  }

  private checkDrillProgress(): void {
    if (this.stage === 0 && this.x >= 530) this.advanceStep();
    else if (this.stage === 1 && this.grounded && this.y === ledge.top && this.x >= ledge.left - 20 && this.x <= ledge.right + 20) this.advanceStep();
    else if (this.stage === 2 && this.backflipUsed && this.x > wall.right + 40 && this.y < wall.top) this.advanceStep();
  }

  private advanceStep(): void {
    if (this.stage >= drillSteps.length || this.waitingForDuel) return;
    this.stage++;
    sfx.play('click', 50, 1.25);
    this.weaponPanelOpen = false;
    this.panel?.destroy(); this.panel = null;
    this.refreshStepText();
    this.feedback.setText(t('trainingWellDone')).setVisible(true);
    this.time.delayedCall(850, () => { if (this.feedback.active && this.stage < drillSteps.length) this.feedback.setVisible(false); });
    if (this.stage >= drillSteps.length) {
      this.waitingForDuel = true;
      this.time.delayedCall(850, () => this.startNemesisDuel());
    }
  }

  private refreshStepText(): void {
    if (this.stage >= drillSteps.length) {
      this.prompt.setText(t('trainingWellDone'));
      this.stepText.setText(t('trainingReady'));
      this.controls.removeAll(true);
      return;
    }
    this.stepText.setText(`${t('trainingStep')} ${this.stage + 1}/7`);
    this.prompt.setText(t(drillSteps[this.stage]!));
    this.refreshControlChips();
    this.feedback.setVisible(false);
  }

  private drillActions(): DrillAction[] {
    const action = (label: TextKey, ...items: Action[]): DrillAction => ({ label, actions: items });
    switch (this.stage) {
      case 0: return [action('trainingActionWalk', 'walkLeft', 'walkRight')];
      case 1: return [action('trainingActionJump', 'jump')];
      case 2: return [action('trainingActionWalk', 'walkRight'), action('trainingActionBackflip', 'backflip')];
      case 3: return [action('trainingActionAim', 'aimUp', 'aimDown'), action('trainingActionFire', 'fire')];
      case 4: return [action('trainingActionWeapon', 'weaponPanel', ...(this.lastInputPad ? ['jump' as Action] : ['category2' as Action]))];
      case 5: return [action('trainingActionFuse', this.lastInputPad ? 'weaponPanel' : 'fuse2'), action('trainingActionAim', 'aimUp', 'aimDown'), action('trainingActionFire', 'fire')];
      default: return [action('trainingActionAim', 'aimUp', 'aimDown'), action('trainingActionFire', 'fire')];
    }
  }

  private refreshControlChips(): void {
    this.controls.removeAll(true);
    const rows = this.drillActions();
    const bindings = bindingsFor(state.settings.controls);
    const padBindings = padBindingsFor(state.settings.controls);
    const box = this.add.graphics().fillStyle(0x101a24, 0.9).lineStyle(2, 0x64865b, 0.9).fillRoundedRect(-690, -42, 1380, 84, 14).strokeRoundedRect(-690, -42, 1380, 84, 14);
    this.controls.add(box);
    this.controls.add(this.add.text(-650, -30, t('trainingControls'), { ...textStyle(16, { color: '#9ce17b' }) }).setOrigin(0, 0.5));
    const padColors: Record<string, number> = { A: 0x58ab65, B: 0xd65353, X: 0x5886ce, Y: 0xd4b246 };
    rows.forEach((row, rowIndex) => {
      const y = rows.length === 1 ? 10 : rows.length === 2 ? -12 + rowIndex * 35 : -19 + rowIndex * 25;
      this.controls.add(this.add.text(-650, y, `${t(row.label)}:`, { ...textStyle(18, { color: '#e5eaf2' }) }).setOrigin(0, 0.5));
      let cursor = -370;
      for (const action of row.actions) {
        const device = this.pad.deviceKey ? state.settings.controls.devices?.[this.pad.deviceKey] : undefined;
        const values = this.lastInputPad ? [device ? deviceActionGlyph(device, action)?.label ?? '—' : String(padBindings[action] ?? '—')]
          : this.touchEnabled ? [this.touchLabel(action)]
            : bindings[action].slice(0, 1).map(formatKeyCode);
        for (const value of values) {
          const isPadGlyph = this.lastInputPad && Object.hasOwn(padColors, value);
          const capWidth = isPadGlyph ? 28 : Math.max(42, Math.min(150, value.length * 12 + 18));
          const cap = this.add.graphics().fillStyle(isPadGlyph ? padColors[value]! : 0x293d4d, 1);
          if (isPadGlyph) cap.fillCircle(cursor + 14, y, 13).lineStyle(2, 0xffffff, 0.9).strokeCircle(cursor + 14, y, 12);
          else cap.fillRoundedRect(cursor, y - 14, capWidth, 28, 5).lineStyle(1, 0x9cae8c, 0.9).strokeRoundedRect(cursor, y - 14, capWidth, 28, 5);
          this.controls.add(cap);
          this.controls.add(this.add.text(cursor + capWidth / 2, y, value, { ...textStyle(15, { color: '#fff2c9' }), align: 'center', fixedWidth: capWidth - 4 }).setOrigin(0.5));
          cursor += capWidth + 7;
        }
      }
    });
  }

  private touchLabel(action: Action): string {
    if (action === 'walkLeft') return '◀';
    if (action === 'walkRight') return '▶';
    if (action === 'jump') return t('trainingTouchJump');
    if (action === 'backflip') return t('trainingTouchBackflip');
    if (action === 'fire') return t('trainingTouchFire');
    if (action === 'fuse2') return t('trainingTouchFuse');
    if (action === 'weaponPanel' || action === 'category2') return t('trainingTouchWeapons');
    if (action === 'aimUp') return '↑';
    if (action === 'aimDown') return '↓';
    return t('trainingActionPause');
  }

  private createTouchControls(): void {
    if (!this.touchEnabled) return;
    const buttons: { action: Action; label: string; x: number; y: number }[] = [
      { action: 'walkLeft', label: '◀', x: 170, y: 980 }, { action: 'walkRight', label: '▶', x: 340, y: 980 },
      { action: 'jump', label: t('trainingTouchJump'), x: 510, y: 980 }, { action: 'backflip', label: t('trainingTouchBackflip'), x: 680, y: 980 },
      { action: 'aimUp', label: '↑', x: 850, y: 980 }, { action: 'aimDown', label: '↓', x: 1020, y: 980 },
      { action: 'fire', label: t('trainingTouchFire'), x: 1190, y: 980 }, { action: 'weaponPanel', label: t('trainingTouchWeapons'), x: 1360, y: 980 },
      { action: 'fuse2', label: t('trainingTouchFuse'), x: 1530, y: 980 }, { action: 'pause', label: t('trainingActionPause'), x: 1700, y: 980 },
    ];
    this.input.addPointer(2);
    const keyBindings = bindingsFor(state.settings.controls);
    for (const { action, label, x, y } of buttons) {
      const group = this.add.container(x, y);
      const graphic = this.add.graphics().fillStyle(0x213a32, 0.94).lineStyle(2, 0x9ce17b, 0.9).fillRoundedRect(-82, -34, 164, 68, 12).strokeRoundedRect(-82, -34, 164, 68, 12);
      const text = this.add.text(0, 0, label, { ...textStyle(17, { color: '#fff2c9' }), align: 'center', fixedWidth: 150, wordWrap: { width: 150 } }).setOrigin(0.5);
      const zone = this.add.zone(0, 0, 164, 68).setInteractive();
      const codes = keyBindings[action];
      zone.on('pointerdown', () => { this.uiPointer = true; if (action === 'pause') { this.showSkipConfirmation(); return; } for (const code of codes) { this.keys.add(code); this.virtualKeys.add(code); } });
      const release = (): void => { for (const code of codes) { this.keys.delete(code); this.virtualKeys.delete(code); } };
      zone.on('pointerup', release); zone.on('pointerout', release);
      group.add([graphic, text, zone]);
    }
  }

  private releaseVirtualKeys(): void {
    for (const key of this.virtualKeys) this.keys.delete(key);
    this.virtualKeys.clear();
  }


  private showSkipConfirmation(): void {
    if (this.skipModal) return;
    const modal = this.add.container(width / 2, height / 2);
    const frame = this.add.graphics().fillStyle(0x0b1220, 0.97).lineStyle(4, 0x9cae8c, 0.95).fillRoundedRect(-390, -190, 780, 380, 20).strokeRoundedRect(-390, -190, 780, 380, 20);
    modal.add(frame);
    modal.add(this.add.text(0, -105, t('trainingSkipTitle'), { ...textStyle(38, { color: '#ffcf6b' }), fontFamily: FONT_TITLE }).setOrigin(0.5));
    modal.add(this.add.text(0, -30, t('trainingSkipDesc'), { ...textStyle(24, { color: '#e5eaf2' }), align: 'center', wordWrap: { width: 650 } }).setOrigin(0.5));
    const addButton = (x: number, label: TextKey, callback: () => void): void => {
      const text = this.add.text(x, 90, t(label), { ...textStyle(23, { color: '#fff2c9' }), backgroundColor: '#315537', padding: { x: 16, y: 12 }, fixedWidth: 290, align: 'center' })
        .setOrigin(0.5).setInteractive({ useHandCursor: true });
      text.on('pointerdown', () => { this.uiPointer = true; callback(); }); modal.add(text);
    };
    addButton(-165, 'trainingSkip', () => this.startNemesisDuel());
    addButton(165, 'trainingContinue', () => this.closeSkipConfirmation());
    this.skipModal = modal;
  }

  private closeSkipConfirmation(): void { this.skipModal?.destroy(); this.skipModal = null; }

  private startNemesisDuel(): void {
    const scheme = structuredClone(state.scheme);
    const match = createNemesisMatch({ ...structuredClone(state.match), scheme }, 'carnicero', t('nemesisCarnicero'));
    if (match.teams[1]) match.teams[1].cpuLevel = 'larva';
    this.scene.start('NemesisIntro', { match, scheme: match.scheme });
  }

  private drawArena(): void {
    const graphics = this.arena;
    graphics.clear().fillStyle(0x111d29).fillRect(0, 0, width, height)
      .fillStyle(0x203b39).fillEllipse(270, 785, 680, 210).fillEllipse(980, 790, 760, 230).fillEllipse(1710, 775, 820, 220)
      .fillStyle(0x334f3a).fillRect(0, groundY, width, height - groundY)
      .lineStyle(4, 0x8db16a).lineBetween(0, groundY, width, groundY);
    for (let x = 18; x < width; x += 44) graphics.lineStyle(2, 0x64865b, 0.7).lineBetween(x, groundY - 2, x - 5, groundY - 10);
    if (this.stage <= 2) {
      graphics.fillStyle(0x706447).fillRect(ledge.left, ledge.top, ledge.right - ledge.left, groundY - ledge.top)
        .fillStyle(0x9f9367).fillRect(ledge.left - 12, ledge.top - 10, ledge.right - ledge.left + 24, 12);
    }
    if (this.stage === 0) {
      graphics.lineStyle(7, 0xe9d99d).lineBetween(530, groundY, 530, groundY - 100)
        .fillStyle(0xffcf6b).fillTriangle(532, groundY - 98, 590, groundY - 84, 532, groundY - 65);
    }
    if (this.stage >= 2 && this.stage <= 3) {
      graphics.fillStyle(0x60462f).fillRect(wall.left, wall.top, wall.right - wall.left, groundY - wall.top)
        .fillStyle(0x99774c).fillRect(wall.left - 12, wall.top - 9, wall.right - wall.left + 24, 12);
    }
    if (this.stage === 3 || this.stage === 4) this.drawMushroom(1620, 748, false);
    if (this.stage === 5) {
      graphics.fillStyle(0x665c4a).fillRoundedRect(rock.left, rock.top, rock.right - rock.left, groundY - rock.top, 22)
        .lineStyle(3, 0xb0a07c).strokeRoundedRect(rock.left, rock.top, rock.right - rock.left, groundY - rock.top, 22);
      graphics.lineStyle(3, 0xffcf6b, 0.85).strokeCircle(rock.right + 80, 758, 31);
      this.drawMushroom(rock.right + 80, 748, false);
    }
    if (this.stage === 6) this.drawMushroom(this.targetX, 748, true);
    graphics.lineStyle(3, 0xa2c879, 0.6).lineBetween(this.x - 17, this.y - 20, this.x + 17, this.y - 20);
    graphics.fillStyle(0x81a84d).fillEllipse(this.x, this.y - 23, 42, 31).fillEllipse(this.x, this.y - 45, 28, 23)
      .fillStyle(0xf4f0d7).fillCircle(this.x - 6, this.y - 48, 3).fillCircle(this.x + 6, this.y - 48, 3)
      .fillStyle(0x132319).fillCircle(this.x - 5, this.y - 48, 1.5).fillCircle(this.x + 7, this.y - 48, 1.5);
    graphics.lineStyle(3, 0x81a84d).lineBetween(this.x - 8, this.y - 55, this.x - 18, this.y - 66).lineBetween(this.x + 8, this.y - 55, this.x + 18, this.y - 66);
    if (this.stage === 3 || this.stage === 5 || this.stage === 6) graphics.lineStyle(4, 0xffcf6b, 0.9)
      .lineBetween(this.x + 18, this.y - 44, this.x + 18 + Math.cos(this.angle) * 70, this.y - 44 + Math.sin(this.angle) * 70);
    for (const shot of this.shots) {
      graphics.fillStyle(shot.fuseMs === null ? 0xffcf6b : 0x8fd16a).fillCircle(shot.x, shot.y, 8);
      if (shot.fuseMs !== null) graphics.lineStyle(2, 0xffcf6b).strokeCircle(shot.x, shot.y, 13);
    }
  }

  private drawMushroom(x: number, y: number, moving: boolean): void {
    const graphics = this.arena;
    graphics.fillStyle(0xe4d8b8).fillRoundedRect(x - 12, y - 12, 24, 42, 8)
      .fillStyle(moving ? 0xffcf6b : 0xd56c56).fillEllipse(x, y - 25, 72, 42)
      .fillStyle(0xfff0cc).fillCircle(x - 14, y - 29, 5).fillCircle(x + 13, y - 20, 4).fillCircle(x + 2, y - 35, 3)
      .lineStyle(3, 0x192a29).lineBetween(x - 7, y - 2, x - 2, y - 2).lineBetween(x + 4, y - 2, x + 9, y - 2);
    if (moving) graphics.lineStyle(3, 0xffcf6b, 0.55).lineBetween(x - 45, y + 34, x + 45, y + 34);
  }
}