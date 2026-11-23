import Phaser from 'phaser';

const WIDTH = 1920;
const HEIGHT = 1080;
const CENTER = new Phaser.Math.Vector2(WIDTH / 2, HEIGHT / 2);
const BASE_RADIUS = 370;
const SEED = 173;
const GRAVITY = 800;
const WALK_SPEED = 220;
const JUMP_SPEED = 420;
const STEP = 1 / 120;

function surfaceRadius(angle: number): number {
  return (
    BASE_RADIUS +
    14 * Math.sin(3 * angle + SEED) +
    8 * Math.sin(7 * angle + SEED * 0.7) +
    4 * Math.sin(13 * angle + SEED * 1.3)
  );
}

class BootScene extends Phaser.Scene {
  private insect!: Phaser.GameObjects.Container;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private position = new Phaser.Math.Vector2();
  private velocity = new Phaser.Math.Vector2();
  private grounded = true;
  private jumpHeld = false;
  private accumulator = 0;

  constructor() {
    super('boot');
  }

  create(): void {
    const graphics = this.add.graphics();
    const random = new Phaser.Math.RandomDataGenerator([String(SEED)]);
    graphics.fillStyle(0xdce9ff, 0.65);
    for (let i = 0; i < 180; i++) {
      graphics.fillCircle(random.between(0, WIDTH), random.between(0, HEIGHT), random.realInRange(1, 2.5));
    }

    graphics.fillStyle(0x665b55);
    graphics.beginPath();
    for (let i = 0; i <= 360; i++) {
      const angle = (i / 360) * Math.PI * 2;
      const radius = surfaceRadius(angle);
      const x = CENTER.x + Math.cos(angle) * radius;
      const y = CENTER.y + Math.sin(angle) * radius;
      if (i === 0) graphics.moveTo(x, y);
      else graphics.lineTo(x, y);
    }
    graphics.closePath();
    graphics.fillPath();

    const body = this.add.graphics();
    body.fillStyle(0x88db89);
    body.fillRoundedRect(-13, -38, 26, 38, 12);
    body.fillStyle(0x203b35);
    body.fillCircle(-5, -27, 2);
    body.fillCircle(5, -27, 2);
    this.insect = this.add.container(0, 0, [body]);

    const angle = -Math.PI / 2;
    this.position.set(
      CENTER.x + Math.cos(angle) * surfaceRadius(angle),
      CENTER.y + Math.sin(angle) * surfaceRadius(angle),
    );
    this.keys = this.input.keyboard!.addKeys('A,D,W,LEFT,RIGHT,SPACE') as Record<string, Phaser.Input.Keyboard.Key>;
    this.add.text(35, 35, 'A/D walk · W/Space jump', {
      fontFamily: 'sans-serif',
      fontSize: '28px',
      color: '#e5eaf2',
    });
    this.drawInsect();
  }

  update(_time: number, delta: number): void {
    const direction = Number(this.keys.D.isDown || this.keys.RIGHT.isDown) -
      Number(this.keys.A.isDown || this.keys.LEFT.isDown);
    const jump = this.keys.W.isDown || this.keys.SPACE.isDown;
    if (jump && !this.jumpHeld && this.grounded) {
      const normal = this.position.clone().subtract(CENTER).normalize();
      this.velocity.copy(normal).scale(JUMP_SPEED);
      this.velocity.add(new Phaser.Math.Vector2(-normal.y, normal.x).scale(direction * WALK_SPEED));
      this.grounded = false;
    }
    this.jumpHeld = jump;

    this.accumulator += Math.min(delta / 1000, 0.1);
    while (this.accumulator >= STEP) {
      this.simulate(direction);
      this.accumulator -= STEP;
    }
    this.drawInsect();
  }

  private simulate(direction: number): void {
    const offset = this.position.clone().subtract(CENTER);
    const angle = Math.atan2(offset.y, offset.x);
    if (this.grounded) {
      const nextAngle = angle + (direction * WALK_SPEED * STEP) / surfaceRadius(angle);
      const radius = surfaceRadius(nextAngle);
      this.position.set(CENTER.x + Math.cos(nextAngle) * radius, CENTER.y + Math.sin(nextAngle) * radius);
      return;
    }

    this.velocity.add(offset.normalize().scale(-GRAVITY * STEP));
    this.position.add(this.velocity.clone().scale(STEP));
    const nextOffset = this.position.clone().subtract(CENTER);
    const nextAngle = Math.atan2(nextOffset.y, nextOffset.x);
    const radius = surfaceRadius(nextAngle);
    if (nextOffset.length() <= radius) {
      this.position.set(CENTER.x + Math.cos(nextAngle) * radius, CENTER.y + Math.sin(nextAngle) * radius);
      this.velocity.set(0, 0);
      this.grounded = true;
    }
  }

  private drawInsect(): void {
    const angle = Math.atan2(this.position.y - CENTER.y, this.position.x - CENTER.x);
    this.insect.setPosition(this.position.x, this.position.y);
    this.insect.setRotation(angle + Math.PI / 2);
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  width: WIDTH,
  height: HEIGHT,
  backgroundColor: '#080b14',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: BootScene,
});