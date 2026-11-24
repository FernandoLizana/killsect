import Phaser from 'phaser';
import type { Species } from '../config/matchConfig';
import { getSpeciesDef } from './species';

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
  landedAt: number;
  tookOffAt: number;
  deadAt: number | null;
}

function shade(color: number, amount: number): number {
  const red = Math.min(255, Math.round(((color >> 16) & 0xff) * amount));
  const green = Math.min(255, Math.round(((color >> 8) & 0xff) * amount));
  const blue = Math.min(255, Math.round((color & 0xff) * amount));
  return (red << 16) | (green << 8) | blue;
}

function drawSpecies(graphics: Phaser.GameObjects.Graphics, species: Species, color: number, accent: number, legFrame = 0, aimAngle = 0, blink = false, idle = 0): void {
  graphics.clear();
  const def = getSpeciesDef(species);
  const palette = def.palette;
  if (color !== 0xffffff) color = palette.body;
  const ink = 0x172125;
  const highlight = shade(color, 1.28);
  const shadeColor = shade(color, 0.58);
  const swing = legFrame ? 4 : -4;
  graphics.lineStyle(5, ink);
  for (const y of [-12, -23, -32]) {
    graphics.lineBetween(-6, y, -19, y + swing).lineBetween(6, y, 19, y - swing);
  }
  graphics.lineStyle(2, 0x4a514b);
  for (const y of [-12, -23, -32]) {
    graphics.lineBetween(-6, y, -19, y + swing).lineBetween(6, y, 19, y - swing);
  }
  graphics.fillStyle(color);
  if (species === 'beetle') {
    graphics.fillEllipse(0, -22, 46, 34).fillStyle(shadeColor).fillTriangle(-22, -30, 0, -38, 0, -7);
    graphics.lineStyle(4, ink).strokeEllipse(0, -22, 46, 34);
    graphics.lineStyle(2, accent, 0.95).strokeEllipse(0, -22, 42, 30);
    graphics.lineStyle(2, ink).lineBetween(0, -38, 0, -7);
    graphics.fillStyle(highlight, 0.8).fillEllipse(-8, -30, 10, 5);
    graphics.fillStyle(color).fillCircle(0, -41, 9);
    graphics.lineStyle(3, ink).strokeCircle(0, -41, 9);
  } else if (species === 'ant') {
    graphics.fillEllipse(0, -12, 22, 20).fillEllipse(0, -27, 16, 15).fillCircle(0, -41, 18);
    graphics.fillStyle(shadeColor).fillEllipse(-4, -13, 9, 15).fillEllipse(-3, -28, 6, 11).fillEllipse(-4, -42, 6, 13);
    graphics.lineStyle(3, ink).strokeEllipse(0, -12, 22, 20).strokeEllipse(0, -27, 16, 15).strokeCircle(0, -41, 9);
    graphics.lineStyle(2, accent).lineBetween(-3, -19, 3, -19).lineBetween(-4, -34, 4, -34);
    graphics.lineStyle(3, ink).lineBetween(-4, -47, -11, -54).lineBetween(4, -47, 11, -54);
    graphics.lineBetween(-5, -46, -10, -43).lineBetween(5, -46, 10, -43);
  } else if (species === 'ladybug') {
    graphics.fillEllipse(0, -22, 42, 38).fillStyle(shadeColor).fillTriangle(-20, -32, 0, -40, 0, -5);
    graphics.lineStyle(4, ink).strokeEllipse(0, -22, 42, 38);
    graphics.lineStyle(2, accent, 0.95).strokeEllipse(0, -22, 38, 34);
    graphics.fillStyle(highlight, 0.8).fillEllipse(-8, -33, 11, 6);
    graphics.lineStyle(2, ink).lineBetween(0, -40, 0, -5);
    graphics.fillStyle(ink).fillCircle(-9, -27, 3.2).fillCircle(9, -27, 3.2).fillCircle(-8, -14, 3).fillCircle(8, -14, 3);
    graphics.fillStyle(color).fillCircle(0, -41, 9);
    graphics.lineStyle(3, ink).strokeCircle(0, -41, 9);
  } else if (species === 'mantis') {
    graphics.fillEllipse(0, -23, 16, 38).fillStyle(shadeColor).fillEllipse(-3, -23, 6, 32);
    graphics.lineStyle(3, ink).strokeEllipse(0, -23, 16, 38);
    graphics.lineStyle(2, accent).lineBetween(0, -37, 0, -9);
    graphics.fillStyle(color).fillTriangle(-11, -42, 11, -42, 0, -57);
    graphics.fillStyle(shadeColor).fillTriangle(-11, -42, 0, -57, 0, -42);
    graphics.lineStyle(3, ink).lineBetween(-11, -42, 0, -57).lineBetween(0, -57, 11, -42).lineBetween(11, -42, -11, -42);
    graphics.lineStyle(4, ink).lineBetween(-5, -18, -15, -28).lineBetween(-15, -28, -5, -34);
    graphics.lineBetween(5, -18, 15, -28).lineBetween(15, -28, 5, -34);
    graphics.lineStyle(2, accent).lineBetween(-5, -18, -15, -28).lineBetween(5, -18, 15, -28);
    graphics.lineStyle(3, ink).lineBetween(-5, -8, -15, -3).lineBetween(5, -8, 15, -3);
  } else {
    const winged = ['bee', 'wasp', 'butterfly', 'moth', 'dragonfly', 'fly', 'mosquito'].includes(species);
    if (winged) {
      const broad = species === 'butterfly' || species === 'moth';
      const long = species === 'dragonfly';
      const wingWidth = broad ? 25 : long ? 32 : 19;
      const wingHeight = broad ? 31 : long ? 8 : 13;
      graphics.fillStyle(broad ? palette.shell : 0xb9e8e5, broad ? 0.9 : 0.55);
      graphics.fillEllipse(-16 - idle * 2, -27, wingWidth, wingHeight).fillEllipse(16 + idle * 2, -27, wingWidth, wingHeight);
      if (long) graphics.fillEllipse(-18, -17, 30, 7).fillEllipse(18, -17, 30, 7);
      graphics.lineStyle(2, ink, 0.75).strokeEllipse(-16 - idle * 2, -27, wingWidth, wingHeight).strokeEllipse(16 + idle * 2, -27, wingWidth, wingHeight);
      if (species === 'moth') graphics.fillStyle(palette.trim).fillCircle(-19, -27, 4).fillCircle(19, -27, 4);
      if (species === 'butterfly') graphics.fillStyle(palette.trim).fillCircle(-19, -25, 4).fillCircle(19, -25, 4);
    }
    const width = species === 'cockroach' ? 34 : species === 'moth' ? 28 : species === 'mosquito' || species === 'dragonfly' ? 10 : 22;
    const height = species === 'dragonfly' ? 53 : species === 'earwig' || species === 'grasshopper' || species === 'mosquito' ? 39 : 30;
    graphics.fillStyle(palette.shell).fillEllipse(0, -21, width, height);
    graphics.lineStyle(3, ink).strokeEllipse(0, -21, width, height);
    graphics.fillStyle(color).fillCircle(0, -41, species === 'fly' || species === 'dragonfly' ? 10 : 8);
    graphics.lineStyle(2, ink).strokeCircle(0, -41, species === 'fly' || species === 'dragonfly' ? 10 : 8);
    if (species === 'bee' || species === 'wasp') {
      graphics.lineStyle(species === 'bee' ? 5 : 4, ink).lineBetween(-9, -18, 9, -18).lineBetween(-8, -11, 8, -11);
      graphics.fillStyle(ink).fillTriangle(-3, -5, 3, -5, 0, 3);
    }
    if (species === 'grasshopper' || species === 'cricket') {
      graphics.lineStyle(5, ink).lineBetween(-8, -19, -25, -11).lineBetween(-25, -11, -16, 1).lineBetween(8, -19, 25, -11).lineBetween(25, -11, 16, 1);
    }
    if (species === 'earwig') graphics.lineStyle(4, ink).lineBetween(-4, -4, -13 - idle * 2, 4).lineBetween(4, -4, 13 + idle * 2, 4);
    if (species === 'mosquito') graphics.lineStyle(2, ink).lineBetween(0, -38, 2, -25);
    if (species === 'fly') graphics.lineStyle(3, ink).lineBetween(0, -37, 0, -32);
    if (species === 'cockroach' || species === 'cricket' || species === 'moth') graphics.lineStyle(2, ink).lineBetween(-4, -47, -17, -63).lineBetween(4, -47, 17, -63);
  }
  if (species === 'beetle') graphics.fillStyle(palette.shell).fillTriangle(-3, -48, 3, -48, 0, -60).lineStyle(2, ink).lineBetween(-4, -46, -11, -53).lineBetween(4, -46, 11, -53);
  // Clothing and accessories are cosmetic overlays, independent of the actor's physics.
  graphics.fillStyle(palette.cloth).fillRect(-7, -32, 14, 9);
  graphics.lineStyle(2, accent).lineBetween(-7, -23, 7, -23);
  graphics.fillStyle(palette.trim);
  if (species === 'bee') graphics.fillRect(-8, -53, 16, 4).fillCircle(0, -27, 1.5);
  else if (species === 'ant') graphics.fillStyle(palette.cloth).fillEllipse(0, -49, 20, 7).lineStyle(2, palette.accent).lineBetween(5, -43, 9, -39);
  else if (species === 'ladybug') graphics.fillStyle(ink).fillRect(-9, -44, 18, 5).lineStyle(2, palette.trim).lineBetween(5, -36, 14, -34);
  else if (species === 'wasp') graphics.fillStyle(palette.accent).fillRect(-9, -49, 18, 4);
  else if (species === 'butterfly') graphics.lineStyle(2, palette.trim).lineBetween(7, -37, 19, -32);
  else if (species === 'moth') graphics.fillCircle(0, -25, 3);
  else if (species === 'beetle' || species === 'cricket') graphics.lineStyle(2, palette.trim).lineBetween(-6, -32, 0, -27).lineBetween(0, -27, 6, -32);
  else if (species === 'cockroach') graphics.fillTriangle(-2, -32, 2, -32, 0, -24);
  else if (species === 'grasshopper') graphics.fillRect(-16, -25, 5, 5).fillRect(11, -25, 5, 5);
  else if (species === 'mantis') graphics.fillStyle(palette.cloth).fillRect(-8, -43, 16, 4);
  else if (species === 'dragonfly') graphics.lineStyle(2, palette.trim).strokeCircle(-5, -48, 4).strokeCircle(5, -48, 4);
  else if (species === 'fly' || species === 'mosquito') graphics.fillRect(10, -27 + idle, 7, 9);
  else if (species === 'earwig') graphics.fillTriangle(-5, -31, 0, -28, -5, -25).fillTriangle(5, -31, 0, -28, 5, -25);
  const eyeY = species === 'mantis' ? -46 : -41;
  if (blink) {
    graphics.lineStyle(2, ink).lineBetween(-7, eyeY, -2, eyeY).lineBetween(2, eyeY, 7, eyeY);
  } else {
    const gazeX = Math.sin(aimAngle) * 2;
    const gazeY = -Math.cos(aimAngle) * 1.4;
    graphics.fillStyle(0xf4f1dc).fillCircle(-4, eyeY, 3.2).fillCircle(4, eyeY, 3.2);
    graphics.fillStyle(ink).fillCircle(-4 + gazeX, eyeY + gazeY, 1.7).fillCircle(4 + gazeX, eyeY + gazeY, 1.7);
    graphics.fillStyle(0xffffff, 0.8).fillCircle(-4 + gazeX - 0.5, eyeY + gazeY - 0.7, 0.7).fillCircle(4 + gazeX - 0.5, eyeY + gazeY - 0.7, 0.7);
  }
  if (species === 'ladybug') graphics.fillStyle(ink).fillRect(-9, -44, 18, 5);
}

export function createInsect(scene: Phaser.Scene, options: {
  id: string; team: number; hp: number; species: Species; color: number;
  position: Phaser.Math.Vector2; localUp: Phaser.Math.Vector2;
}): InsectActor {
  const body = scene.add.graphics();
  drawSpecies(body, options.species, options.color, options.color);
  const flash = scene.add.graphics();
  drawSpecies(flash, options.species, 0xffffff, options.color);
  flash.setVisible(false);
  const insect = scene.add.container(options.position.x, options.position.y, [body, flash]);
  body.setPosition(0, 25);
  flash.setPosition(0, 25);
  const marker = scene.add.graphics().fillStyle(options.color).fillTriangle(-7, 0, 7, 0, 0, -12).setVisible(false);
  const label = scene.add.text(options.position.x, options.position.y, '', {
    fontFamily: 'sans-serif', fontSize: '18px', color: '#ffffff', backgroundColor: '#18212c',
  }).setOrigin(0.5);
  return {
    id: options.id, team: options.team, hp: options.hp, aimAngle: 0,
    position: options.position, velocity: new Phaser.Math.Vector2(), grounded: true,
    localUp: options.localUp, insect, body, flash, marker, label, labelText: '', labelColor: '',
    landedAt: -1000, tookOffAt: -1000, deadAt: null,
  };
}

export function drawInsectView(actor: InsectActor, team: { name: string; color: number; species: Species }, active: boolean, walking: boolean, charging: boolean, time: number): void {
  const deathProgress = actor.deadAt === null ? 0 : Phaser.Math.Clamp((time - actor.deadAt) / 520, 0, 1);
  if (deathProgress >= 1) {
    actor.insect.destroy();
    actor.marker.setVisible(false);
    return;
  }
  const blinkOffset = Number(actor.id) * 317;
  const blink = (time + blinkOffset) % 4300 < 115;
  const idle = actor.deadAt === null && actor.grounded && !walking ? Math.sin(time * 0.004 + getSpeciesDef(team.species).id.length) : 0;
  drawSpecies(actor.body, team.species, team.color, team.color, walking ? Math.floor(time / 120) % 2 : 0, actor.aimAngle, blink, idle);
  actor.body.y = 25 + (walking ? Math.sin(time * 0.02) * 2 : 0);
  actor.body.rotation = active && charging ? actor.aimAngle * 0.28 : idle * 0.025;
  let scaleX = 1;
  let scaleY = 1;
  if (actor.deadAt === null && actor.grounded && !walking) {
    const breath = Math.sin(time * 0.0022) * 0.035;
    scaleX += breath;
    scaleY -= breath * 0.65;
  }
  if (actor.deadAt === null && time - actor.landedAt < 180) {
    const recover = Phaser.Math.Clamp((time - actor.landedAt) / 180, 0, 1);
    const squash = 1 - recover;
    scaleX += 0.13 * squash;
    scaleY -= 0.22 * squash;
  } else if (actor.deadAt === null && time - actor.tookOffAt < 150) {
    const recover = Phaser.Math.Clamp((time - actor.tookOffAt) / 150, 0, 1);
    const stretch = 1 - recover;
    scaleX -= 0.08 * stretch;
    scaleY += 0.14 * stretch;
  }
  actor.body.setScale(scaleX, scaleY);
  actor.flash.setPosition(actor.body.x, actor.body.y).setRotation(actor.body.rotation).setScale(scaleX, scaleY);
  const rotation = Math.atan2(actor.localUp.y, actor.localUp.x) + Math.PI / 2;
  const tumble = actor.deadAt === null ? 0 : (Number(actor.id) % 2 ? -1 : 1) * deathProgress * Math.PI * 2;
  actor.insect.setPosition(actor.position.x + actor.localUp.x * 25, actor.position.y + actor.localUp.y * 25)
    .setRotation(rotation + tumble).setAlpha(actor.deadAt === null ? 1 : 1 - deathProgress);
  if (actor.deadAt !== null) {
    actor.marker.setVisible(false);
    return;
  }
  const bob = active ? Math.sin(time * 0.006) * 4 : 0;
  actor.marker.setPosition(actor.position.x + actor.localUp.x * (64 + bob), actor.position.y + actor.localUp.y * (64 + bob))
    .setRotation(rotation).setVisible(active);
  actor.label.setPosition(actor.position.x + actor.localUp.x * 64, actor.position.y + actor.localUp.y * 64);
  const labelText = `${team.name} ${actor.hp}`;
  if (actor.labelText !== labelText) { actor.label.setText(labelText); actor.labelText = labelText; }
  const color = `#${team.color.toString(16).padStart(6, '0')}`;
  if (actor.labelColor !== color) { actor.label.setColor(color); actor.labelColor = color; }
}