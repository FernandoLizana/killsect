import Phaser from 'phaser';
import type { Vec2 } from '../weapons/types';

const WIDTH = 1920;
const HEIGHT = 1080;
export interface CameraFrame { center: Vec2; bounds: { left: number; top: number; width: number; height: number }; padding: number; legacyFraming?: boolean; initialFit?: boolean }

export class CameraRig {
  readonly fitZoom: number;
  private zoom: number;
  private framed = false;
  private impactFocus: { x: number; y: number; until: number } | null = null;
  private pendingShake: { duration: number; intensity: number } | null = null;
  private readonly center: Vec2;
  private readonly maxZoom: number;
  private base: Vec2 | null = null;
  private snapBase = false;
  private reducedMotion = false;
  private shakeScale = 1;
  private breathing = 0;
  private zoomBreath = 1;
  private panOffset = { x: 0, y: 0 };

  constructor(private readonly camera: Phaser.Cameras.Scene2D.Camera, frame: CameraFrame) {
    this.center = frame.center;
    this.framed = frame.initialFit ?? false;
    this.fitZoom = Math.min((WIDTH - 80) / (frame.bounds.width + frame.padding * 2), (HEIGHT - 80 - 90) / (frame.bounds.height + frame.padding * 2));
    this.zoom = frame.initialFit ? this.fitZoom : frame.legacyFraming && this.fitZoom * 1.3 <= 1.4 ? this.fitZoom * 1.3 : Phaser.Math.Clamp(0.95, this.fitZoom, this.fitZoom * 2.5);
    this.maxZoom = Math.max(this.fitZoom * 2, 1.4);
  }

  key(key: string): void {
    if (key.toLowerCase() === 'z') {
      this.framed = !this.framed;
      this.snapBase = true;
    }
    const zoomStep = (this.maxZoom - this.fitZoom) * 0.2;
    if (key === '+' || key === '=') { this.zoom = Math.min(this.maxZoom, this.zoom + zoomStep); this.framed = false; }
    if (key === '-') { this.zoom = Math.max(this.fitZoom, this.zoom - zoomStep); this.framed = false; }
  }

  centerOnActive(): void {
    this.framed = false;
    this.impactFocus = null;
    this.snapBase = true;
    this.panOffset = { x: 0, y: 0 };
  }

  pan(x: number, y: number, delta: number): void {
    this.panOffset.x += x * delta * 0.6 / this.camera.zoom;
    this.panOffset.y += y * delta * 0.6 / this.camera.zoom;
  }

  wheel(deltaY: number): void {
    const zoomStep = (this.maxZoom - this.fitZoom) * 0.2;
    this.zoom = Phaser.Math.Clamp(this.zoom + (deltaY < 0 ? zoomStep : -zoomStep), this.fitZoom, this.maxZoom);
    this.framed = false;
  }

  setThrottle(value: number): void {
    this.zoom = Phaser.Math.Linear(this.fitZoom, this.maxZoom, Phaser.Math.Clamp(value, 0, 1));
    this.framed = false;
  }

  holdImpact(pos: Vec2, until: number): void { this.impactFocus = { x: pos.x, y: pos.y, until }; }
  shake(duration: number, intensity: number): void { this.pendingShake = { duration, intensity: intensity * this.shakeScale }; }
  setShakeScale(scale: number): void { this.shakeScale = Phaser.Math.Clamp(scale, 0, 1); }
  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) this.breathing = 0;
  }

  impact(pos: Vec2, radius: number, now: number, reference: Vec2, shakeScale = 1): void {
    this.holdImpact(pos, now + 600);
    const proximity = Phaser.Math.Clamp(1 - Math.hypot(reference.x - pos.x, reference.y - pos.y) / (radius * 3), 0.08, 1);
    this.shake(90 + proximity * 120, (0.004 + proximity * 0.04) * shakeScale);
  }

  update(active: Vec2, projectile: Vec2 | undefined, now: number, delta: number, canBreathe: boolean): Vec2 {
    const breathTarget = canBreathe && !this.reducedMotion ? 1 : 0;
    this.breathing += Phaser.Math.Clamp(breathTarget - this.breathing, -delta / 300, delta / 300);
    const phase = now * Math.PI * 2 / 8000;
    const offset = { x: Math.sin(phase) * 6 * this.breathing, y: Math.cos(phase) * 6 * this.breathing };
    const zoomTarget = this.framed ? this.fitZoom : this.zoom;
    const zoomFactor = 1 + Math.sin(phase * 0.73) * 0.006 * this.breathing;
    const baseZoom = Phaser.Math.Linear(this.camera.zoom / this.zoomBreath, zoomTarget, 0.1);
    this.camera.setZoom(baseZoom * zoomFactor);
    this.zoomBreath = zoomFactor;
    const focus = this.framed ? this.center : projectile ?? (this.impactFocus && now < this.impactFocus.until ? this.impactFocus : active);
    const focusY = this.framed ? this.center.y - 45 / this.camera.zoom : focus.y;
    if (!this.base || this.snapBase) {
      this.base = { x: focus.x, y: focusY };
      this.snapBase = false;
    } else {
      this.base.x = Phaser.Math.Linear(this.base.x, focus.x, 0.08);
      this.base.y = Phaser.Math.Linear(this.base.y, focusY, 0.08);
    }
    this.camera.centerOn(this.base.x + offset.x + this.panOffset.x, this.base.y + offset.y + this.panOffset.y);
    if (this.pendingShake) {
      this.camera.shake(this.pendingShake.duration, this.pendingShake.intensity * (this.reducedMotion ? 0.3 : 1));
      this.pendingShake = null;
    }
    return offset;
  }
}