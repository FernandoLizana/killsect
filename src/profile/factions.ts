import Phaser from 'phaser';
import { viewRandom } from '../fx/viewRandom';
import { t, type TextKey } from '../i18n';
import { hasProgressUnlock } from '../progress/progress';
import type { SpeciesId } from '../game/species';

export const FACTION_IDS = ['garden-mafia', 'ant-empire', 'cockroach-syndicate', 'swamp-mercenaries'] as const;
export type FactionId = typeof FACTION_IDS[number];

export interface FactionDefinition {
  id: FactionId;
  nameKey: TextKey;
  primary: number;
  secondary: number;
  species: SpeciesId;
  barkKeys: readonly [TextKey, TextKey, TextKey, TextKey];
  barkPackKeys: readonly [TextKey, TextKey];
}

export const factions: Record<FactionId, FactionDefinition> = {
  'garden-mafia': {
    id: 'garden-mafia', nameKey: 'factionGardenMafia', primary: 0xd55763, secondary: 0x263346, species: 'ladybug',
    barkKeys: ['factionGardenBark1', 'factionGardenBark2', 'factionGardenBark3', 'factionGardenBark4'], barkPackKeys: ['factionGardenBark5', 'factionGardenBark6'],
  },
  'ant-empire': {
    id: 'ant-empire', nameKey: 'factionAntEmpire', primary: 0xd69b36, secondary: 0x473b2f, species: 'ant',
    barkKeys: ['factionAntBark1', 'factionAntBark2', 'factionAntBark3', 'factionAntBark4'], barkPackKeys: ['factionAntBark5', 'factionAntBark6'],
  },
  'cockroach-syndicate': {
    id: 'cockroach-syndicate', nameKey: 'factionCockroachSyndicate', primary: 0x38a797, secondary: 0x263e39, species: 'cockroach',
    barkKeys: ['factionRoachBark1', 'factionRoachBark2', 'factionRoachBark3', 'factionRoachBark4'], barkPackKeys: ['factionRoachBark5', 'factionRoachBark6'],
  },
  'swamp-mercenaries': {
    id: 'swamp-mercenaries', nameKey: 'factionSwampMercenaries', primary: 0x91a34b, secondary: 0x31443a, species: 'dragonfly',
    barkKeys: ['factionSwampBark1', 'factionSwampBark2', 'factionSwampBark3', 'factionSwampBark4'], barkPackKeys: ['factionSwampBark5', 'factionSwampBark6'],
  },
};

export function sanitizeFactionId(value: unknown): FactionId | undefined {
  return typeof value === 'string' && FACTION_IDS.includes(value as FactionId) ? value as FactionId : undefined;
}

export function factionName(id: FactionId): string { return t(factions[id].nameKey); }

export function selectFactionBark(id: FactionId): string {
  const unlockId = `bark-${id}`;
  const keys: readonly TextKey[] = hasProgressUnlock(unlockId) ? [...factions[id].barkKeys, ...factions[id].barkPackKeys] : factions[id].barkKeys;
  return t(keys[Math.floor(viewRandom() * keys.length)]!);
}

export function factionEmblemTexture(scene: Phaser.Scene, id: FactionId): string {
  const key = `faction-emblem-${id}`;
  if (scene.textures.exists(key)) return key;
  const { primary, secondary } = factions[id];
  const graphics = scene.make.graphics({ x: 0, y: 0 });
  graphics.fillStyle(0x101a24, 1).fillCircle(32, 32, 30).lineStyle(3, primary, 1).strokeCircle(32, 32, 29);
  if (id === 'garden-mafia') {
    graphics.fillStyle(primary, 1).fillEllipse(32, 34, 38, 48).lineStyle(3, secondary, 1).lineBetween(32, 12, 32, 56);
    graphics.fillStyle(secondary, 1).fillCircle(22, 28, 4).fillCircle(42, 28, 4).fillCircle(22, 43, 4).fillCircle(42, 43, 4).fillCircle(32, 12, 6);
    graphics.lineStyle(2, secondary, 1).lineBetween(29, 9, 25, 3).lineBetween(35, 9, 39, 3);
  } else if (id === 'ant-empire') {
    graphics.lineStyle(3, secondary, 1).lineBetween(24, 19, 17, 7).lineBetween(40, 19, 47, 7)
      .lineBetween(24, 33, 12, 27).lineBetween(40, 33, 52, 27).lineBetween(24, 43, 13, 53).lineBetween(40, 43, 51, 53);
    graphics.fillStyle(primary, 1).fillCircle(32, 19, 9).fillEllipse(32, 34, 12, 15).fillEllipse(32, 49, 18, 14);
  } else if (id === 'cockroach-syndicate') {
    graphics.lineStyle(3, secondary, 1).lineBetween(26, 22, 17, 6).lineBetween(38, 22, 47, 6)
      .lineBetween(24, 34, 10, 28).lineBetween(40, 34, 54, 28).lineBetween(24, 43, 12, 54).lineBetween(40, 43, 52, 54);
    graphics.fillStyle(primary, 1).fillEllipse(32, 36, 27, 38).fillStyle(secondary, 1).fillTriangle(32, 20, 19, 37, 32, 53).fillTriangle(32, 20, 45, 37, 32, 53);
    graphics.lineStyle(2, primary, 1).lineBetween(32, 21, 32, 52);
  } else {
    graphics.fillStyle(primary, 0.9).fillEllipse(18, 23, 24, 15).fillEllipse(46, 23, 24, 15)
      .fillEllipse(18, 42, 24, 15).fillEllipse(46, 42, 24, 15).fillEllipse(32, 33, 11, 34)
      .lineStyle(3, secondary, 1).lineBetween(29, 19, 22, 7).lineBetween(35, 19, 42, 7);
  }
  graphics.generateTexture(key, 64, 64);
  graphics.destroy();
  scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
}