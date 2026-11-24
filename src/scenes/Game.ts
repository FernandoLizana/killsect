import Phaser from 'phaser';
import { integrate } from '../physics';
import { state, type MatchConfig } from '../config/matchConfig';
import { t } from '../i18n';
import { baseRadius } from '../planet';
import { TerrainBitmap } from '../terrain/TerrainBitmap';
import { ProjectileSystem } from '../weapons/projectile-system';
import { WeaponRegistry } from '../weapons/registry';
import type { Vec2, WeaponDef } from '../weapons/types';

const WIDTH = 1920;
const HEIGHT = 1080;
const CENTER = new Phaser.Math.Vector2(WIDTH / 2, HEIGHT / 2);
const GRAVITY = 800;
const WALK_SPEED = 220;
const JUMP_SPEED = 420;
const STEP = 1 / 120;

function gravityAt(pos: Vec2): Phaser.Math.Vector2 {
  return new Phaser.Math.Vector2(CENTER.x - pos.x, CENTER.y - pos.y).normalize().scale(GRAVITY);
}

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

  constructor() {
    super('Game');
  }

  init(data: { match?: MatchConfig }): void {
    this.match = data.match ?? state.match;
    this.grounded = true; this.jumpHeld = false; this.accumulator = 0;
    this.velocity.set(0, 0); this.aimAngle = 0; this.charging = false; this.fireHeld = false;
    this.chargeMs = 0; this.trail = []; this.blasts = [];
  }

  create(): void {
    const graphics = this.add.graphics();
    const random = new Phaser.Math.RandomDataGenerator(['stars']);
    graphics.fillStyle(0xdce9ff, 0.65);
    for (let i = 0; i < 180; i++) {
      graphics.fillCircle(random.between(0, WIDTH), random.between(0, HEIGHT), random.realInRange(1, 2.5));
    }

    this.terrain = new TerrainBitmap(this, CENTER, this.match.planetSeed, this.match.planetPreset);

    const body = this.add.graphics();
    body.fillStyle(this.match.teams[0].color);
    body.fillRoundedRect(-13, -38, 26, 38, 12);
    body.fillStyle(0x203b35);
    body.fillCircle(-5, -27, 2);
    body.fillCircle(5, -27, 2);
    this.insect = this.add.container(0, 0, [body]);

    this.position.set(CENTER.x, CENTER.y - baseRadius[this.match.planetPreset] - 30);
    this.position.copy(this.findSurface(this.position, new Phaser.Math.Vector2(0, -1), 0, 60)!);
    this.keys = this.input.keyboard!.addKeys('A,D,W,LEFT,RIGHT,SPACE,Q,E,UP,DOWN,ENTER') as Record<string, Phaser.Input.Keyboard.Key>;
    const registry = this.registry.get('weapons') as WeaponRegistry;
    this.weapon = registry.get('bazooka')!;
    this.weaponGraphics = this.add.graphics();
    this.projectiles = new ProjectileSystem({
      gravityAt,
      solids: { isSolid: (pos) => this.terrain.isSolid(pos), normalAt: (pos) => this.terrain.normalAt(pos) },
    }, (pos) => pos.x >= 0 && pos.x <= WIDTH && pos.y >= 0 && pos.y <= HEIGHT,
    (pos, radius) => this.blasts.push({ ...pos, radius, life: 300 }), this.terrain);
    this.hint = this.add.text(35, 35, t('gameHint'), {
      fontFamily: 'sans-serif',
      fontSize: '28px',
      color: '#e5eaf2',
    });
    this.hint.setVisible(state.settings.showHints);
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
    const elapsed = Math.min(delta, 100);
    const aimDirection = Number(this.keys.E.isDown || this.keys.DOWN.isDown) -
      Number(this.keys.Q.isDown || this.keys.UP.isDown);
    this.aimAngle = Phaser.Math.Clamp(this.aimAngle + aimDirection * elapsed * 0.002, -Math.PI / 2, Math.PI / 2);
    const fire = this.input.activePointer.leftButtonDown() || this.keys.ENTER.isDown;
    if (fire && !this.fireHeld && this.projectiles.bodies.length === 0) {
      this.charging = true;
      this.chargeMs = 0;
    }
    if (this.charging && fire) this.chargeMs = Math.min(this.chargeMs + elapsed, this.weapon.chargeTimeMs);
    if (this.charging && !fire) {
      const direction = this.localUp().rotate(this.aimAngle);
      const power = Phaser.Math.Linear(this.weapon.minPower, this.weapon.maxPower, this.chargeMs / this.weapon.chargeTimeMs);
      const muzzle = this.position.clone().add(this.localUp().scale(30)).add(direction.clone().scale(24));
      this.projectiles.spawn(this.weapon, 'insect', muzzle, direction.scale(power));
      this.charging = false;
    }
    this.fireHeld = fire;
    const direction = Number(this.keys.D.isDown || this.keys.RIGHT.isDown) -
      Number(this.keys.A.isDown || this.keys.LEFT.isDown);
    const jump = this.keys.W.isDown || this.keys.SPACE.isDown;
    if (jump && !this.jumpHeld && this.grounded) {
      const normal = this.localUp();
      this.velocity.copy(normal).scale(JUMP_SPEED);
      this.velocity.add(new Phaser.Math.Vector2(-normal.y, normal.x).scale(direction * WALK_SPEED));
      this.grounded = false;
    }
    this.jumpHeld = jump;

    this.accumulator += Math.min(delta / 1000, 0.1);
    while (this.accumulator >= STEP) {
      this.simulate(direction);
      this.projectiles.step(STEP);
      this.accumulator -= STEP;
    }
    this.drawInsect();
    this.drawWeapons(elapsed);
  }

  private simulate(direction: number): void {
    if (this.grounded) {
      const normal = this.localUp();
      const support = this.findSurface(this.position, normal, 2, 3);
      if (support) {
        const tangent = new Phaser.Math.Vector2(-normal.y, normal.x);
        const next = support.clone().add(tangent.clone().scale(direction * WALK_SPEED * STEP));
        const surface = this.findSurface(next, normal, 8, 8);
        if (surface) { this.position.copy(surface); return; }
        this.velocity.copy(tangent).scale(direction * WALK_SPEED);
      }
      this.grounded = false;
    }
    const previous = this.position.clone();
    integrate(this.position, this.velocity, gravityAt(this.position), STEP);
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
    const start = this.position.clone().add(normal.clone().scale(30));
    const end = start.clone().add(normal.clone().rotate(this.aimAngle).scale(24));
    g.lineStyle(4, 0xf3dc98);
    g.lineBetween(start.x, start.y, end.x, end.y);
    if (this.charging) {
      const tangent = new Phaser.Math.Vector2(-normal.y, normal.x);
      const bar = this.position.clone().add(normal.clone().scale(55)).subtract(tangent.clone().scale(20));
      g.lineStyle(6, 0x30343c);
      g.lineBetween(bar.x, bar.y, bar.x + tangent.x * 40, bar.y + tangent.y * 40);
      g.lineStyle(4, 0xffc65a);
      const width = 40 * this.chargeMs / this.weapon.chargeTimeMs;
      g.lineBetween(bar.x, bar.y, bar.x + tangent.x * width, bar.y + tangent.y * width);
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
  }
}