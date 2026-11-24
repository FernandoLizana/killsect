import type { PlanetPreset } from './config/matchConfig';
import Phaser from 'phaser';

export const baseRadius = { small: 270, medium: 370, large: 440 } as const;
export function surfaceRadius(angle: number, seed: number, preset: PlanetPreset): number {
  const base = baseRadius[preset];
  return base + 14 * Math.sin(3 * angle + seed) + 8 * Math.sin(7 * angle + seed * 0.7) + 4 * Math.sin(13 * angle + seed * 1.3);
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