import Phaser from 'phaser';
import type { Species } from '../config/matchConfig';

export interface InsectActor {
  id: string;
  team: number;
  hp: number;
  aimAngle: number;
  position: Phaser.Math.Vector2;
  velocity: Phaser.Math.Vector2;
  grounded: boolean;
  localUp: Phaser.Math.Vector2;
  insect: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Graphics;
  flash: Phaser.GameObjects.Graphics;
  marker: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  labelText: string;
  labelColor: string;
}

function drawSpecies(graphics: Phaser.GameObjects.Graphics, species: Species, color: number, legFrame = 0): void {
  graphics.clear();
  const dark = 0x203b35;
  const swing = legFrame ? 4 : -4;
  graphics.lineStyle(3, dark);
  for (const y of [-12, -23, -32]) {
    graphics.lineBetween(-6, y, -19, y + swing).lineBetween(6, y, 19, y - swing);
  }
  graphics.lineStyle(2, 0x172b2c).fillStyle(color);
  if (species === 'beetle') {
    graphics.fillEllipse(0, -21, 40, 30).fillCircle(0, -40, 8);
    graphics.lineStyle(2, 0x263b32).lineBetween(0, -35, 0, -7);
  } else if (species === 'ant') {
    graphics.fillCircle(0, -12, 10).fillCircle(0, -27, 7).fillCircle(0, -40, 8);
    graphics.lineStyle(3, dark).lineBetween(-2, -20, -3, -21).lineBetween(2, -20, 3, -21);
    graphics.lineBetween(-4, -46, -11, -53).lineBetween(4, -46, 11, -53);
    graphics.lineBetween(-6, -12, -14, -6).lineBetween(6, -12, 14, -6);
  } else if (species === 'ladybug') {
    graphics.fillEllipse(0, -22, 38, 35).fillCircle(0, -41, 8);
    graphics.lineStyle(2, 0x263b32).lineBetween(0, -38, 0, -7);
    graphics.fillStyle(0x263b32).fillCircle(-8, -24, 3).fillCircle(8, -24, 3).fillCircle(-7, -13, 3).fillCircle(7, -13, 3);
  } else {
    graphics.fillEllipse(0, -22, 12, 34).fillTriangle(-10, -40, 10, -40, 0, -55);
    graphics.lineStyle(3, dark).lineBetween(-5, -17, -15, -28).lineBetween(-15, -28, -5, -34);
    graphics.lineBetween(5, -17, 15, -28).lineBetween(15, -28, 5, -34);
    graphics.lineBetween(-5, -8, -15, -3).lineBetween(5, -8, 15, -3);
  }
  graphics.fillStyle(dark).fillCircle(-3, -42, 2).fillCircle(3, -42, 2);
}

export function createInsect(scene: Phaser.Scene, options: {
  id: string; team: number; hp: number; species: Species; color: number;
  position: Phaser.Math.Vector2; localUp: Phaser.Math.Vector2;
}): InsectActor {
  const body = scene.add.graphics();
  drawSpecies(body, options.species, options.color);
  const flash = scene.add.graphics();
  drawSpecies(flash, options.species, 0xffffff);
  flash.setVisible(false);
  const insect = scene.add.container(options.position.x, options.position.y, [body, flash]);
  const marker = scene.add.graphics().fillStyle(options.color).fillTriangle(-7, 0, 7, 0, 0, -12).setVisible(false);
  const label = scene.add.text(options.position.x, options.position.y, '', {
    fontFamily: 'sans-serif', fontSize: '18px', color: '#ffffff', backgroundColor: '#18212c',
  }).setOrigin(0.5);
  return {
    id: options.id, team: options.team, hp: options.hp, aimAngle: 0,
    position: options.position, velocity: new Phaser.Math.Vector2(), grounded: true,
    localUp: options.localUp, insect, body, flash, marker, label, labelText: '', labelColor: '',
  };
}

export function drawInsectView(actor: InsectActor, team: { name: string; color: number; species: Species }, active: boolean, walking: boolean, charging: boolean, time: number): void {
  drawSpecies(actor.body, team.species, team.color, walking ? Math.floor(time / 120) % 2 : 0);
  actor.body.y = walking ? Math.sin(time * 0.02) * 2 : 0;
  actor.body.rotation = active && charging ? actor.aimAngle * 0.28 : 0;
  const rotation = Math.atan2(actor.localUp.y, actor.localUp.x) + Math.PI / 2;
  actor.insect.setPosition(actor.position.x, actor.position.y).setRotation(rotation);
  const bob = active ? Math.sin(time * 0.006) * 4 : 0;
  actor.marker.setPosition(actor.position.x + actor.localUp.x * (64 + bob), actor.position.y + actor.localUp.y * (64 + bob))
    .setRotation(rotation).setVisible(active);
  actor.label.setPosition(actor.position.x + actor.localUp.x * 64, actor.position.y + actor.localUp.y * 64);
  const labelText = `${team.name} ${actor.hp}`;
  if (actor.labelText !== labelText) { actor.label.setText(labelText); actor.labelText = labelText; }
  const color = `#${team.color.toString(16).padStart(6, '0')}`;
  if (actor.labelColor !== color) { actor.label.setColor(color); actor.labelColor = color; }
}