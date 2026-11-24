import Phaser from 'phaser';
import { integrate } from '../physics';
import { state, type MatchConfig } from '../config/matchConfig';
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

interface Actor {
  id: string; team: number; hp: number; aimAngle: number; position: Phaser.Math.Vector2; velocity: Phaser.Math.Vector2;
  grounded: boolean; insect: Phaser.GameObjects.Container; label: Phaser.GameObjects.Text;
}
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number; size: number }

const WIDTH = 1920;
const HEIGHT = 1080;
const CENTER = new Phaser.Math.Vector2(WIDTH / 2, HEIGHT / 2);
const WORLD_HALF = 1600;
const WALK_SPEED = 220;
const JUMP_SPEED = 420;
const STEP = 1 / 120;

export class Game extends Phaser.Scene {
  private match!: MatchConfig;
  private terrain!: TerrainBitmap;
  private hint!: Phaser.GameObjects.Text;
  private insect!: Phaser.GameObjects.Container;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private position = new Phaser.Math.Vector2();
  private velocity = new Phaser.Math.Vector2();
  private grounded = true;
  private jumpHeld = false;
  private accumulator = 0;
  private weapon!: WeaponDef;
  private projectiles!: ProjectileSystem;
  private weaponGraphics!: Phaser.GameObjects.Graphics;
  private aimAngle = 0;
  private charging = false;
  private fireHeld = false;
  private chargeMs = 0;
  private trail: { x: number; y: number; life: number }[] = [];
  private blasts: { x: number; y: number; radius: number; life: number }[] = [];
  private actors: Actor[] = [];
  private turns!: TurnManager;
  private turnMs = 0;
  private shotMs = -1;
  private settledMs = 0;
  private endWaitMs = 0;
  private turnLabel!: Phaser.GameObjects.Text;
  private hud!: Phaser.GameObjects.Graphics;
  private scores: number[] = [0, 0];
  private round = 1;
  private matchMs = 0;
  private ending = false;
  private uiCamera!: Phaser.Cameras.Scene2D.Camera;
  private worldLayer!: Phaser.GameObjects.Layer;
  private uiLayer!: Phaser.GameObjects.Layer;
  private zoom = 1;
  private framed = false;
  private impactFocus: { x: number; y: number; until: number } | null = null;
  private particles: Particle[] = [];
  private hitStop = 0;
  private footstepAt = 0;
  private frameAccumulator = 0;
  private tick = 0;
  private actions: TurnAction[] = [];
  private action!: TurnAction;
  private gravityAt = (pos: Vec2): Phaser.Math.Vector2 => new Phaser.Math.Vector2(CENTER.x - pos.x, CENTER.y - pos.y).normalize().scale(presets[this.match.planetPreset].gravityStrength);

  constructor() {
    super('Game');
  }

  init(data: { match?: MatchConfig; scores?: number[]; round?: number; matchMs?: number; actions?: TurnAction[] }): void {
    this.match = data.match ?? state.match;
    this.scores = data.scores ?? [0, 0]; this.round = data.round ?? 1; this.matchMs = data.matchMs ?? 0; this.ending = false; this.zoom = 1; this.framed = false; this.impactFocus = null; this.particles = []; this.hitStop = 0;
    this.grounded = true; this.jumpHeld = false; this.accumulator = 0;
    this.velocity.set(0, 0); this.aimAngle = 0; this.charging = false; this.fireHeld = true;
    this.chargeMs = 0; this.trail = []; this.blasts = [];
    this.actors = []; this.turnMs = 0; this.shotMs = -1; this.settledMs = 0; this.endWaitMs = 0;
    this.frameAccumulator = 0; this.tick = 0; this.actions = data.actions ?? [];
    this.registry.set('turnActions', this.actions);
  }

  create(): void {
    sfx.setMusic('game'); this.footstepAt = 0;
    this.worldLayer = this.add.layer();
    this.uiLayer = this.add.layer();
    const graphics = this.add.graphics();
    this.worldLayer.add(graphics);
    const random = new Phaser.Math.RandomDataGenerator(['stars']);
    graphics.fillStyle(0xdce9ff, 0.65);
    for (let i = 0; i < 180; i++) {
      graphics.fillCircle(random.between(CENTER.x - WORLD_HALF, CENTER.x + WORLD_HALF), random.between(CENTER.y - WORLD_HALF, CENTER.y + WORLD_HALF), random.realInRange(1, 2.5));
    }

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
    const randomAngle = new Phaser.Math.RandomDataGenerator([String(roundSeed)]).frac() * Math.PI * 2;
    spawnTeams.forEach((teamIndex, index) => {
      const team = this.match.teams[teamIndex];
      const angle = randomAngle + 2 * Math.PI * index / count;
      const up = new Phaser.Math.Vector2(Math.cos(angle), Math.sin(angle));
      const start = CENTER.clone().add(up.clone().scale(baseRadius[this.match.planetPreset] + 40));
      const position = this.findSurface(start, up, 0, 85) ?? start;
      const body = this.add.graphics().lineStyle(3, team.color);
      for (const y of [-10, -18, -26]) { body.lineBetween(-9, y, -20, y + 7); body.lineBetween(9, y, 20, y + 7); }
      body.lineBetween(-5, -33, -12, -46).lineBetween(5, -33, 12, -46).fillStyle(team.color);
      if (team.species === 'ant') body.fillCircle(0, -11, 12).fillCircle(0, -25, 8).fillCircle(0, -35, 7);
      else if (team.species === 'mantis') body.fillTriangle(-9, -5, 9, -5, 0, -35).fillCircle(0, -36, 9);
      else body.fillEllipse(0, -20, team.species === 'ladybug' ? 32 : 26, 36).fillCircle(0, -36, 8);
      body.fillStyle(0x203b35).fillCircle(-4, -36, 2).fillCircle(4, -36, 2);
      if (team.species === 'ladybug') body.fillCircle(-6, -20, 3).fillCircle(6, -14, 3).fillCircle(5, -26, 3);
      const insect = this.add.container(position.x, position.y, [body]);
      this.worldLayer.add(insect);
      const label = this.add.text(position.x, position.y, '', { fontFamily: 'sans-serif', fontSize: '18px', color: '#ffffff', backgroundColor: '#18212c' }).setOrigin(0.5);
      this.worldLayer.add(label);
      this.actors.push({ id: String(index), team: teamIndex, hp: this.match.hp, aimAngle: 0, position, velocity: new Phaser.Math.Vector2(), grounded: true, insect, label });
    });
    this.turns = new TurnManager(this.actors, (this.round - 1) % 2);
    this.startAction();
    this.turnLabel = this.add.text(960, 35, '', { fontFamily: 'sans-serif', fontSize: '30px', color: '#ffffff' }).setOrigin(0.5);
    this.uiLayer.add(this.turnLabel);
    this.hud = this.add.graphics().setDepth(10);
    this.uiLayer.add(this.hud);
    this.turnLabel.setDepth(11);
    this.loadActor(this.actors[this.turns.active]);
    this.keys = this.input.keyboard!.addKeys('A,D,W,LEFT,RIGHT,SPACE,Q,E,UP,DOWN,ENTER') as Record<string, Phaser.Input.Keyboard.Key>;
    const registry = this.registry.get('weapons') as WeaponRegistry;
    this.weapon = registry.get('bazooka')!;
    this.weaponGraphics = this.add.graphics();
    this.worldLayer.add(this.weaponGraphics);
    this.projectiles = new ProjectileSystem({
      gravityAt: this.gravityAt,
      solids: { isSolid: (pos) => this.terrain.isSolid(pos), normalAt: (pos) => this.terrain.normalAt(pos) },
      actorHitTest: (pos, radius) => this.actorHitTest(pos, radius),
    }, (pos) => Math.abs(pos.x - CENTER.x) <= WORLD_HALF && Math.abs(pos.y - CENTER.y) <= WORLD_HALF,
    (pos, radius) => { this.blasts.push({ ...pos, radius, life: 300 }); this.impactFocus = { ...pos, until: this.time.now + 600 }; this.cameras.main.shake(180, radius / 10000); this.emitParticles(pos, 24, 260); sfx.play('explosion'); }, this.terrain,
    { damageInRadius: (pos, radius, max) => this.damage(pos, radius, max) });
    this.hint = this.add.text(35, 35, t('gameHint'), {
      fontFamily: 'sans-serif',
      fontSize: '28px',
      color: '#e5eaf2',
    });
    this.uiLayer.add(this.hint);
    this.hint.setVisible(state.settings.showHints);
    this.hint.setPosition(35, 90);
    this.cameras.main.setBounds(CENTER.x - WORLD_HALF, CENTER.y - WORLD_HALF, WORLD_HALF * 2, WORLD_HALF * 2).ignore(this.uiLayer);
    this.uiCamera = this.cameras.add(0, 0, WIDTH, HEIGHT);
    this.uiCamera.ignore(this.worldLayer);
    const zoomKey = (event: KeyboardEvent): void => {
      if (event.key.toLowerCase() === 'z') this.framed = !this.framed;
      if (event.key === '+' || event.key === '=') { this.zoom = Math.min(2, this.zoom + 0.2); this.framed = false; }
      if (event.key === '-') { this.zoom = Math.max(1, this.zoom - 0.2); this.framed = false; }
    };
    const wheel = (_pointer: Phaser.Input.Pointer, _objects: Phaser.GameObjects.GameObject[], _dx: number, dy: number): void => { this.zoom = Phaser.Math.Clamp(this.zoom + (dy < 0 ? 0.2 : -0.2), 1, 2); this.framed = false; };
    this.input.keyboard!.on('keydown', zoomKey); this.input.on('wheel', wheel);
    this.events.once('shutdown', () => { this.input.keyboard!.off('keydown', zoomKey); this.input.off('wheel', wheel); });
    const keyboard = this.input.keyboard!;
    const pause = (): void => {
      this.charging = false; this.fireHeld = true;
      this.scene.pause(); this.scene.launch('Pause');
    };
    const resume = (): void => { this.hint.setText(t('gameHint')).setVisible(state.settings.showHints); };
    keyboard.on('keydown-ESC', pause);
    this.events.on('resume', resume);
    this.events.once('shutdown', () => { keyboard.off('keydown-ESC', pause); this.events.off('resume', resume); });
    this.drawInsect();
  }

  update(_time: number, delta: number): void {
    this.frameAccumulator += Math.min(delta, 100);
    while (this.frameAccumulator >= 1000 / 60) {
      this.frameAccumulator -= 1000 / 60;
      this.fixedUpdate(_time, 1000 / 60);
      if (this.ending) break;
    }
  }

  private fixedUpdate(_time: number, delta: number): void {
    const elapsed = Math.min(delta, 100);
    if (this.ending) return;
    if (this.hitStop > 0) { this.hitStop -= elapsed; return; }
    this.matchMs += elapsed;
    const active = this.actors[this.turns.active];
    if (!active) return;
    const camera = this.cameras.main;
    camera.setZoom(Phaser.Math.Linear(camera.zoom, this.framed ? 1 : this.zoom, 0.1));
    const focus = this.framed ? CENTER : this.projectiles.bodies[0]?.pos ?? (this.impactFocus && this.time.now < this.impactFocus.until ? this.impactFocus : active.position);
    camera.centerOn(Phaser.Math.Linear(camera.midPoint.x, focus.x, 0.08), Phaser.Math.Linear(camera.midPoint.y, focus.y, 0.08));
    this.loadActor(active);
    this.turnMs += elapsed;
    if (this.turnMs >= this.match.turnTimeSec * 1000 || active.hp <= 0) this.charging = false;
    if (this.shotMs >= 0) this.shotMs += elapsed;
    const aimDirection = Number(this.keys.E.isDown || this.keys.DOWN.isDown) -
      Number(this.keys.Q.isDown || this.keys.UP.isDown);
    this.aimAngle = Phaser.Math.Clamp(this.aimAngle + aimDirection * elapsed * 0.002, -Math.PI / 2, Math.PI / 2);
    const fire = this.input.activePointer.leftButtonDown() || this.keys.ENTER.isDown;
    if (active.hp > 0 && fire && !this.fireHeld && this.shotMs < 0 && this.turnMs < this.match.turnTimeSec * 1000 && this.projectiles.bodies.length === 0) {
      this.charging = true;
      this.chargeMs = 0;
    }
    if (this.charging && fire) this.chargeMs = Math.min(this.chargeMs + elapsed, this.weapon.chargeTimeMs);
    if (this.charging && !fire) {
      const direction = this.localUp().rotate(this.aimAngle);
      const power = Phaser.Math.Linear(this.weapon.minPower, this.weapon.maxPower, this.chargeMs / this.weapon.chargeTimeMs);
      this.action.fire = { tick: this.tick, angle: this.aimAngle, power };
      const muzzle = this.position.clone().add(this.localUp().scale(30)).add(direction.clone().scale(24));
      this.projectiles.spawn(this.weapon, active.id, muzzle, direction.scale(power));
      sfx.play('fire');
      this.emitParticles(muzzle, 8, 100);
      this.charging = false; this.shotMs = 0; this.settledMs = 0; this.endWaitMs = 0;
    }
    this.fireHeld = fire;
    const canMove = active.hp > 0 && this.turnMs < this.match.turnTimeSec * 1000 && (this.shotMs < 0 || this.shotMs < 3000);
    const direction = canMove ? Number(this.keys.D.isDown || this.keys.RIGHT.isDown) -
      Number(this.keys.A.isDown || this.keys.LEFT.isDown) : 0;
    const jump = canMove && (this.keys.W.isDown || this.keys.SPACE.isDown);
    const input: InputState = { walk: direction, jump, aim: aimDirection, charge: fire };
    const previousInput = this.action.moves.at(-1)?.input;
    if (!previousInput || previousInput.walk !== input.walk || previousInput.jump !== input.jump || previousInput.aim !== input.aim || previousInput.charge !== input.charge) this.action.moves.push({ tick: this.tick, input });
    this.tick++;
    if (jump && !this.jumpHeld && this.grounded) {
      sfx.play('jump');
      const normal = this.localUp();
      this.velocity.copy(normal).scale(JUMP_SPEED);
      this.velocity.add(new Phaser.Math.Vector2(-normal.y, normal.x).scale(direction * WALK_SPEED));
      this.grounded = false;
    }
    this.jumpHeld = jump;
    if (direction && active.grounded && _time > this.footstepAt) { sfx.play('footstep'); this.footstepAt = _time + 250; }

    this.accumulator += Math.min(delta / 1000, 0.1);
    this.saveActor(active);
    while (this.accumulator >= STEP) {
      for (const actor of this.actors) {
        if (actor.hp <= 0) continue;
        const wasGrounded = actor.grounded;
        this.loadActor(actor); this.simulate(actor === active ? direction : 0); this.saveActor(actor);
        if (!wasGrounded && actor.grounded) this.emitParticles(actor.position, 6, 70);
        if (Math.abs(actor.position.x - CENTER.x) > WORLD_HALF || Math.abs(actor.position.y - CENTER.y) > WORLD_HALF) this.kill(actor);
      }
      this.projectiles.step(STEP);
      this.accumulator -= STEP;
    }
    this.loadActor(active);
    for (const actor of this.actors) {
      if (actor.hp <= 0) continue;
      this.loadActor(actor); this.drawInsect();
      const body = actor.insect.list[0] as Phaser.GameObjects.Graphics;
      body.y = actor === active && canMove && direction ? Math.sin(_time * 0.02) * 2 : 0;
      body.rotation = actor === active && this.charging ? this.aimAngle * 0.12 : 0;
      const up = this.localUp();
      actor.label.setPosition(actor.position.x + up.x * 64, actor.position.y + up.y * 64)
        .setText(`${this.match.teams[actor.team].name} ${actor.hp}${actor === active ? ' ▼' : ''}`)
        .setColor(`#${this.match.teams[actor.team].color.toString(16).padStart(6, '0')}`);
    }
    this.loadActor(active);
    const aliveTeams = this.match.teams.map((_team, i) => this.actors.some((actor) => actor.team === i && actor.hp > 0));
    if (aliveTeams.filter(Boolean).length <= 1 && this.projectiles.bodies.length === 0 && this.actors.every((actor) => actor.hp <= 0 || actor.grounded)) {
      this.finishAction();
      this.endRound(aliveTeams.indexOf(true)); return;
    }
    const endRequested = active.hp <= 0 || this.shotMs >= 0 || this.turnMs >= this.match.turnTimeSec * 1000;
    const allSettled = this.projectiles.bodies.length === 0 && this.actors.every((actor) => actor.hp <= 0 || actor.grounded);
    const retreatElapsed = this.shotMs >= 3000 || active.hp <= 0;
    const canEndSettledTurn = this.shotMs >= 0 ? retreatElapsed : active.hp <= 0 || this.turnMs >= this.match.turnTimeSec * 1000;
    if (endRequested) this.endWaitMs += elapsed;
    else this.endWaitMs = 0;
    if (endRequested && canEndSettledTurn && allSettled) this.settledMs += elapsed;
    else this.settledMs = 0;
    if (this.settledMs >= 1000 || (endRequested && this.endWaitMs >= 5000)) {
      this.finishAction();
      if (this.match.matchTimeSec && this.matchMs >= this.match.matchTimeSec * 1000 && this.projectiles.bodies.length === 0 && this.actors.every((actor) => actor.hp <= 0 || actor.grounded)) {
        const totals = this.totals(); this.endMatch(totals[0] === totals[1] ? -1 : totals[0] > totals[1] ? 0 : 1); return;
      }
      this.turns.next(); this.turnMs = 0; this.shotMs = -1; this.settledMs = 0; this.endWaitMs = 0; this.charging = false; this.fireHeld = true;
      this.startAction();
      sfx.play('turn');
      const banner = this.add.text(-200, HEIGHT / 2, this.match.teams[this.actors[this.turns.active].team].name, { fontSize: '38px', color: '#ffffff', backgroundColor: '#142435' }).setOrigin(0.5).setDepth(20);
      this.uiLayer.add(banner);
      this.tweens.add({ targets: banner, x: WIDTH / 2, duration: 350, ease: 'Cubic.Out', onComplete: () => {
        this.time.delayedCall(700, () => this.tweens.add({ targets: banner, alpha: 0, duration: 300, onComplete: () => banner.destroy() }));
      } });
    }
    const clock = this.match.matchTimeSec ? Math.max(0, Math.ceil(this.match.matchTimeSec - this.matchMs / 1000)) : '∞';
    this.turnLabel.setText(`${this.match.teams[this.actors[this.turns.active].team].name} · ${Math.max(0, Math.ceil(this.match.turnTimeSec - this.turnMs / 1000))}  |  ${clock}`);
    this.drawHud();
    this.drawWeapons(elapsed);
  }

  private startAction(): void {
    this.tick = 0;
    this.action = { turn: this.actions.length, insectId: this.turns.active, moves: [], fire: null, hash: '' };
  }

  private finishAction(): void {
    this.action.hash = stateHash(this.actors, this.terrain.carves);
    this.actions.push(this.action);
  }

  private totals(): number[] { return this.match.teams.map((_team, i) => this.actors.filter((actor) => actor.team === i).reduce((sum, actor) => sum + Math.max(0, actor.hp), 0)); }

  private drawHud(): void {
    const totals = this.totals(); this.hud.clear().fillStyle(0x101b2a, 0.9).fillRect(0, 0, WIDTH, 80);
    this.match.teams.forEach((team, i) => {
      const x = i ? 1430 : 180;
      this.hud.fillStyle(0x303b48).fillRect(x, 48, 300, 12).fillStyle(team.color).fillRect(x, 48, 300 * totals[i] / (team.insects * this.match.hp), 12);
    });
    this.turnLabel.setText(`${this.match.teams[0].name} ${this.scores[0]}       ${this.turnLabel.text}       ${this.scores[1]} ${this.match.teams[1].name}`);
  }

  private endRound(winner: number): void {
    this.ending = true;
    sfx.play('round');
    if (winner >= 0) this.scores[winner]++;
    const banner = this.add.text(WIDTH / 2, HEIGHT / 2, `${t('round')} ${this.round} — ${winner < 0 ? t('draw') : this.match.teams[winner].name}`, { fontSize: '64px', color: '#ffffff', backgroundColor: '#142435' }).setOrigin(0.5).setDepth(20);
    this.uiLayer.add(banner);
    this.time.delayedCall(1800, () => {
      if (winner >= 0 && this.scores[winner] >= this.match.winsRequired) this.endMatch(winner);
      else if (this.match.matchTimeSec && this.matchMs >= this.match.matchTimeSec * 1000) {
        const totals = this.totals(); this.endMatch(totals[0] === totals[1] ? -1 : totals[0] > totals[1] ? 0 : 1);
      } else this.scene.restart({ match: this.match, scores: this.scores, round: this.round + 1, matchMs: this.matchMs, actions: this.actions });
    });
  }

  private endMatch(winner: number): void { this.ending = true; sfx.play('win'); this.scene.start('Score', { match: this.match, scores: this.scores, winner }); }

  private loadActor(actor: Actor): void {
    this.position = actor.position; this.velocity = actor.velocity; this.grounded = actor.grounded; this.aimAngle = actor.aimAngle; this.insect = actor.insect;
  }

  private saveActor(actor: Actor): void { actor.grounded = this.grounded; actor.aimAngle = this.aimAngle; }

  private actorLocalUp(actor: Actor): Phaser.Math.Vector2 {
    return actor.grounded ? this.terrain.normalAt(actor.position) : actor.position.clone().subtract(CENTER).normalize();
  }

  private actorCenter(actor: Actor): Phaser.Math.Vector2 {
    return actor.position.clone().add(this.actorLocalUp(actor).scale(20));
  }

  private actorHitTest(pos: Vec2, projectileRadius: number): boolean {
    return this.actors.some((actor) => actor.hp > 0 && this.actorCenter(actor).distance(pos) <= projectileRadius + 14);
  }

  private damage(pos: Vec2, radius: number, max: number): void {
    for (const actor of this.actors) {
      if (actor.hp <= 0) continue;
      const localUp = this.actorLocalUp(actor);
      const insectCenter = this.actorCenter(actor);
      const offset = insectCenter.clone().subtract(pos);
      const scale = Math.max(0, 1 - offset.length() / radius);
      const amount = Math.round(max * scale);
      if (!amount) continue;
      actor.hp -= amount;
      sfx.play('hit');
      this.hitStop = 60;
      const body = actor.insect.list[0] as Phaser.GameObjects.Graphics;
      body.setAlpha(0.3); this.time.delayedCall(120, () => { if (body.active) body.setAlpha(1); });
      const knockback = offset.normalize().add(localUp.clone().scale(0.8)).normalize();
      actor.position.add(localUp.clone().scale(2));
      actor.velocity.copy(knockback.scale(520 * scale)); actor.grounded = false;
      const text = this.add.text(actor.position.x, actor.position.y - 35, `-${amount}`, { fontSize: '26px', color: '#ffffff' });
      this.worldLayer.add(text);
      this.tweens.add({ targets: text, y: text.y - 50, alpha: 0, duration: 700, onComplete: () => text.destroy() });
      if (actor.hp <= 0) this.kill(actor);
    }
  }

  private kill(actor: Actor): void {
    if (!actor.insect.active) return;
    sfx.play('death');
    actor.hp = 0; actor.label.destroy();
    const ring = this.add.circle(actor.position.x, actor.position.y, 10).setStrokeStyle(3, this.match.teams[actor.team].color);
    this.worldLayer.add(ring);
    this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
    this.tweens.add({ targets: actor.insect, alpha: 0, duration: 200, onComplete: () => actor.insect.destroy() });
  }

  private emitParticles(pos: Vec2, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      let particle = this.particles.find((item) => item.life <= 0);
      if (!particle && this.particles.length < 160) { particle = { x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 0, color: 0, size: 0 }; this.particles.push(particle); }
      if (!particle) break;
      const angle = Math.random() * Math.PI * 2; const velocity = speed * (0.3 + Math.random() * 0.7);
      Object.assign(particle, { x: pos.x, y: pos.y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity, life: 400 + Math.random() * 500, max: 900, color: i % 3 === 0 ? 0xffc66b : i % 3 === 1 ? 0x877363 : 0x9b9a91, size: 2 + Math.random() * 5 });
    }
  }

  private simulate(direction: number): void {
    if (this.grounded) {
      const normal = this.localUp();
      const radialUp = this.position.clone().subtract(CENTER).normalize();
      if (normal.dot(radialUp) >= 0) {
        const support = this.findSurface(this.position, normal, 2, 3);
        if (support) {
          const tangent = new Phaser.Math.Vector2(-normal.y, normal.x);
          if (!direction) { this.position.copy(support); return; }
          const next = support.clone().add(tangent.clone().scale(direction * WALK_SPEED * STEP));
          const surface = this.findSurface(next, normal, 8, 8);
          if (surface) {
            const surfaceUp = this.terrain.normalAt(surface);
            const surfaceRadialUp = surface.clone().subtract(CENTER).normalize();
            if (surfaceUp.dot(surfaceRadialUp) >= Math.cos(70 * Math.PI / 180)) { this.position.copy(surface); return; }
          }
          this.velocity.copy(tangent).scale(direction * WALK_SPEED);
        }
      }
      this.grounded = false;
    }
    const previous = this.position.clone();
    integrate(this.position, this.velocity, this.gravityAt(this.position), STEP);
    const movement = this.position.clone().subtract(previous);
    const steps = Math.max(1, Math.ceil(movement.length() * 2));
    for (let i = 1; i <= steps; i++) {
      const sample = previous.clone().add(movement.clone().scale(i / steps));
      if (this.terrain.isSolid(sample)) {
        this.position.copy(previous.add(movement.scale((i - 1) / steps)));
        this.velocity.set(0, 0); this.grounded = true; break;
      }
    }
  }

  private findSurface(pos: Vec2, up: Phaser.Math.Vector2, above: number, below: number): Phaser.Math.Vector2 | null {
    for (let distance = above; distance >= -below; distance -= 0.5) {
      const point = new Phaser.Math.Vector2(pos.x + up.x * distance, pos.y + up.y * distance);
      if (this.terrain.isSolid(point)) return point.add(up.clone().scale(0.5));
    }
    return null;
  }

  private localUp(): Phaser.Math.Vector2 {
    return this.grounded ? this.terrain.normalAt(this.position) : this.position.clone().subtract(CENTER).normalize();
  }

  private drawInsect(): void {
    const normal = this.localUp();
    this.insect.setPosition(this.position.x, this.position.y);
    this.insect.setRotation(Math.atan2(normal.y, normal.x) + Math.PI / 2);
  }

  private drawWeapons(delta: number): void {
    const g = this.weaponGraphics;
    g.clear();
    const normal = this.localUp();
    if (this.actors[this.turns.active]?.hp > 0) {
      const start = this.position.clone().add(normal.clone().scale(30));
      const end = start.clone().add(normal.clone().rotate(this.aimAngle).scale(24));
      g.lineStyle(4, 0xf3dc98);
      g.lineBetween(start.x, start.y, end.x, end.y);
      if (this.charging) {
        const tangent = new Phaser.Math.Vector2(-normal.y, normal.x);
        const bar = this.position.clone().add(normal.clone().scale(55)).subtract(tangent.clone().scale(20));
        g.lineStyle(6, 0x30343c);
        g.lineBetween(bar.x, bar.y, bar.x + tangent.x * 40, bar.y + tangent.y * 40);
        g.lineStyle(4, this.chargeMs >= this.weapon.chargeTimeMs && Math.sin(this.time.now * 0.02) > 0 ? 0xffffff : 0xffc65a);
        const width = 40 * this.chargeMs / this.weapon.chargeTimeMs;
        g.lineBetween(bar.x, bar.y, bar.x + tangent.x * width, bar.y + tangent.y * width);
      }
    }
    for (const body of this.projectiles.bodies) {
      if (this.weapon.projectile.trail) this.trail.push({ ...body.pos, life: 200 });
      g.fillStyle(0xffdf8b);
      g.fillCircle(body.pos.x, body.pos.y, body.radius);
    }
    for (const dot of this.trail) {
      dot.life -= delta;
      g.fillStyle(0xffa34f, Math.max(0, dot.life / 200));
      g.fillCircle(dot.x, dot.y, 3);
    }
    this.trail = this.trail.filter((dot) => dot.life > 0);
    for (const blast of this.blasts) {
      blast.life -= delta;
      const progress = 1 - Math.max(0, blast.life) / 300;
      g.fillStyle(0xffd68c, (1 - progress) * 0.5);
      g.fillCircle(blast.x, blast.y, blast.radius * progress);
      g.lineStyle(3, 0xffca70, 1 - progress);
      g.strokeCircle(blast.x, blast.y, blast.radius * progress);
    }
    this.blasts = this.blasts.filter((blast) => blast.life > 0);
    for (const particle of this.particles) {
      if (particle.life <= 0) continue;
      particle.life -= delta;
      const gravity = this.gravityAt(particle);
      particle.vx += gravity.x * delta / 1000; particle.vy += gravity.y * delta / 1000;
      particle.x += particle.vx * delta / 1000; particle.y += particle.vy * delta / 1000;
      g.fillStyle(particle.color, Math.max(0, particle.life / particle.max)).fillCircle(particle.x, particle.y, particle.size);
    }
  }
}