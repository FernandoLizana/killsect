import Phaser from 'phaser';
import { state, type MatchConfig, type PlanetPreset } from '../config/matchConfig';
import { artKey, type ArtKey } from '../assets/art';
import { t } from '../i18n';
import { baseRadius } from '../planet';
import { TerrainBitmap } from '../terrain/TerrainBitmap';
import { ProjectileSystem } from '../weapons/projectile-system';
import { WeaponRegistry } from '../weapons/registry';
import type { Vec2, WeaponDef } from '../weapons/types';
import { TurnManager } from '../game/TurnManager';
import { stateHash, type InputState, type TurnAction } from '../game/TurnAction';
import { presets } from '../terrain/presets';
import { sfx } from '../audio/Sfx';
import { createInsect, drawInsectView, type InsectActor } from '../game/Insect';
import { findSurface, stepInsect } from '../game/InsectPhysics';
import { InputSource, ReplayInputSource, type KeyBindings, type InputProvider } from '../game/InputSource';
import { MatchFlow, type FlowEvent } from '../game/MatchFlow';
import { CameraRig } from '../game/CameraRig';
import { Hud } from '../ui/Hud';
import { WeaponMenu } from '../ui/WeaponMenu';
import { Particles } from '../fx/Particles';
import { matchRandom } from '../game/Random';
import { WorldObjects } from '../game/WorldObjects';
import { hitscan } from '../weapons/hitscan';
import { meleeContains } from '../weapons/melee';
import { SimParticles, type SimParticle } from '../sim/SimParticles';
import { tickStatus, type Status } from '../sim/Status';
import type { OnlineStartPayload } from '../online/api';

const WIDTH = 1920;
const HEIGHT = 1080;
const CENTER = new Phaser.Math.Vector2(WIDTH / 2, HEIGHT / 2);
const WORLD_HALF = 1600;
const WALK_SPEED = 220;
const JUMP_SPEED = 420;
const STEP = 1 / 120;

type Actor = InsectActor;
type Star = { x: number; y: number; radius: number; alpha: number; twinkle: boolean; phase: number };
type StarLayer = { graphics: Phaser.GameObjects.Graphics; stars: Star[] };
type Replay = { actions: TurnAction[]; failed: boolean; ticks: number };

export class Game extends Phaser.Scene {
  private match!: MatchConfig;
  private terrain!: TerrainBitmap;
  private hint!: Phaser.GameObjects.Text;
  private inputSource!: InputProvider;
  private liveInput!: InputProvider;
  private replay: Replay | null = null;
  private jumpHeld = false;
  private weapon!: WeaponDef;
  private weapons!: WeaponRegistry;
  private weaponMenu!: WeaponMenu;
  private inventory: Record<string, { ammo: number | 'infinite'; delay: number }>[] = [];
  private pendingWeapon: string | null = null;
  private uiPointer = false;
  private fuseMs = 3000;
  private bounceMode: 'low' | 'high' = 'low';
  private pendingSkip = false;
  private turnRandom: () => number = () => 0;
  private shotCount = 0;
  private scorches: { pos: Vec2; team: number }[] = [];
  private projectiles!: ProjectileSystem;
  private objects = new WorldObjects();
  private simParticles = new SimParticles();
  private statuses: Record<string, Status> = {};
  private wind: Vec2 = { x: 0, y: 0 };
  private sprayMs = -1;
  private emitted = 0;
  private sprayHits: Record<string, Record<string, number>> = {};
  private fireCooldown: Record<string, number> = {};
  private wingEnergy = 0;
  private wingActive = false;
  private touchFly = false;
  private touchWalk = 0;
  private wingLabel!: Phaser.GameObjects.Text;
  private weaponGraphics!: Phaser.GameObjects.Graphics;
  private charging = false;
  private cancelCharge = false;
  private fireHeld = false;
  private chargeMs = 0;
  private walkDirection = 0;
  private trail: { x: number; y: number; life: number }[] = [];
  private pendingTurnBanner: string | null = null;
  private pendingRoundBanner: { title: string; outcome: FlowEvent } | null = null;
  private pendingDamageNumbers: { x: number; y: number; amount: number }[] = [];
  private pendingDeaths: Actor[] = [];
  private pendingFlashes: Actor[] = [];
  private actors: Actor[] = [];
  private voiceHp = new Map<string, number>();
  private voiceTurnId: string | null = null;
  private voiceShotActorId: string | null = null;
  private voiceShotHit = false;
  private voiceActionTurn = -1;
  private turns!: TurnManager;
  private flow!: MatchFlow;
  private hud!: Hud;
  private cameraRig!: CameraRig;
  private particles!: Particles;
  private scores: number[] = [0, 0];
  private round = 1;
  private matchMs = 0;
  private ending = false;
  private worldLayer!: Phaser.GameObjects.Layer;
  private uiLayer!: Phaser.GameObjects.Layer;
  private hitStop = 0;
  private footstepAt = 0;
  private frameAccumulator = 0;
  private tick = 0;
  private simTicks = 0;
  private actions: TurnAction[] = [];
  private action!: TurnAction;
  private starLayers: StarLayer[] = [];
  private online = false;
  private onlineRoomCode = '';
  private onlineStart: OnlineStartPayload | null = null;
  private gravityAt = (pos: Vec2): Phaser.Math.Vector2 => new Phaser.Math.Vector2(CENTER.x - pos.x, CENTER.y - pos.y).normalize().scale(presets[this.match.planetPreset].gravityStrength);

  constructor() {
    super('Game');
  }

  init(data: { match?: MatchConfig; scores?: number[]; round?: number; matchMs?: number; actions?: TurnAction[]; replay?: Replay; online?: boolean; roomCode?: string; playerToken?: string; startPayload?: OnlineStartPayload }): void {
    this.match = data.match ?? state.match;
    this.online = data.online === true; this.onlineRoomCode = data.roomCode ?? ''; this.onlineStart = data.startPayload ?? null;
    this.scores = data.scores ?? [0, 0]; this.round = data.round ?? 1; this.matchMs = data.matchMs ?? 0; this.ending = false;
    this.jumpHeld = false;
    this.charging = false; this.fireHeld = true; this.cancelCharge = false;
    this.chargeMs = 0; this.trail = []; this.starLayers = [];
    this.actors = []; this.hitStop = 0; this.pendingTurnBanner = null; this.pendingRoundBanner = null;
    this.pendingDamageNumbers = []; this.pendingDeaths = []; this.pendingFlashes = [];
    this.frameAccumulator = 0; this.tick = 0; this.simTicks = 0; this.actions = data.actions ?? [];
    this.replay = data.replay ?? null;
    this.objects = new WorldObjects();
    this.simParticles = new SimParticles(); this.statuses = {}; this.sprayHits = {}; this.fireCooldown = {}; this.sprayMs = -1;
    this.wingEnergy = 0; this.wingActive = false; this.touchFly = false; this.touchWalk = 0;
    this.voiceHp.clear(); this.voiceTurnId = null; this.voiceShotActorId = null; this.voiceShotHit = false; this.voiceActionTurn = -1;
    this.scorches = [];
    this.pendingWeapon = null; this.uiPointer = false; this.fuseMs = 3000; this.bounceMode = 'low'; this.pendingSkip = false;
    this.registry.set('turnActions', this.actions);
  }

  create(): void {
    sfx.setMusic('game'); this.footstepAt = 0;
    this.worldLayer = this.add.layer();
    this.uiLayer = this.add.layer();
    const levelArt: Record<PlanetPreset, ArtKey> = { small: 'bg-pebble', medium: 'bg-moss-moon', large: 'bg-dust-giant' };
    const backgroundKey = artKey(this, levelArt[this.match.planetPreset]);
    if (backgroundKey) {
      const source = this.textures.get(backgroundKey).getSourceImage();
      const scale = Math.max(3800 / source.width, 2400 / source.height);
      const background = this.add.image(CENTER.x, CENTER.y, backgroundKey).setDisplaySize(source.width * scale, source.height * scale);
      this.worldLayer.add(background);
    }
    const random = new Phaser.Math.RandomDataGenerator(['stars']);
    for (const layer of [{ factor: 0.12, count: 100 }, { factor: 0.36, count: 72 }, { factor: 0.72, count: 48 }]) {
      const graphics = this.add.graphics().setScrollFactor(layer.factor);
      this.worldLayer.add(graphics);
      const stars = Array.from({ length: layer.count }, () => ({
        x: random.between(CENTER.x - WORLD_HALF, CENTER.x + WORLD_HALF),
        y: random.between(CENTER.y - WORLD_HALF, CENTER.y + WORLD_HALF),
        radius: random.realInRange(0.8, 2.2),
        alpha: random.realInRange(0.25, 0.75),
        twinkle: random.between(0, 4) === 0,
        phase: random.realInRange(0, Math.PI * 2),
      }));
      this.starLayers.push({ graphics, stars });
    }

    const atmosphere = this.add.graphics();
    const atmosphereColor = this.match.planetPreset === 'medium' ? 0x82e0a1 : this.match.planetPreset === 'large' ? 0xe7ad65 : 0xb9a99a;
    const radius = baseRadius[this.match.planetPreset];
    atmosphere.lineStyle(36, atmosphereColor, 0.045).strokeCircle(CENTER.x, CENTER.y, radius + 24);
    atmosphere.lineStyle(20, atmosphereColor, 0.08).strokeCircle(CENTER.x, CENTER.y, radius + 12);
    atmosphere.lineStyle(8, atmosphereColor, 0.14).strokeCircle(CENTER.x, CENTER.y, radius + 4);
    this.worldLayer.add(atmosphere);
    this.terrain = new TerrainBitmap(this, CENTER, this.match.planetSeed + (this.round - 1) * 7919, this.match.planetPreset);
    this.worldLayer.add(this.terrain.image);

    const count = this.match.teams.reduce((sum, team) => sum + team.insects, 0);
    const remaining = this.match.teams.map((team) => team.insects);
    const spawnTeams: number[] = [];
    while (spawnTeams.length < count) {
      this.match.teams.forEach((_team, teamIndex) => {
        if (remaining[teamIndex] > 0) { spawnTeams.push(teamIndex); remaining[teamIndex]--; }
      });
    }
    const roundSeed = this.match.planetSeed + (this.round - 1) * 7919;
    const randomAngle = matchRandom(roundSeed, 0, 0)() * Math.PI * 2;
    spawnTeams.forEach((teamIndex, index) => {
      const team = this.match.teams[teamIndex];
      const angle = randomAngle + 2 * Math.PI * index / count;
      const up = new Phaser.Math.Vector2(Math.cos(angle), Math.sin(angle));
      const start = CENTER.clone().add(up.clone().scale(baseRadius[this.match.planetPreset] + 40));
      const surfacePosition = findSurface(start, up, 0, 85, this.terrain);
      const position = surfacePosition ? surfacePosition.clone() : start;
      const localUp = this.terrain.normalAt(position);
      const actor = createInsect(this, { id: String(index), team: teamIndex, hp: this.match.hp, species: team.species, color: team.color, position, localUp });
      this.worldLayer.add(actor.insect); this.worldLayer.add(actor.marker); this.worldLayer.add(actor.label);
      this.actors.push(actor);
    });
    this.turns = new TurnManager(this.actors, (this.round - 1) % 2);
    this.flow = new MatchFlow(this.match, this.actors, this.turns, this.round, this.scores, this.matchMs);
    this.hud = new Hud(this, this.uiLayer);
    const keys = this.input.keyboard!.addKeys('A,D,W,LEFT,RIGHT,SPACE,Q,E,UP,DOWN,ENTER') as KeyBindings;
    this.liveInput = new InputSource(keys, () => !this.uiPointer && this.input.activePointer.leftButtonDown());
    this.inputSource = this.liveInput;
    this.weapons = this.registry.get('weapons') as WeaponRegistry;
    this.inventory = this.match.teams.map(() => Object.fromEntries(this.weapons.all().map((weapon) => [weapon.id, { ammo: weapon.ammo, delay: weapon.delayTurns }])));
    this.weapon = this.weapons.get('bazooka')!;
    this.weaponMenu = new WeaponMenu(this, this.uiLayer, this.weapons.all(), (id) => { if (!this.replay) this.pendingWeapon = id; }, (value) => {
      if (this.replay) return;
      if (typeof value === 'number') this.fuseMs = value * 1000; else this.bounceMode = value;
    }, () => { if (!this.replay) this.pendingSkip = true; });
    const uiDown = (): void => { this.uiPointer = true; this.cancelCharge = true; };
    const uiUp = (): void => { this.uiPointer = false; this.touchFly = false; this.touchWalk = 0; };
    this.input.on('gameobjectdown', uiDown); this.input.on('pointerup', uiUp);
    this.events.once('shutdown', () => { this.input.off('gameobjectdown', uiDown); this.input.off('pointerup', uiUp); });
    this.wingLabel = this.add.text(1630, 120, '', { fontSize: '24px', color: '#ffffff' });
    this.uiLayer.add(this.wingLabel);
    for (const [label, x, direction] of [[t('fly'), 1660, 0], ['◀', 1530, -1], ['▶', 1800, 1]] as const) {
      const button = this.add.text(x, 950, label, { fontSize: '30px', backgroundColor: '#253d55', padding: { x: 18, y: 15 } }).setInteractive({ useHandCursor: true });
      button.on('pointerdown', () => { if (direction === 0) this.touchFly = true; else this.touchWalk = direction; });
      button.on('pointerout', () => { if (direction === 0) this.touchFly = false; else this.touchWalk = 0; });
      this.uiLayer.add(button);
    }
    this.startAction();
    this.weaponGraphics = this.add.graphics();
    this.worldLayer.add(this.weaponGraphics);
    this.particles = new Particles();
    this.cameraRig = new CameraRig(this.cameras.main, this.match.planetPreset, this.game.renderer.type === Phaser.WEBGL);
    this.projectiles = new ProjectileSystem({
      gravityAt: this.gravityAt,
      solids: { isSolid: (pos) => this.terrain.isSolid(pos), normalAt: (pos) => this.terrain.normalAt(pos) },
      actorHitTest: (pos, radius) => this.actorHitTest(pos, radius),
    }, (pos) => Math.abs(pos.x - CENTER.x) <= WORLD_HALF && Math.abs(pos.y - CENTER.y) <= WORLD_HALF,
    (pos, radius) => {
      this.cameraRig.impact(pos, radius, this.time.now, this.actors[this.turns.active]?.position ?? pos);
      this.particles.impact(pos, radius);
      this.particles.emit(pos, 36, 260, 'explosion', presets[this.match.planetPreset].palette);
      sfx.play('explosion', radius);
    }, this.terrain,
    { damageInRadius: (pos, radius, max) => this.damage(pos, radius, max) }, () => this.turnRandom());
    this.hint = this.add.text(35, 35, t('gameHint'), {
      fontFamily: 'sans-serif',
      fontSize: '28px',
      color: '#e5eaf2',
    });
    this.uiLayer.add(this.hint);
    this.hint.setVisible(state.settings.showHints);
    this.hint.setPosition(35, 90);
    this.cameras.main.setBounds(CENTER.x - WORLD_HALF, CENTER.y - WORLD_HALF, WORLD_HALF * 2, WORLD_HALF * 2).ignore(this.uiLayer);
    const uiCamera = this.cameras.add(0, 0, WIDTH, HEIGHT);
    uiCamera.ignore(this.worldLayer);
    const zoomKey = (event: KeyboardEvent): void => this.cameraRig.key(event.key);
    const wheel = (_pointer: Phaser.Input.Pointer, _objects: Phaser.GameObjects.GameObject[], _dx: number, dy: number): void => this.cameraRig.wheel(dy);
    this.input.keyboard!.on('keydown', zoomKey); this.input.on('wheel', wheel);
    this.events.once('shutdown', () => { this.input.keyboard!.off('keydown', zoomKey); this.input.off('wheel', wheel); });
    const keyboard = this.input.keyboard!;
    const pause = (): void => {
      if (this.online) { this.exitOnline(); return; }
      if (this.weaponMenu.close()) return;
      this.charging = false; this.fireHeld = true; this.cancelCharge = true;
      this.scene.pause(); this.scene.launch('Pause');
    };
    const resume = (): void => { if (this.hint.text !== t('gameHint')) this.hint.setText(t('gameHint')); this.hint.setVisible(state.settings.showHints); };
    keyboard.on('keydown-ESC', pause);
    const replay = (): void => {
      if (!this.actions.length || this.replay) return;
      this.scene.restart({ match: this.match, replay: { actions: structuredClone(this.actions), failed: false, ticks: 0 } });
    };
    if (import.meta.env.DEV) keyboard.on('keydown-R', replay);
    this.events.on('resume', resume);
    this.events.once('shutdown', () => { keyboard.off('keydown-ESC', pause); keyboard.off('keydown-R', replay); this.events.off('resume', resume); });
    this.renderFrame(0, 0);
    if (this.online) this.drawOnlineWaiting();
  }

  update(_time: number, delta: number): void {
    if (this.online) return;
    if (this.replay && !this.ending) {
      for (let i = 0; i < 2000 && this.replay && !this.ending; i++) {
        if (++this.replay.ticks > 1000000) {
          console.error(`replay mismatch turn ${this.actions.length}: simulation did not finish`);
          this.replay = null; this.inputSource = this.liveInput; break;
        }
        this.fixedUpdate(0);
      }
      this.renderFrame(_time, delta);
      return;
    }
    if (!this.ending) {
      this.frameAccumulator += Math.min(delta, 100);
      while (this.frameAccumulator >= 1000 / 60) {
        this.frameAccumulator -= 1000 / 60;
        this.fixedUpdate(_time);
        if (this.ending) break;
      }
    }
    this.renderFrame(_time, delta);
  }

  private drawOnlineWaiting(): void {
    const shade = this.add.graphics().fillStyle(0x080b14, 0.72).fillRect(0, 0, WIDTH, HEIGHT);
    this.uiLayer.add(shade);
    const panel = this.add.graphics().fillStyle(0x111c2c, 0.98).lineStyle(3, 0x72e0cb).fillRoundedRect(510, 330, 900, 420, 22).strokeRoundedRect(510, 330, 900, 420, 22);
    this.uiLayer.add(panel);
    const title = this.add.text(WIDTH / 2, 420, t('waitingForDuel'), { fontFamily: 'sans-serif', fontSize: '56px', color: '#72e0cb' }).setOrigin(0.5);
    const details = this.add.text(WIDTH / 2, 520, `${t('roomCode')}: ${this.onlineRoomCode}   ·   ${t('seed')}: ${this.onlineStart?.roundSeed ?? this.match.planetSeed}`, { fontFamily: 'sans-serif', fontSize: '28px', color: '#e5eaf2' }).setOrigin(0.5);
    const leave = this.add.text(WIDTH / 2, 640, t('leaveOnline'), { fontFamily: 'sans-serif', fontSize: '30px', color: '#ffffff', backgroundColor: '#20354b', padding: { x: 28, y: 18 } }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    leave.on('pointerdown', () => this.exitOnline());
    this.uiLayer.add([title, details, leave]);
  }

  private exitOnline(): void {
    if (this.online) this.scene.start('OnlineLobby');
  }

  private fixedUpdate(_time: number): void {
    const elapsed = Math.floor((this.simTicks + 1) * 1000 / 60) - Math.floor(this.simTicks * 1000 / 60);
    this.simTicks++;
    if (this.ending) return;
    if (this.hitStop > 0) { this.hitStop -= elapsed; return; }
    this.flow.advance(elapsed);
    const active = this.actors[this.turns.active];
    if (!active) return;
    const replaySelects = this.replay?.actions[this.actions.length]?.selects?.filter((item) => item.tick === this.tick) ?? [];
    const selection = this.replay ? replaySelects.at(-1)?.weaponId : this.pendingWeapon;
    this.pendingWeapon = null;
    if (selection && this.flow.shotMs < 0 && !this.charging && this.sprayMs < 0 && this.shotCount === 0) {
      const weapon = this.weapons.get(selection);
      const stock = this.inventory[active.team][selection];
      if (weapon && stock && stock.ammo !== 0 && stock.delay === 0 && weapon.id !== this.weapon.id) {
        this.weapon = weapon; this.action.weaponId = weapon.id;
        (this.action.selects ??= []).push({ tick: this.tick, weaponId: weapon.id });
      }
    }
    if (this.flow.turnMs >= this.match.turnTimeSec * 1000 || active.hp <= 0) this.charging = false;
    const sampled = this.inputSource.read();
    if (!this.replay) { sampled.jump ||= this.touchFly; sampled.walk = this.touchWalk || sampled.walk; }
    if (!this.replay && this.weapon.aimMode === 'point' && !this.uiPointer && this.input.activePointer.leftButtonDown()) {
      const pointer = this.cameras.main.getWorldPoint(this.input.activePointer.x, this.input.activePointer.y);
      if (this.weapon.kind === 'placed') sampled.point = { x: pointer.x, y: pointer.y };
      const center = active.position.clone().add(active.localUp.clone().scale(20));
      sampled.pointAngle = Phaser.Math.Angle.Wrap(Math.atan2(pointer.y - center.y, pointer.x - center.x) - Math.atan2(active.localUp.y, active.localUp.x));
    }
    if (!this.replay && this.pendingSkip) sampled.confirmSkip = true;
    this.pendingSkip = false;
    if (!this.replay && this.cancelCharge) sampled.cancelCharge = true;
    this.cancelCharge = false;
    if (sampled.cancelCharge) { this.charging = false; this.fireHeld = true; }
    active.aimAngle = sampled.pointAngle ?? (this.weapon.aimMode === 'point' ? Phaser.Math.Angle.Wrap(active.aimAngle + sampled.aim * elapsed * 0.002) : Phaser.Math.Clamp(active.aimAngle + sampled.aim * elapsed * 0.002, -Math.PI / 2, Math.PI / 2));
    const fire = sampled.charge;
    if (this.weapon.aimMode === 'arc' && active.hp > 0 && fire && !this.fireHeld && this.flow.shotMs < 0 && this.flow.turnMs < this.match.turnTimeSec * 1000 && this.projectiles.bodies.length === 0) {
      this.charging = true;
      this.chargeMs = 0;
    }
    if (this.charging && fire) this.chargeMs = Math.min(this.chargeMs + elapsed, this.weapon.chargeTimeMs);
    if (this.charging && !fire) {
      const direction = active.localUp.clone().rotate(active.aimAngle);
      const power = Phaser.Math.Linear(this.weapon.minPower, this.weapon.maxPower, this.chargeMs / this.weapon.chargeTimeMs);
      const params = this.weapon.fuse ? (this.replay?.actions[this.actions.length]?.fire?.params ?? { fuseMs: this.weapon.fuse.selectable ? this.fuseMs : this.weapon.fuse.minMs, bounce: this.bounceMode }) : undefined;
      this.action.fire = { tick: this.tick, angle: active.aimAngle, power, ...(params ? { params } : {}) };
      const muzzle = active.position.clone().add(active.localUp.clone().scale(30)).add(direction.clone().scale(24));
      this.projectiles.spawn(this.weapon, active.id, muzzle, direction.scale(power), params);
      const stock = this.inventory[active.team][this.weapon.id];
      if (stock.ammo !== 'infinite') stock.ammo--;
      sfx.play('fire');
      this.particles.emit(muzzle, 8, 100, 'muzzle', presets[this.match.planetPreset].palette);
      this.charging = false; this.flow.recordShot();
    }
    if (this.weapon.aimMode === 'point' && (this.weapon.kind === 'hitscan' || this.weapon.kind === 'melee') && fire && !this.fireHeld && active.hp > 0 && this.flow.shotMs < 0 && this.flow.turnMs < this.match.turnTimeSec * 1000) {
      const direction = active.localUp.clone().rotate(active.aimAngle);
      const center = active.position.clone().add(active.localUp.clone().scale(20));
      const shot = { tick: this.tick, angle: active.aimAngle, power: 0, params: { shotIndex: this.shotCount } };
      this.action.fire ??= shot; (this.action.shots ??= []).push(shot);
      if (this.weapon.id === 'formic_spit') {
        const hit = hitscan(center, direction, 900, (pos) => this.terrain.isSolid(pos), (pos) => this.terrain.normalAt(pos), this.actors.filter((actor) => actor !== active).map((actor) => ({ id: actor.id, alive: actor.hp > 0, pos: actor.position.clone().add(actor.localUp.clone().scale(20)) })));
        if (hit) {
          this.scorches.push({ pos: hit.pos, team: active.team });
          this.terrain.carve(hit.pos, 12);
          const target = this.actors.find((actor) => actor.id === hit.targetId);
          if (target) this.directHit(target, 25, direction, 220);
        }
      } else {
        for (const actor of this.actors) if (actor !== active && actor.hp > 0 && meleeContains(center, direction, actor.position.clone().add(actor.localUp.clone().scale(20)), 26, 14)) this.directHit(actor, 30, direction, 920);
        for (const body of this.objects.bodies) if (meleeContains(center, direction, body.pos, 26, 8)) { body.vel.x = direction.x * 920; body.vel.y = direction.y * 920; }
      }
      this.shotCount++;
      const stock = this.inventory[active.team][this.weapon.id];
      if (stock.ammo !== 'infinite') stock.ammo--;
      if (this.shotCount >= (this.weapon.shotsPerTurn ?? 1)) this.flow.recordShot();
    }
    if (this.weapon.kind === 'spray' && fire && !this.fireHeld && active.hp > 0 && this.flow.shotMs < 0 && this.flow.turnMs < this.match.turnTimeSec * 1000) {
      this.sprayMs = 0; this.emitted = 0;
      this.action.fire = { tick: this.tick, angle: active.aimAngle, power: 0 };
      const stock = this.inventory[active.team][this.weapon.id];
      if (stock.ammo !== 'infinite') stock.ammo--;
    }
    if (this.sprayMs >= 0) {
      const cap = this.weapon.id === 'insecticide' ? 1500 : 2000;
      if (fire && active.hp > 0 && this.flow.turnMs < this.match.turnTimeSec * 1000 && this.sprayMs < cap) {
        this.sprayMs = Math.min(cap, this.sprayMs + elapsed);
        const total = this.weapon.id === 'insecticide' ? 40 : 50;
        while (this.emitted < Math.floor(total * this.sprayMs / cap)) {
          const direction = active.localUp.clone().rotate(active.aimAngle + (this.turnRandom() - 0.5) * 35 * Math.PI / 180);
          const gas = this.weapon.id === 'insecticide';
          const pos = active.position.clone().add(active.localUp.clone().scale(20)).add(direction.clone().scale(20));
          this.simParticles.spawn({ kind: gas ? 'gas' : 'fire', x: pos.x, y: pos.y, vx: direction.x * (gas ? 260 : 320), vy: direction.y * (gas ? 260 : 320), lifeMs: gas ? 2500 : 900, data: { spray: this.action.turn, owner: active.id, turn: this.action.turn, hits: [] } });
          this.emitted++;
        }
        if (this.weapon.id === 'flamethrower') {
          const recoil = active.localUp.clone().rotate(active.aimAngle).scale(-25 * elapsed / 1000);
          active.velocity.add(recoil); active.grounded = false;
        }
      } else { this.sprayMs = -1; this.flow.recordShot(); }
    }
    if (this.weapon.kind === 'placed' && fire && !this.fireHeld && active.hp > 0 && this.flow.shotMs < 0 && this.flow.turnMs < this.match.turnTimeSec * 1000) {
      const point = this.weapon.id === 'blast_cocoon' ? active.position.clone().add(active.localUp.clone().scale(2)) : sampled.point;
      const valid = point && (this.weapon.id === 'blast_cocoon' || (Math.hypot(point.x - active.position.x, point.y - active.position.y) <= 40 && this.terrain.isSolid(point)));
      const pos = valid && point ? (this.weapon.id === 'antlion_pit' ? { x: point.x + active.localUp.x * 2, y: point.y + active.localUp.y * 2 } : point) : null;
      if (pos && this.objects.spawn(this.weapon.id as 'blast_cocoon' | 'antlion_pit', pos, active.id, this.actions.length)) {
        this.action.fire = { tick: this.tick, angle: active.aimAngle, power: 0, params: { x: pos.x, y: pos.y } };
        const stock = this.inventory[active.team][this.weapon.id];
        if (stock.ammo !== 'infinite') stock.ammo--;
        this.flow.recordShot();
      } else if (!this.replay) {
        this.hint.setText(t('invalidPlacement')).setVisible(true);
        this.time.delayedCall(1500, () => { this.hint.setText(t('gameHint')).setVisible(state.settings.showHints); });
      }
    }
    if (this.shotCount > 0 && this.flow.shotMs < 0 && (this.flow.turnMs >= this.match.turnTimeSec * 1000 || active.hp <= 0)) this.flow.recordShot();
    this.fireHeld = fire;
    const canMove = active.hp > 0 && this.flow.turnMs < this.match.turnTimeSec * 1000 && (this.flow.shotMs < 0 || this.flow.shotMs < 3000);
    const direction = canMove ? sampled.walk : 0;
    const jump = canMove && sampled.jump;
    const input: InputState = { ...sampled };
    const previousInput = this.action.moves.at(-1)?.input;
    if (!previousInput || previousInput.walk !== input.walk || previousInput.jump !== input.jump || previousInput.aim !== input.aim || previousInput.charge !== input.charge || previousInput.cancelCharge !== input.cancelCharge || previousInput.confirmSkip !== input.confirmSkip || previousInput.pointAngle !== input.pointAngle || previousInput.point?.x !== input.point?.x || previousInput.point?.y !== input.point?.y) this.action.moves.push({ tick: this.tick, input });
    this.tick++;
    if (sampled.confirmSkip && this.weapon.id === 'wings' && active.hp > 0 && this.flow.shotMs < 0 && !this.wingActive) {
      const stock = this.inventory[active.team].wings;
      if (stock.ammo !== 0 && stock.delay === 0) {
        if (stock.ammo !== 'infinite') stock.ammo--;
        this.wingActive = true; this.wingEnergy = 3000;
        this.action.fire = { tick: this.tick - 1, angle: 0, power: 0 };
      }
    }
    if (sampled.confirmSkip && this.weapon.id === 'skip' && active.hp > 0 && this.flow.shotMs < 0) {
      const event = this.flow.skip(); this.finishAction();
      if (event.type === 'match') { this.endMatch(event.winner); return; }
      this.charging = false; this.fireHeld = true; this.walkDirection = 0;
      this.startAction(); sfx.play('turn');
      this.pendingTurnBanner = this.match.teams[this.actors[this.turns.active].team].name;
      return;
    }
    if (jump && !this.jumpHeld && active.grounded && !this.wingActive) {
      sfx.play('jump');
      const normal = active.localUp;
      active.velocity.copy(normal).scale(JUMP_SPEED);
      active.velocity.add(new Phaser.Math.Vector2(-normal.y, normal.x).scale(direction * WALK_SPEED));
      active.grounded = false;
      active.tookOffAt = _time;
    }
    this.jumpHeld = jump;
    if (direction && active.grounded && _time > this.footstepAt) { sfx.play('footstep'); this.footstepAt = _time + 250; }

    this.walkDirection = direction;
    for (let substep = 0; substep < 2; substep++) {
      if (this.wingActive && this.wingEnergy > 0 && canMove && (direction || jump)) {
        const up = active.localUp;
        const dt = STEP;
        active.velocity.x += (-up.y * direction * 260 + up.x * Number(jump) * 520) * dt;
        active.velocity.y += (up.x * direction * 260 + up.y * Number(jump) * 520) * dt;
        if (active.velocity.length() > 260) active.velocity.normalize().scale(260);
        active.grounded = false;
        this.wingEnergy = Math.max(0, this.wingEnergy - (substep === 0 ? Math.floor(elapsed / 2) : Math.ceil(elapsed / 2)));
        if (this.wingEnergy === 0) this.wingActive = false;
      }
      for (const actor of this.actors) {
        if (actor.hp <= 0) continue;
        const wasGrounded = actor.grounded;
        stepInsect(actor, { walk: actor === active ? direction : 0 }, this.terrain, this.gravityAt, STEP);
        if (!wasGrounded && actor.grounded) {
          actor.landedAt = this.time.now;
          this.particles.emit(actor.position, 6, 70, 'dust', presets[this.match.planetPreset].palette);
        }
        if (Math.abs(actor.position.x - CENTER.x) > WORLD_HALF || Math.abs(actor.position.y - CENTER.y) > WORLD_HALF) this.kill(actor);
      }
      this.projectiles.step(STEP, substep === 0 ? Math.floor(elapsed / 2) : Math.ceil(elapsed / 2), this.wind);
      this.simParticles.step(STEP, substep === 0 ? Math.floor(elapsed / 2) : Math.ceil(elapsed / 2), this.actions.length, this.wind, this.gravityAt, (pos) => this.terrain.isSolid(pos), (particle, solid) => this.particleContact(particle, solid));
      this.objects.step(STEP, substep === 0 ? Math.floor(elapsed / 2) : Math.ceil(elapsed / 2), this.actions.length, this.gravityAt, (pos) => this.terrain.isSolid(pos), (pos) => this.terrain.normalAt(pos), this.actors.filter((actor) => actor.hp > 0).map((actor) => actor.position), (body) => {
        const cocoon = body.kind === 'blast_cocoon';
        this.terrain.carve(body.pos, cocoon ? 60 : 40);
        this.damage(body.pos, cocoon ? 80 : 45, cocoon ? 70 : 40, cocoon ? 750 : 500);
      });
    }
    const quantize = (value: number): number => Math.round(value * 256) / 256;
    for (const actor of this.actors) {
      actor.position.set(quantize(actor.position.x), quantize(actor.position.y));
      actor.velocity.set(quantize(actor.velocity.x), quantize(actor.velocity.y));
    }
    for (const body of this.projectiles.bodies) {
      body.pos.x = quantize(body.pos.x); body.pos.y = quantize(body.pos.y);
      body.vel.x = quantize(body.vel.x); body.vel.y = quantize(body.vel.y);
    }
    for (const key of Object.keys(this.sprayHits)) if (!this.simParticles.pool.some((particle) => particle?.data.spray === Number(key))) delete this.sprayHits[key];
    const event = this.flow.evaluate(active, this.projectiles.bodies.length, elapsed);
    if (!event) return;
    this.finishAction();
    if (event.type === 'round') { this.endRound(event.winner); return; }
    if (event.type === 'match') { this.endMatch(event.winner); return; }
    this.charging = false; this.fireHeld = true; this.walkDirection = 0;
    this.startAction(); sfx.play('turn');
    this.pendingTurnBanner = this.match.teams[this.actors[this.turns.active].team].name;
  }

  private startAction(): void {
    this.tick = 0;
    this.shotCount = 0;
    this.wingActive = false; this.wingEnergy = 0;
    this.weapon = this.weapons.get('bazooka')!;
    this.scorches = this.scorches.filter((scorch) => scorch.team !== this.actors[this.turns.active].team);
    this.turnRandom = matchRandom(this.match.planetSeed + (this.round - 1) * 7919, this.actions.length, 1);
    const angle = this.turnRandom() * Math.PI * 2;
    const strength = this.match.wind === 'off' ? 0 : this.match.wind === 'strong' ? 120 : 60;
    this.wind = { x: Math.cos(angle) * strength, y: Math.sin(angle) * strength };
    const team = this.actors[this.turns.active].team;
    for (const actor of [...this.actors].sort((a, b) => Number(a.id) - Number(b.id))) {
      if (actor.team !== team || actor.hp <= 0 || !this.statuses[actor.id]) continue;
      actor.hp = tickStatus(this.statuses[actor.id], actor.hp);
      if (actor.hp <= 0) this.kill(actor);
    }
    this.action = { turn: this.actions.length, seq: this.actions.length, insectId: this.turns.active, weaponId: this.weapon.id, moves: [], fire: null, hash: '' };
    if (this.replay) this.inputSource = new ReplayInputSource(this.replay.actions[this.actions.length], () => this.tick);
  }

  private finishAction(): void {
    for (const stock of Object.values(this.inventory[this.actors[this.action.insectId].team])) stock.delay = Math.max(0, stock.delay - 1);
    this.action.hash = stateHash({
      actors: this.actors.map(({ id, position, velocity, hp }) => ({ id, position: { x: position.x, y: position.y }, velocity: { x: velocity.x, y: velocity.y }, hp })),
      carves: this.terrain.carves, activeInsectId: this.turns.active, startingTeam: (this.round - 1) % 2,
      turn: this.action.turn, weaponId: this.weapon.id, reserved: { statuses: this.statuses, worldObjects: this.objects.bodies, ammo: this.inventory, wind: this.wind, particles: this.simParticles.pool.map((p) => p && { ...p, x: Math.round(p.x * 256), y: Math.round(p.y * 256), vx: Math.round(p.vx * 256), vy: Math.round(p.vy * 256) }), sprayHits: this.sprayHits, fireCooldown: this.fireCooldown, wingEnergy: this.wingEnergy, wingActive: this.wingActive },
    });
    this.actions.push(this.action);
    if (this.replay) {
      const expected = this.replay.actions[this.action.turn];
      if (expected.hash !== this.action.hash || expected.insectId !== this.action.insectId || expected.weaponId !== this.action.weaponId || JSON.stringify(expected.selects) !== JSON.stringify(this.action.selects) || JSON.stringify(expected.fire) !== JSON.stringify(this.action.fire) || JSON.stringify(expected.shots) !== JSON.stringify(this.action.shots)) {
        console.error(`replay mismatch turn ${this.action.turn}: hash ${expected.hash} / ${this.action.hash}, insect ${expected.insectId} / ${this.action.insectId}`);
        this.replay.failed = true;
        this.replay = null; this.inputSource = this.liveInput;
      } else if (this.actions.length === this.replay.actions.length) {
        console.log('replay OK');
        this.replay = null; this.inputSource = this.liveInput;
      }
    }
  }

  private totals(): number[] { return this.match.teams.map((_team, i) => this.actors.filter((actor) => actor.team === i).reduce((sum, actor) => sum + Math.max(0, actor.hp), 0)); }

  private endRound(winner: number): void {
    this.ending = true;
    sfx.play('round');
    const round = this.flow.round;
    const outcome = this.flow.completeRound(winner);
    if (this.replay && outcome.type === 'round') {
      this.scene.restart({ match: this.match, scores: this.flow.scores, round: this.flow.round, matchMs: this.flow.matchMs, actions: this.actions, replay: this.replay });
      return;
    }
    this.pendingRoundBanner = { title: Hud.roundTitle(round, winner, this.match.teams), outcome };
  }

  private endMatch(winner: number): void { this.ending = true; sfx.play('win'); this.scene.start('Score', { match: this.match, scores: this.flow.scores, winner }); }

  private actorHitTest(pos: Vec2, projectileRadius: number): boolean {
    const radius = projectileRadius + 14;
    return this.actors.some((actor) => {
      if (actor.hp <= 0) return false;
      const dx = actor.position.x + actor.localUp.x * 20 - pos.x;
      const dy = actor.position.y + actor.localUp.y * 20 - pos.y;
      return dx * dx + dy * dy <= radius * radius;
    });
  }

  private damage(pos: Vec2, radius: number, max: number, force = 520): void {
    for (const actor of this.actors) {
      if (actor.hp <= 0) continue;
      const localUp = actor.localUp;
      const insectCenter = new Phaser.Math.Vector2(actor.position.x + localUp.x * 20, actor.position.y + localUp.y * 20);
      const offset = insectCenter.subtract(pos);
      const scale = Math.max(0, 1 - offset.length() / radius);
      const amount = Math.round(max * scale);
      if (!amount) continue;
      actor.hp -= amount;
      sfx.play('hit');
      this.hitStop = 60;
      this.pendingFlashes.push(actor);
      const knockback = offset.normalize().add(localUp.clone().scale(0.8)).normalize();
      actor.position.add(localUp.clone().scale(2));
      actor.velocity.copy(knockback.scale(force * scale)); actor.grounded = false;
      this.pendingDamageNumbers.push({ x: actor.position.x, y: actor.position.y - 35, amount });
      if (actor.hp <= 0) this.kill(actor);
    }
  }

  private directHit(actor: Actor, amount: number, direction: Vec2, force: number): void {
    actor.hp -= amount;
    actor.position.add(actor.localUp.clone().scale(2));
    actor.velocity.set(direction.x * force, direction.y * force); actor.grounded = false;
    this.pendingFlashes.push(actor);
    this.pendingDamageNumbers.push({ x: actor.position.x, y: actor.position.y - 35, amount });
    if (actor.hp <= 0) this.kill(actor);
  }

  private particleContact(particle: SimParticle, solid: boolean): void {
    if (solid && particle.kind === 'fire') this.terrain.carve(particle, 2);
    for (const actor of this.actors) {
      if (actor.hp <= 0 || Math.hypot(actor.position.x + actor.localUp.x * 20 - particle.x, actor.position.y + actor.localUp.y * 20 - particle.y) > 14) continue;
      if (particle.kind === 'gas') {
        if (particle.data.hits.includes(actor.id)) continue;
        particle.data.hits.push(actor.id);
        const counts = this.sprayHits[particle.data.spray] ??= {};
        const count = counts[actor.id] = (counts[actor.id] ?? 0) + 1;
        if (count <= 10) this.directHit(actor, 2, { x: particle.vx / (Math.hypot(particle.vx, particle.vy) || 1), y: particle.vy / (Math.hypot(particle.vx, particle.vy) || 1) }, 40);
        if (count === 3) (this.statuses[actor.id] ??= {}).poison = { hp: 4, turns: 3 };
      } else if ((this.fireCooldown[actor.id] ?? -1000) + 150 <= this.simTicks * 1000 / 60) {
        this.fireCooldown[actor.id] = this.simTicks * 1000 / 60;
        actor.hp -= 3;
        this.pendingFlashes.push(actor);
        this.pendingDamageNumbers.push({ x: actor.position.x, y: actor.position.y - 35, amount: 3 });
        if (actor.hp <= 0) this.kill(actor);
        (this.statuses[actor.id] ??= {}).burn = { hp: 2, turns: 2 };
      }
    }
  }

  private kill(actor: Actor): void {
    if (!actor.insect.active || actor.deadAt !== null) return;
    sfx.play('death');
    actor.hp = 0; actor.deadAt = this.time.now; actor.marker.setVisible(false); this.pendingDeaths.push(actor);
  }

  private renderFrame(time: number, delta: number): void {
    const active = this.actors[this.turns.active];
    if (!active) return;
    this.observeVoiceEvents(active);
    this.flushViewEvents();
    this.drawStars(time);
    const canMove = active.hp > 0 && this.flow.turnMs < this.match.turnTimeSec * 1000 && (this.flow.shotMs < 0 || this.flow.shotMs < 3000);
    for (const actor of this.actors) {
      if (actor.hp <= 0 && actor.deadAt === null) continue;
      drawInsectView(actor, this.match.teams[actor.team], actor === active && actor.hp > 0, actor === active && actor.hp > 0 && canMove && this.walkDirection !== 0, this.charging && actor.hp > 0, time);
    }
    this.cameraRig.update(active.position, this.projectiles.bodies[0]?.pos, this.time.now);
    this.hud.update(this.match, this.flow.scores, active.team, this.flow.turnMs, this.flow.matchMs, this.totals(), this.wind);
    this.wingLabel.setText(this.wingActive ? `${t('wings')}: ${'▰'.repeat(Math.ceil(this.wingEnergy / 500))} ${(this.wingEnergy / 1000).toFixed(1)}s` : '');
    this.weaponMenu.update(this.weapons.all(), this.inventory[active.team], this.weapon, this.fuseMs, this.bounceMode);
    this.drawWeapons(delta, active);
  }

  private observeVoiceEvents(active: Actor): void {
    const turnChanged = this.voiceTurnId !== active.id;
    const previousShotActorId = turnChanged ? this.voiceShotActorId : null;
    let previousShotHit = turnChanged && this.voiceShotHit;
    if (turnChanged) {
      this.voiceTurnId = active.id;
      this.voiceShotActorId = null; this.voiceShotHit = false;
    }
    if (this.action.fire && this.voiceActionTurn !== this.action.turn) {
      this.voiceActionTurn = this.action.turn;
      this.voiceShotActorId = active.id; this.voiceShotHit = false;
      sfx.playVoice(this.match.teams[active.team].species, 'taunt');
    }

    for (const actor of this.actors) {
      const previousHp = this.voiceHp.get(actor.id);
      this.voiceHp.set(actor.id, actor.hp);
      if (previousHp === undefined || actor.hp >= previousHp) continue;
      const died = previousHp > 0 && actor.hp <= 0;
      const shooterId = this.voiceShotActorId ?? previousShotActorId;
      const shooter = this.actors.find((item) => item.id === shooterId) ?? active;
      if (actor.team !== shooter.team) {
        sfx.playVoice(this.match.teams[shooter.team].species, died ? 'kill' : 'hit');
        if (this.voiceShotActorId === shooter.id) this.voiceShotHit = true;
        if (previousShotActorId === shooter.id) previousShotHit = true;
      }
      sfx.playVoice(this.match.teams[actor.team].species, died ? 'death' : 'hurt');
    }
    if (turnChanged) {
      if (previousShotActorId && !previousShotHit) {
        const previousActor = this.actors.find((actor) => actor.id === previousShotActorId);
        if (previousActor) sfx.playVoice(this.match.teams[previousActor.team].species, 'miss');
      }
      sfx.playVoice(this.match.teams[active.team].species, 'turn_start');
    }
  }

  private flushViewEvents(): void {
    if (this.pendingTurnBanner) {
      this.hud.turnBanner(this.pendingTurnBanner, this.uiLayer); this.pendingTurnBanner = null;
    }
    if (this.pendingRoundBanner) {
      const { title, outcome } = this.pendingRoundBanner; this.pendingRoundBanner = null;
      this.hud.roundBanner(title, this.uiLayer);
      this.time.delayedCall(1800, () => {
        if (outcome.type === 'match') this.endMatch(outcome.winner);
        else this.scene.restart({ match: this.match, scores: this.flow.scores, round: this.flow.round, matchMs: this.flow.matchMs, actions: this.actions });
      });
    }
    for (const actor of this.pendingFlashes.splice(0)) {
      actor.flash.setVisible(true);
      this.time.delayedCall(100, () => { if (actor.flash.active) actor.flash.setVisible(false); });
    }
    for (const actor of this.pendingDeaths.splice(0)) {
      actor.label.destroy();
      const ring = this.add.circle(actor.position.x, actor.position.y, 10).setStrokeStyle(3, this.match.teams[actor.team].color);
      this.worldLayer.add(ring);
      this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
    }
    for (const item of this.pendingDamageNumbers.splice(0)) {
      const text = this.add.text(item.x, item.y, `-${item.amount}`, { fontSize: '26px', color: '#ffffff' });
      this.worldLayer.add(text);
      this.tweens.add({ targets: text, y: text.y - 50, alpha: 0, duration: 700, onComplete: () => text.destroy() });
    }
  }

  private drawWeapons(delta: number, active: Actor): void {
    const g = this.weaponGraphics;
    g.clear();
    if (this.wingActive && active.hp > 0 && this.wingEnergy > 0) {
      const up = active.localUp, tangent = new Phaser.Math.Vector2(-up.y, up.x);
      const center = active.position.clone().add(up.clone().scale(18));
      const span = 15 + 5 * Math.sin(this.time.now * 0.02);
      g.lineStyle(4, 0xb9e8ff, 0.8).lineBetween(center.x - tangent.x * span, center.y - tangent.y * span, center.x + tangent.x * span, center.y + tangent.y * span);
    }
    for (const particle of this.simParticles.pool) if (particle) g.fillStyle(particle.kind === 'gas' ? 0x8dd64b : 0xff7c22, 0.55).fillCircle(particle.x, particle.y, particle.kind === 'gas' ? 8 : 5);
    for (const actor of this.actors) {
      const status = this.statuses[actor.id];
      if (actor.hp > 0 && status?.poison) g.fillStyle(0x82e04c, 0.65).fillCircle(actor.position.x, actor.position.y - 28, 5);
      if (actor.hp > 0 && status?.burn) g.fillStyle(0xff8020, 0.8).fillCircle(actor.position.x + 8, actor.position.y - 32, 5);
    }
    for (const scorch of this.scorches) g.fillStyle(0x64b93c, 0.65).fillCircle(scorch.pos.x, scorch.pos.y, 10);
    for (const body of this.objects.bodies) g.fillStyle(body.kind === 'blast_cocoon' ? 0xb98a55 : body.armed ? 0xd87748 : 0x805b3d).fillCircle(body.pos.x, body.pos.y, 8);
    const normal = active.localUp;
    if (active.hp > 0) {
      const start = active.position.clone().add(normal.clone().scale(30));
      const end = start.clone().add(normal.clone().rotate(active.aimAngle).scale(24));
      g.lineStyle(4, 0xf3dc98);
      g.lineBetween(start.x, start.y, end.x, end.y);
      if (this.charging) {
        const tangent = new Phaser.Math.Vector2(-normal.y, normal.x);
        const bar = active.position.clone().add(normal.clone().scale(55)).subtract(tangent.clone().scale(20));
        g.lineStyle(6, 0x30343c);
        g.lineBetween(bar.x, bar.y, bar.x + tangent.x * 40, bar.y + tangent.y * 40);
        g.lineStyle(4, this.chargeMs >= this.weapon.chargeTimeMs && Math.sin(this.time.now * 0.02) > 0 ? 0xffffff : 0xffc65a);
        const width = 40 * this.chargeMs / this.weapon.chargeTimeMs;
        g.lineBetween(bar.x, bar.y, bar.x + tangent.x * width, bar.y + tangent.y * width);
      }
    }
    for (const body of this.projectiles.bodies) {
      if (this.weapon.projectile.trail) this.trail.push({ ...body.pos, life: 200 });
      g.fillStyle(0xff9b3d, 0.1).fillCircle(body.pos.x, body.pos.y, body.radius * 4);
      g.fillStyle(0xffc45f, 0.2).fillCircle(body.pos.x, body.pos.y, body.radius * 2.4);
      g.fillStyle(0xa8652a).fillEllipse(body.pos.x, body.pos.y, body.radius * 2, body.radius * 2.5);
      g.fillStyle(0x70421e).fillEllipse(body.pos.x, body.pos.y - body.radius * 0.6, body.radius * 2, body.radius);
    }
    for (const dot of this.trail) {
      dot.life -= delta;
      g.fillStyle(0xffa34f, Math.max(0, dot.life / 200));
      g.fillCircle(dot.x, dot.y, 3);
    }
    this.trail = this.trail.filter((dot) => dot.life > 0);
    this.particles.draw(g, delta, this.gravityAt, this.terrain);
  }

  private drawStars(time: number): void {
    for (const layer of this.starLayers) {
      layer.graphics.clear();
      for (const star of layer.stars) {
        const shimmer = star.twinkle ? 0.55 + 0.45 * Math.sin(time * 0.001 + star.phase) : 1;
        layer.graphics.fillStyle(0xdce9ff, star.alpha * shimmer).fillCircle(star.x, star.y, star.radius);
      }
    }
  }
}