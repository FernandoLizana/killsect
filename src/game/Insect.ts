import Phaser from 'phaser';
import { state, type Species } from '../config/matchConfig';
import { hasGang } from '../assets/gangSprites';
import { getSpeciesDef } from './species';
import type { AccessoryId, TombstoneId } from '../profile/playerProfile';
import { textStyle } from '../ui/theme';
import { heldWeaponIds, heldWeaponSpecs, type HeldWeaponId } from '../ui/weaponIcons';

export const GANG_SCALE = 1.4;

export interface InsectActor {
  id: string;
  team: number;
  displayName: string;
  accessory: AccessoryId;
  tombstone: TombstoneId;
  hp: number;
  aimAngle: number;
  position: Phaser.Math.Vector2;
  velocity: Phaser.Math.Vector2;
  grounded: boolean;
  planetIndex: number;
  localUp: Phaser.Math.Vector2;
  insect: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Graphics;
  flash: Phaser.GameObjects.Graphics;
  gangSprite?: Phaser.GameObjects.Sprite;
  gangAccessory?: Phaser.GameObjects.Graphics;
  emissive?: Phaser.GameObjects.Sprite;
  heldWeaponPivot: Phaser.GameObjects.Container;
  heldWeapon: Phaser.GameObjects.Image;
  heldCharge: Phaser.GameObjects.TileSprite;
  heldMuzzle: Phaser.GameObjects.Image;
  heldChargeDots: Phaser.GameObjects.Image[];
  heldWeaponId: HeldWeaponId;
  heldAimAngle: number;
  heldAimInitialized: boolean;
  heldRecoilAt: number | null;
  gangFacing: 1 | -1;
  gangView: GangViewContext;
  gangAnimation: string | null;
  gangHurtUntil: number;
  gangFireUntil: number;
  gangTauntUntil: number;
  marker: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  labelText: string;
  labelColor: string;
  labelHp: number;
  labelDisplayName: string;
  labelStatus: string;
  labelColorValue: number;
  landedAt: number;
  tookOffAt: number;
  backflipStartedAt: number | null;
  backflipDuration: number;
  deadAt: number | null;
  respawnable: boolean;
  waitingToRespawn: boolean;
  spawnShield: boolean;
  spawnViewAt: number | null;
  tombstoneView?: Phaser.GameObjects.Graphics;
}

export interface GangViewContext {
  time: number;
  active: boolean;
  walking: boolean;
  charging: boolean;
  walkDirection: number;
  wingHover: boolean;
  victorious: boolean;
}

const classicHand = { x: 8, y: -20 };
const gangHands: Partial<Record<Species, { x: number; y: number }>> = {
  ant: { x: 8, y: -22 }, bee: { x: 9, y: -23 }, butterfly: { x: 8, y: -24 }, moth: { x: 8, y: -23 },
  beetle: { x: 9, y: -21 }, grasshopper: { x: 11, y: -20 }, mantis: { x: 12, y: -25 }, dragonfly: { x: 10, y: -24 },
  fly: { x: 8, y: -21 }, mosquito: { x: 7, y: -19 }, earwig: { x: 8, y: -21 },
};

function isHeldWeaponId(id: string): id is HeldWeaponId {
  return (heldWeaponIds as readonly string[]).includes(id);
}

function shade(color: number, amount: number): number {
  const red = Math.min(255, Math.round(((color >> 16) & 0xff) * amount));
  const green = Math.min(255, Math.round(((color >> 8) & 0xff) * amount));
  const blue = Math.min(255, Math.round((color & 0xff) * amount));
  return (red << 16) | (green << 8) | blue;
}

function drawAccessory(graphics: Phaser.GameObjects.Graphics, accessory: AccessoryId, accent: number): void {
  const ink = 0x172125;
  if (accessory === 'acorn-helmet') {
    graphics.fillStyle(0xb7894f).fillTriangle(-12, -54, 12, -54, 0, -66).fillEllipse(0, -54, 25, 10);
    graphics.lineStyle(2, ink).strokeEllipse(0, -54, 25, 10).lineBetween(-12, -54, 0, -66).lineBetween(0, -66, 12, -54);
    graphics.lineStyle(3, 0x6a4b2d).lineBetween(0, -65, 1, -70);
  } else if (accessory === 'leaf-beret') {
    graphics.fillStyle(0x75a94b).fillEllipse(-1, -54, 28, 12);
    graphics.lineStyle(2, ink).strokeEllipse(-1, -54, 28, 12).lineBetween(-12, -54, 9, -55).lineBetween(-4, -54, 1, -49);
    graphics.fillStyle(0xc9e28b).fillEllipse(-6, -57, 8, 3);
  } else if (accessory === 'dewdrop') {
    graphics.fillStyle(0x8dd9e7).fillTriangle(0, -68, -8, -56, 8, -56).fillEllipse(0, -56, 16, 13);
    graphics.lineStyle(2, ink).strokeEllipse(0, -56, 16, 13).lineBetween(0, -68, -8, -56).lineBetween(0, -68, 8, -56);
    graphics.fillStyle(0xffffff, 0.8).fillEllipse(-3, -58, 4, 6);
  } else if (accessory === 'pom-pom-antennae') {
    graphics.lineStyle(3, ink).lineBetween(-4, -46, -11, -62).lineBetween(4, -46, 11, -62);
    graphics.fillStyle(accent).fillCircle(-12, -64, 6).fillCircle(12, -64, 6);
    graphics.lineStyle(2, ink).strokeCircle(-12, -64, 6).strokeCircle(12, -64, 6);
    graphics.fillStyle(0xffffff, 0.7).fillCircle(-14, -66, 1.5).fillCircle(10, -66, 1.5);
  } else if (accessory === 'bandana') {
    graphics.fillStyle(0xd84e57).fillRect(-12, -51, 24, 6).fillTriangle(8, -49, 18, -54, 16, -44);
    graphics.lineStyle(2, ink).strokeRect(-12, -51, 24, 6).lineBetween(8, -49, 18, -54).lineBetween(18, -54, 16, -44);
    graphics.lineStyle(1, 0xffc7a6).lineBetween(-8, -48, 7, -48);
  } else if (accessory === 'petal-crown') {
    const colors = [0xff8e9b, 0xffc76a, 0xc98ce8, 0xff8e9b, 0xffc76a];
    for (let index = 0; index < 5; index++) {
      const x = (index - 2) * 7;
      graphics.fillStyle(colors[index]).fillEllipse(x, -59 - (index % 2) * 2, 10, 14);
      graphics.lineStyle(1.5, ink).strokeEllipse(x, -59 - (index % 2) * 2, 10, 14);
    }
    graphics.fillStyle(0xf5d35f).fillCircle(0, -57, 4).lineStyle(1.5, ink).strokeCircle(0, -57, 4);
  } else if (accessory === 'pilot-goggles') {
    graphics.fillStyle(0x91cdd0, 0.75).fillEllipse(-5, -41, 12, 9).fillEllipse(5, -41, 12, 9);
    graphics.lineStyle(3, 0x65432d).strokeEllipse(-5, -41, 12, 9).strokeEllipse(5, -41, 12, 9).lineBetween(-1, -41, 1, -41);
    graphics.lineStyle(2, 0xf6d18b).lineBetween(-11, -44, -15, -47).lineBetween(11, -44, 15, -47);
    graphics.fillStyle(0xffffff, 0.8).fillCircle(-7, -43, 1.5).fillCircle(3, -43, 1.5);
  } else if (accessory === 'petal-hood') {
    graphics.lineStyle(4, accent).strokeEllipse(0, -45, 28, 27);
    graphics.lineStyle(2, 0xffffff, 0.65).lineBetween(-9, -56, 0, -61).lineBetween(0, -61, 9, -56);
    graphics.fillStyle(accent).fillCircle(-13, -43, 3).fillCircle(13, -43, 3);
  } else if (accessory === 'mushroom-hat') {
    graphics.fillStyle(0xd95d52).fillEllipse(0, -56, 30, 13).fillStyle(0xf2e5c4).fillEllipse(0, -50, 10, 10);
    graphics.lineStyle(2, ink).strokeEllipse(0, -56, 30, 13).strokeEllipse(0, -50, 10, 10);
    graphics.fillStyle(0xffe6bc).fillCircle(-8, -58, 2).fillCircle(4, -61, 2.5).fillCircle(10, -55, 1.8);
  } else if (accessory === 'monocle') {
    graphics.fillStyle(0x9de2e4, 0.4).fillCircle(5, -41, 6);
    graphics.lineStyle(2.5, 0xd8b366).strokeCircle(5, -41, 7).lineBetween(10, -36, 14, -29);
    graphics.fillStyle(0xffffff, 0.8).fillCircle(3, -43, 1.5);
  } else if (accessory === 'headphones') {
    graphics.lineStyle(4, 0x394857).strokeEllipse(0, -47, 28, 22);
    graphics.fillStyle(0x6595a2).fillRoundedRect(-16, -47, 8, 15, 3).fillRoundedRect(8, -47, 8, 15, 3);
    graphics.lineStyle(2, ink).strokeRoundedRect(-16, -47, 8, 15, 3).strokeRoundedRect(8, -47, 8, 15, 3);
    graphics.fillStyle(0xb9e8e5).fillCircle(-12, -43, 2).fillCircle(12, -43, 2);
  } else if (accessory === 'champion-band') {
    graphics.fillStyle(0xe4b84f).fillRect(-12, -51, 24, 6);
    graphics.lineStyle(2, ink).strokeRect(-12, -51, 24, 6);
    graphics.fillStyle(0xf8e8ab).fillTriangle(-4, -54, 4, -54, 0, -61).fillTriangle(-4, -54, 0, -49, 4, -54);
    graphics.lineStyle(1.5, ink).lineBetween(-4, -54, 0, -61).lineBetween(0, -61, 4, -54).lineBetween(-4, -54, 4, -54);
  } else if (accessory === 'moss-cape') {
    graphics.fillStyle(0x527b48).fillTriangle(-16, -43, 16, -43, 0, -21);
    graphics.lineStyle(2, ink).lineBetween(-16, -43, 0, -21).lineBetween(16, -43, 0, -21);
    graphics.lineStyle(2, 0xa2c879).lineBetween(0, -40, 0, -27).lineBetween(0, -35, -7, -39).lineBetween(0, -32, 7, -37);
  } else if (accessory === 'berry-cap') {
    graphics.fillStyle(0xd94e69).fillEllipse(0, -55, 27, 16);
    graphics.lineStyle(2, ink).strokeEllipse(0, -55, 27, 16);
    graphics.fillStyle(0xffe6a4).fillCircle(-7, -57, 2).fillCircle(2, -60, 2).fillCircle(8, -53, 2);
    graphics.lineStyle(3, 0x527c43).lineBetween(0, -63, 2, -69);
    graphics.fillStyle(0x7db75a).fillEllipse(-5, -67, 10, 5);
  } else if (accessory === 'crystal-crown') {
    graphics.fillStyle(0x6dd6df).fillTriangle(-13, -52, -8, -66, -2, -52).fillTriangle(-5, -52, 2, -72, 9, -52).fillTriangle(5, -52, 13, -65, 16, -52);
    graphics.lineStyle(2, ink).lineBetween(-13, -52, -8, -66).lineBetween(-8, -66, -2, -52).lineBetween(-5, -52, 2, -72).lineBetween(2, -72, 9, -52).lineBetween(5, -52, 13, -65).lineBetween(13, -65, 16, -52).lineBetween(-13, -52, 16, -52);
    graphics.fillStyle(0xe6ffff).fillCircle(2, -68, 2);
  } else if (accessory === 'star-mantle') {
    graphics.fillStyle(0x293d68).fillTriangle(-15, -45, 15, -45, 0, -21);
    graphics.lineStyle(2, 0x8977d6).lineBetween(-15, -45, 0, -21).lineBetween(15, -45, 0, -21);
    graphics.fillStyle(0xffe48a).fillCircle(-5, -39, 2).fillCircle(6, -34, 2).fillCircle(0, -28, 2);
  }
}

function drawSpecies(graphics: Phaser.GameObjects.Graphics, species: Species, color: number, accent: number, accessory: AccessoryId, legFrame = 0, aimAngle = 0, blink = false, idle = 0, offset?: { x: number; y: number }): void {
  graphics.clear();
  if (offset) graphics.save().translateCanvas(offset.x, offset.y);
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
  drawAccessory(graphics, accessory, accent);
  if (offset) graphics.restore();
}

export function insectPreviewTexture(scene: Phaser.Scene, species: Species, accent: number, accessory: AccessoryId): string {
  const gang = state.settings.insectStyle === 'gang' && hasGang(scene, species);
  const key = `profile-preview-${gang ? 'hd' : 'classic'}-${species}-${accent.toString(16)}-${accessory}`;
  if (!scene.textures.exists(key)) {
    const graphics = scene.add.graphics();
    if (gang) {
      const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 144;
      const frame = scene.textures.get(`hd2d2-${species}`).get(`${species}_idle_0`);
      const context = canvas.getContext('2d');
      if (context && !(frame.source.image instanceof Uint8Array)) {
        context.imageSmoothingEnabled = false;
        context.drawImage(frame.source.image, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, 64 - frame.cutWidth * GANG_SCALE / 2, 110 - 63 * GANG_SCALE, frame.cutWidth * GANG_SCALE, frame.cutHeight * GANG_SCALE);
      }
      graphics.save().translateCanvas(64, 135);
      drawAccessory(graphics, accessory, accent);
      graphics.restore();
      graphics.generateTexture(canvas, 128, 144);
      scene.textures.addCanvas(key, canvas);
    } else {
      drawSpecies(graphics, species, accent, accent, accessory, 0, 0, false, 0.25, { x: 64, y: 110 });
      graphics.generateTexture(key, 128, 144);
    }
    graphics.destroy();
  }
  return scene.textures.getBase64(key);
}

export function createInsect(scene: Phaser.Scene, options: {
  id: string; team: number; hp: number; species: Species; color: number; displayName: string; accessory: AccessoryId; tombstone: TombstoneId;
  position: Phaser.Math.Vector2; localUp: Phaser.Math.Vector2; planetIndex?: number; respawnable?: boolean;
}): InsectActor {
  const body = scene.add.graphics();
  drawSpecies(body, options.species, options.color, options.color, options.accessory);
  const flash = scene.add.graphics();
  drawSpecies(flash, options.species, 0xffffff, options.color, options.accessory);
  flash.setVisible(false);
  const insect = scene.add.container(options.position.x, options.position.y, [body, flash]);
  body.setPosition(0, 25);
  flash.setPosition(0, 25);
  let gangSprite: Phaser.GameObjects.Sprite | undefined;
  let gangAccessory: Phaser.GameObjects.Graphics | undefined;
  let emissive: Phaser.GameObjects.Sprite | undefined;
  if (state.settings.insectStyle === 'gang' && hasGang(scene, options.species)) {
    const frame = `${options.species}_idle_0`;
    gangSprite = scene.add.sprite(0, 25, `hd2d2-${options.species}`, frame)
      .setOrigin(0.5, 63 / 64).setPosition(Math.round(0), Math.round(25)).setScale(GANG_SCALE);
    body.setVisible(false);
    flash.setVisible(false);
    insect.add(gangSprite);
    const emissiveKey = `hd2d2-${options.species}-e`;
    if (scene.textures.exists(emissiveKey)) {
      emissive = scene.add.sprite(0, 25, emissiveKey, frame)
        .setOrigin(0.5, 63 / 64).setPosition(Math.round(0), Math.round(25)).setScale(GANG_SCALE)
        .setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.9).setVisible(false);
      insect.add(emissive);
      gangSprite.on(Phaser.Animations.Events.ANIMATION_UPDATE, (_animation: Phaser.Animations.Animation, animationFrame: Phaser.Animations.AnimationFrame) => {
        emissive?.setFrame(animationFrame.textureFrame);
      });
    }
    gangAccessory = scene.add.graphics().setPosition(0, 25);
    drawAccessory(gangAccessory, options.accessory, options.color);
    insect.add(gangAccessory);
  }
  const heldWeaponId: HeldWeaponId = 'bazooka';
  const grip = heldWeaponSpecs[heldWeaponId].grip;
  const heldWeapon = scene.add.image(0, 0, `wheld-${heldWeaponId}`)
    .setOrigin(grip.x / 32, grip.y / 16).setDisplaySize(32, 16).setVisible(false);
  const heldCharge = scene.add.tileSprite(2, Math.round((grip.y + heldWeaponSpecs[heldWeaponId].muzzle.y) / 2) - grip.y, 20, 2, 'wheld-charge')
    .setOrigin(0, 0).setVisible(false);
  const muzzle = heldWeaponSpecs[heldWeaponId].muzzle;
  const heldMuzzle = scene.add.image(muzzle.x - grip.x, muzzle.y - grip.y, 'wheld-muzzle').setOrigin(0.5).setVisible(false);
  const heldWeaponPivot = scene.add.container(0, 0, [heldWeapon, heldCharge, heldMuzzle]).setVisible(false);
  insect.add(heldWeaponPivot);
  const heldChargeDots = Array.from({ length: 3 }, () => scene.add.image(0, 0, 'wheld-charge-dot').setVisible(false));
  insect.add(heldChargeDots);
  const marker = scene.add.graphics().fillStyle(options.color).fillTriangle(-7, 0, 7, 0, 0, -12).setVisible(false);
  const label = scene.add.text(options.position.x, options.position.y, '', {
    ...textStyle(18), backgroundColor: '#18212c',
  }).setOrigin(0.5);
  return {
    id: options.id, team: options.team, displayName: options.displayName, accessory: options.accessory, tombstone: options.tombstone, hp: options.hp, aimAngle: 0,
    position: options.position, velocity: new Phaser.Math.Vector2(), grounded: true, planetIndex: options.planetIndex ?? 0,
    localUp: options.localUp, insect, body, flash, gangSprite, gangAccessory, emissive, heldWeaponPivot, heldWeapon, heldCharge, heldMuzzle, heldChargeDots,
    heldWeaponId, heldAimAngle: 0, heldAimInitialized: false, heldRecoilAt: null, gangFacing: 1,
    gangView: { time: 0, active: false, walking: false, charging: false, walkDirection: 0, wingHover: false, victorious: false },
    gangAnimation: null, gangHurtUntil: -1, gangFireUntil: -1, gangTauntUntil: -1,
    marker, label, labelText: '', labelColor: '', labelHp: -1, labelDisplayName: '', labelStatus: '', labelColorValue: -1,
    landedAt: -1000, tookOffAt: -1000, backflipStartedAt: null, backflipDuration: 1000,
    deadAt: null, respawnable: options.respawnable === true, waitingToRespawn: false, spawnShield: false, spawnViewAt: null,
  };
}

export function updateHeldWeaponView(
  actor: InsectActor, weaponId: string | undefined, visible: boolean, species: Species, delta: number, time: number, snap: boolean, chargeRatio: number,
): void {
  if (!weaponId || !visible) {
    actor.heldWeaponPivot.setVisible(false);
    actor.heldChargeDots.forEach((dot) => dot.setVisible(false));
    actor.heldAimInitialized = false;
    return;
  }
  const targetAngle = actor.aimAngle - Math.PI / 2;
  if (!actor.heldAimInitialized || snap) {
    actor.heldAimAngle = targetAngle;
    actor.heldAimInitialized = true;
  } else {
    const difference = Phaser.Math.Angle.Wrap(targetAngle - actor.heldAimAngle);
    actor.heldAimAngle += difference * (1 - Math.exp(-20 * Math.max(0, delta) / 1000));
  }
  const facing = actor.gangSprite ? actor.gangFacing : Math.sin(actor.aimAngle) >= 0 ? 1 : -1;
  if (weaponId === 'hopper_kick') {
    actor.heldWeaponPivot.setVisible(false);
    actor.heldChargeDots.forEach((dot, index) => {
      const angle = actor.heldAimAngle + (index - 1) * 0.22;
      dot.setPosition(Math.cos(angle) * 25, Math.sin(angle) * 25)
        .setFlipY(facing < 0).setVisible(chargeRatio >= (index + 1) / 3);
    });
    return;
  }
  actor.heldChargeDots.forEach((dot) => dot.setVisible(false));
  if (!isHeldWeaponId(weaponId)) {
    actor.heldWeaponPivot.setVisible(false);
    actor.heldAimInitialized = false;
    return;
  }
  if (actor.heldWeaponId !== weaponId) {
    actor.heldWeaponId = weaponId;
    const grip = heldWeaponSpecs[weaponId].grip;
    actor.heldWeapon.setTexture(`wheld-${weaponId}`).setDisplaySize(32, 16).setOrigin(grip.x / 32, grip.y / 16);
    const muzzle = heldWeaponSpecs[weaponId].muzzle;
    actor.heldCharge.setPosition(2, Math.round((grip.y + muzzle.y) / 2) - grip.y)
      .setSize(Math.max(1, muzzle.x - grip.x - 4), 2);
    actor.heldMuzzle.setPosition(muzzle.x - grip.x, muzzle.y - grip.y);
  }
  const grip = heldWeaponSpecs[weaponId].grip;
  const hand = actor.gangSprite ? gangHands[species] ?? { x: 8, y: -22 } : classicHand;
  const recoil = state.settings.reducedMotion || actor.heldRecoilAt === null
    ? 0
    : 2.5 * Phaser.Math.Clamp(1 - (time - actor.heldRecoilAt) / 120, 0, 1);
  actor.heldWeaponPivot
    .setPosition(hand.x * facing - recoil * Math.cos(actor.heldAimAngle), hand.y - recoil * Math.sin(actor.heldAimAngle))
    .setRotation(actor.heldAimAngle).setVisible(true);
  actor.heldWeapon.setFlipY(facing < 0).setVisible(true);
  const chargeWidth = Math.max(1, Math.ceil((heldWeaponSpecs[weaponId].muzzle.x - grip.x - 4) * chargeRatio));
  actor.heldCharge.setSize(chargeWidth, 2).setFlipY(facing < 0).setVisible(chargeRatio > 0);
  actor.heldMuzzle.setFlipY(facing < 0)
    .setAlpha(0.55 + (Math.sin(time * 0.02) + 1) * 0.225)
    .setVisible(chargeRatio >= 1);
}

export function gangAnimFor(actor: InsectActor, viewCtx: GangViewContext): string {
  if (actor.deadAt !== null) return 'death';
  if (viewCtx.time < actor.gangHurtUntil) return 'hurt';
  if (viewCtx.wingHover) return 'hover';
  if (!actor.grounded) {
    const verticalSpeed = actor.velocity.x * actor.localUp.x + actor.velocity.y * actor.localUp.y;
    return verticalSpeed > 0 ? 'jump' : 'fall';
  }
  const horizontalSpeed = actor.velocity.x * -actor.localUp.y + actor.velocity.y * actor.localUp.x;
  if (viewCtx.walking && (viewCtx.walkDirection !== 0 || Math.abs(horizontalSpeed) > 1)) return 'walk';
  if (viewCtx.time < actor.gangFireUntil) return 'fire';
  if (viewCtx.active && (viewCtx.charging || !viewCtx.walking)) return 'aim';
  if (viewCtx.victorious) return 'victory';
  if (viewCtx.time < actor.gangTauntUntil) return 'taunt';
  return 'idle';
}

export function drawInsectView(actor: InsectActor, team: { name: string; color: number; species: Species; mark?: string }, active: boolean, walking: boolean, charging: boolean, time: number, walkDirection = 0, wingHover = false, victorious = false, statusText = ''): void {
  const deathProgress = actor.deadAt === null ? 0 : Phaser.Math.Clamp((time - actor.deadAt) / 520, 0, 1);
  if (deathProgress >= 1) {
    if (!actor.respawnable && !(actor.gangSprite && time - (actor.deadAt ?? time) < 700)) actor.insect.destroy();
    else actor.insect.setAlpha(0);
    actor.marker.setVisible(false);
    return;
  }
  if (actor.gangSprite) {
    const viewCtx = actor.gangView;
    viewCtx.time = time; viewCtx.active = active && !victorious; viewCtx.walking = walking; viewCtx.charging = charging;
    viewCtx.walkDirection = walkDirection; viewCtx.wingHover = wingHover; viewCtx.victorious = victorious;
    if (viewCtx.active && charging) actor.gangFacing = Math.sin(actor.aimAngle) >= 0 ? 1 : -1;
    else if (walking) {
      const direction = walkDirection || actor.velocity.x * -actor.localUp.y + actor.velocity.y * actor.localUp.x;
      if (direction !== 0) actor.gangFacing = direction > 0 ? 1 : -1;
    } else if (viewCtx.active) actor.gangFacing = Math.sin(actor.aimAngle) >= 0 ? 1 : -1;
    const animation = gangAnimFor(actor, viewCtx);
    if (actor.gangAnimation !== animation) {
      actor.gangAnimation = animation;
      const animationKey = `${team.species}-${animation}`;
      actor.gangSprite.anims.play(animationKey, true);
      if (animation === 'idle') actor.gangSprite.anims.setProgress(Math.random());
    }
    actor.gangSprite.setFlipX(actor.gangFacing < 0);
    actor.gangAccessory?.setScale(actor.gangFacing, 1);
    actor.emissive?.setVisible(animation === 'fire' || animation === 'hurt');
  } else {
    const blinkOffset = Number(actor.id) * 317;
    const blink = (time + blinkOffset) % 4300 < 115;
    const idle = actor.deadAt === null && actor.grounded && !walking ? Math.sin(time * 0.004 + getSpeciesDef(team.species).id.length) : 0;
    drawSpecies(actor.body, team.species, team.color, team.color, actor.accessory, walking ? Math.floor(time / 120) % 2 : 0, actor.aimAngle, blink, idle);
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
  }
  const rotation = Math.atan2(actor.localUp.y, actor.localUp.x) + Math.PI / 2;
  const tumble = actor.deadAt === null ? 0 : (Number(actor.id) % 2 ? -1 : 1) * deathProgress * Math.PI * 2;
  const backflipRotation = actor.backflipStartedAt === null ? 0
    : Phaser.Math.Clamp((time - actor.backflipStartedAt) / actor.backflipDuration, 0, 1) * Math.PI * 2;
  const spawnProgress = actor.spawnViewAt === null ? 1 : Phaser.Math.Clamp((time - actor.spawnViewAt) / 350, 0, 1);
  actor.insect.setPosition(actor.position.x + actor.localUp.x * 25, actor.position.y + actor.localUp.y * 25)
    .setRotation(rotation + tumble + backflipRotation).setScale(actor.spawnViewAt === null ? 1 : 0.72 + spawnProgress * 0.28)
    .setAlpha(actor.deadAt === null ? spawnProgress : 1 - deathProgress);
  if (spawnProgress >= 1) actor.spawnViewAt = null;
  if (actor.deadAt !== null) {
    actor.marker.setVisible(false);
    return;
  }
  const bob = active ? Math.sin(time * 0.006) * 4 : 0;
  actor.marker.setPosition(actor.position.x + actor.localUp.x * (64 + bob), actor.position.y + actor.localUp.y * (64 + bob))
    .setRotation(rotation).setVisible(active);
  actor.label.setPosition(actor.position.x + actor.localUp.x * 64, actor.position.y + actor.localUp.y * 64);
  const markedName = `${team.mark ? `${team.mark} ` : ''}${actor.displayName}`;
  if (actor.labelHp !== actor.hp || actor.labelDisplayName !== markedName || actor.labelStatus !== statusText) {
    actor.labelText = `${markedName} ${actor.hp}${statusText ? ` · ${statusText}` : ''}`;
    actor.label.setText(actor.labelText); actor.labelHp = actor.hp; actor.labelDisplayName = markedName; actor.labelStatus = statusText;
  }
  if (actor.labelColorValue !== team.color) {
    actor.labelColor = `#${team.color.toString(16).padStart(6, '0')}`;
    actor.label.setColor(actor.labelColor);
    actor.marker.clear().fillStyle(team.color).fillTriangle(-7, 0, 7, 0, 0, -12);
    actor.gangSprite?.setTint(state.settings.colorPalette === 'normal' ? 0xffffff : team.color);
    actor.labelColorValue = team.color;
  }
}

export function createTombstone(scene: Phaser.Scene, position: Phaser.Math.Vector2, id: TombstoneId, trim: number): Phaser.GameObjects.Graphics {
  const stone = scene.add.graphics().setPosition(position.x, position.y - 17);
  const ink = 0x28312e;
  if (id === 'cocoon') {
    stone.fillStyle(0xcdbb91).fillEllipse(0, 0, 28, 36);
    stone.lineStyle(3, ink).strokeEllipse(0, 0, 28, 36).lineStyle(2, 0x8f7b5b).lineBetween(-8, -12, 8, 12).lineBetween(8, -12, -8, 12);
  } else if (id === 'pebble') {
    stone.fillStyle(0x918d7b).fillEllipse(0, 0, 38, 27);
    stone.lineStyle(3, ink).strokeEllipse(0, 0, 38, 27).lineStyle(2, 0xbeb9a3).lineBetween(-8, -5, -2, -8).lineBetween(3, 4, 10, 1);
  } else if (id === 'dry-leaf') {
    stone.fillStyle(0xb68b45).fillEllipse(0, 0, 38, 22).lineStyle(3, ink).strokeEllipse(0, 0, 38, 22);
    stone.lineStyle(2, 0x654c2e).lineBetween(-16, 2, 15, -2).lineBetween(-4, 0, -9, -8).lineBetween(4, 0, 10, 8);
  } else if (id === 'acorn') {
    stone.fillStyle(0x9c6a37).fillEllipse(0, 2, 25, 31).lineStyle(3, ink).strokeEllipse(0, 2, 25, 31);
    stone.fillStyle(0xc79a55).fillEllipse(0, -8, 31, 12).lineStyle(2, ink).strokeEllipse(0, -8, 31, 12);
    stone.lineStyle(3, 0x60432d).lineBetween(0, -14, 2, -20);
  } else if (id === 'gold') {
    stone.fillStyle(0xc89b3c).fillRoundedRect(-15, -17, 30, 34, 8);
    stone.lineStyle(3, ink).strokeRoundedRect(-15, -17, 30, 34, 8).lineStyle(2, 0xffe89b).strokeRoundedRect(-10, -12, 20, 24, 5);
    stone.fillStyle(0xffe89b).fillTriangle(0, -10, -5, -2, 5, -2).fillTriangle(-5, -2, 0, 7, 5, -2);
  } else {
    stone.lineStyle(3, 0x537448).lineBetween(0, 8, 0, -8).lineBetween(0, -2, -8, -10).lineBetween(0, -4, 8, -12);
    for (const [x, y, color] of [[-8, -10, 0xc9819b], [8, -12, 0xdf9e72], [0, -17, 0xe7bd65]] as const) {
      stone.fillStyle(color).fillCircle(x, y, 6).lineStyle(2, ink).strokeCircle(x, y, 6);
    }
    stone.fillStyle(0x9e8c68).fillEllipse(0, 12, 33, 10).lineStyle(2, ink).strokeEllipse(0, 12, 33, 10);
  }
  stone.lineStyle(2, trim, 0.9).lineBetween(-5, 9, 5, 9);
  return stone;
}