import type { PlanetPreset } from '../config/matchConfig';
import type { LevelDef } from '../levels/LevelDef';

export type Hd2d2SceneId = 'moss' | 'creek' | 'dust' | 'frost';

export interface Hd2d2Scene {
  ambient: number;
  sun: { color: number; intensity: number; direction: { x: number; y: number }; name: 'sun' | 'moon' };
  fill: { color: number; intensity: number };
  glow: number;
  lantern?: number;
  terrain: { surfaceRow: number; solidTo: number };
}

export const hd2d2Scenes: Record<Hd2d2SceneId, Hd2d2Scene> = {
  moss: {
    ambient: 0x5c6a5a,
    sun: { color: 0xffd890, intensity: 1.25, direction: { x: 0.87, y: 0.73 }, name: 'sun' },
    fill: { color: 0x6fa0ff, intensity: 0.35 }, glow: 0x6effd2,
    terrain: { surfaceRow: 5, solidTo: 35 },
  },
  creek: {
    ambient: 0x8a94a6,
    sun: { color: 0xfff4e0, intensity: 1.35, direction: { x: 0.29, y: 0.23 }, name: 'sun' },
    fill: { color: 0x9ad0ff, intensity: 0.45 }, glow: 0xbfe8ff,
    terrain: { surfaceRow: 3, solidTo: 69 },
  },
  dust: {
    ambient: 0x6a4c5e,
    sun: { color: 0xff9a50, intensity: 1.45, direction: { x: 0.42, y: 0.81 }, name: 'sun' },
    fill: { color: 0x7a70ff, intensity: 0.4 }, glow: 0xffb070,
    terrain: { surfaceRow: 9, solidTo: 71 },
  },
  frost: {
    ambient: 0x3c4a7a,
    sun: { color: 0xc8dcff, intensity: 1.05, direction: { x: 0.89, y: 0.35 }, name: 'moon' },
    fill: { color: 0x7cffd0, intensity: 0.3 }, glow: 0x7ae8ff, lantern: 0xffb050,
    terrain: { surfaceRow: 2, solidTo: 40 },
  },
};

const sceneByArt: Record<string, Hd2d2SceneId> = {
  'bg-moss-moon': 'moss',
  'bg-pebble': 'creek',
  'bg-dust-giant': 'dust',
  'bg-frost-rock': 'frost',
};

export function sceneForPreset(preset: PlanetPreset): Hd2d2SceneId {
  return preset === 'small' ? 'creek' : preset === 'large' ? 'dust' : 'moss';
}

export function sceneForLevel(level: LevelDef): Hd2d2SceneId {
  const artScene = level.backgroundArtKey ? sceneByArt[level.backgroundArtKey] : undefined;
  if (artScene) return artScene;
  if (/ice|frost|snow/i.test(`${level.id} ${level.nameKey}`)) return 'frost';
  return sceneForPreset(level.planets[0]?.preset ?? 'medium');
}