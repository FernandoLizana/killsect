import type { LevelDef } from '../levels/LevelDef';
import { hd2d2Scenes, sceneForLevel, type Hd2d2Scene, type Hd2d2SceneId } from './hd2d2Scenes';

export interface BiomeDef {
  id: string;
  nameKey: string;
  descKey: string;
  base: Hd2d2SceneId;
  lighting: Hd2d2Scene;
  farTint: number;
  ambientSound: 'bosque' | 'agua' | 'viento';
}

export const biomes: Record<string, BiomeDef> = {
  musgo: { id: 'musgo', nameKey: 'biomeMusgo', descKey: 'biomeMusgoDesc', base: 'moss', lighting: hd2d2Scenes.moss, farTint: 0xb8c890, ambientSound: 'bosque' },
  arroyo: { id: 'arroyo', nameKey: 'biomeArroyo', descKey: 'biomeArroyoDesc', base: 'creek', lighting: hd2d2Scenes.creek, farTint: 0xc8dce6, ambientSound: 'agua' },
  desierto: { id: 'desierto', nameKey: 'biomeDesierto', descKey: 'biomeDesiertoDesc', base: 'dust', lighting: hd2d2Scenes.dust, farTint: 0xd8a8b8, ambientSound: 'viento' },
  hielo: { id: 'hielo', nameKey: 'biomeHielo', descKey: 'biomeHieloDesc', base: 'frost', lighting: hd2d2Scenes.frost, farTint: 0xa8b8e0, ambientSound: 'viento' },
};

const biomeByScene: Record<Hd2d2SceneId, string> = {
  moss: 'musgo', creek: 'arroyo', dust: 'desierto', frost: 'hielo',
};

export function biomeForLevel(level: LevelDef): BiomeDef {
  return (level.biome ? biomes[level.biome] : undefined) ?? biomes[biomeByScene[sceneForLevel(level)]]!;
}