import type { PlanetPreset } from './config/matchConfig';
import Phaser from 'phaser';
import { presets } from './terrain/presets';

export const baseRadius = { small: presets.small.radius, medium: presets.medium.radius, large: presets.large.radius } as const;
export function surfaceRadius(angle: number, seed: number, preset: PlanetPreset, radiusScale = 1): number {
  const base = baseRadius[preset];
  return (base + presets[preset].noise * (14 * Math.sin(3 * angle + seed) + 8 * Math.sin(7 * angle + seed * 0.7) + 4 * Math.sin(13 * angle + seed * 1.3))) * radiusScale;
}
export function drawPlanet(g: Phaser.GameObjects.Graphics, x: number, y: number, seed: number, preset: PlanetPreset, scale = 1): void {
  g.fillStyle(0x665b55); g.lineStyle(3, 0xb9a69a); g.beginPath();
  for (let i = 0; i <= 360; i++) {
    const angle = i / 360 * Math.PI * 2;
    const radius = surfaceRadius(angle, seed, preset) * scale;
    if (i === 0) g.moveTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    else g.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  g.closePath(); g.fillPath(); g.strokePath();
}