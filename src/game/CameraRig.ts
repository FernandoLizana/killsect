import Phaser from 'phaser';
import { baseRadius } from '../planet';
import type { PlanetPreset } from '../config/matchConfig';
import { presets } from '../terrain/presets';
import type { Vec2 } from '../weapons/types';

const WIDTH = 1920;
const HEIGHT = 1080;
const CENTER = { x: WIDTH / 2, y: HEIGHT / 2 };

export class CameraRig {
  readonly fitZoom: number;
  private zoom: number;
  private framed = false;
  private impactFocus: { x: number; y: number; until: number } | null = null;
  private pendingShake: { duration: number; intensity: number } | null = null;

  constructor(private readonly camera: Phaser.Cameras.Scene2D.Camera, preset: PlanetPreset, webgl: boolean) {
    const maxSurfaceRadius = baseRadius[preset] + 26 * presets[preset].noise;
    this.fitZoom = (HEIGHT - 80) / (2 * (maxSurfaceRadius + 80));
    this.zoom = this.fitZoom * 1.3;
    if (webgl) {
      try {
        camera.initPostPipeline();
        camera.postFX.addVignette(0.5, 0.5, 0.82, 0.24);
      } catch {
        try { camera.resetPostPipeline(); } catch { /* Keep the unfiltered camera if FX setup fails. */ }
      }
    }
  }

  key(key: string): void {
    if (key.toLowerCase() === 'z') this.framed = !this.framed;
    if (key === '+' || key === '=') { this.zoom = Math.min(this.fitZoom * 2, this.zoom + this.fitZoom * 0.2); this.framed = false; }
    if (key === '-') { this.zoom = Math.max(this.fitZoom, this.zoom - this.fitZoom * 0.2); this.framed = false; }
  }

  wheel(deltaY: number): void {
    this.zoom = Phaser.Math.Clamp(this.zoom + (deltaY < 0 ? this.fitZoom * 0.2 : -this.fitZoom * 0.2), this.fitZoom, this.fitZoom * 2);
    this.framed = false;
  }

  holdImpact(pos: Vec2, until: number): void { this.impactFocus = { x: pos.x, y: pos.y, until }; }
  shake(duration: number, intensity: number): void { this.pendingShake = { duration, intensity }; }

  impact(pos: Vec2, radius: number, now: number, reference: Vec2): void {
    this.holdImpact(pos, now + 600);
    const proximity = Phaser.Math.Clamp(1 - Math.hypot(reference.x - pos.x, reference.y - pos.y) / (radius * 3), 0.08, 1);
    this.shake(90 + proximity * 120, 0.004 + proximity * 0.04);
  }

  update(active: Vec2, projectile: Vec2 | undefined, now: number): void {
    this.camera.setZoom(Phaser.Math.Linear(this.camera.zoom, this.framed ? this.fitZoom : this.zoom, 0.1));
    const focus = this.framed ? CENTER : projectile ?? (this.impactFocus && now < this.impactFocus.until ? this.impactFocus : active);
    const focusY = this.framed ? CENTER.y + 40 / this.fitZoom : focus.y;
    this.camera.centerOn(
      Phaser.Math.Linear(this.camera.midPoint.x, focus.x, 0.08),
      Phaser.Math.Linear(this.camera.midPoint.y, focusY, 0.08),
    );
    if (this.pendingShake) {
      this.camera.shake(this.pendingShake.duration, this.pendingShake.intensity);
      this.pendingShake = null;
    }
  }
}