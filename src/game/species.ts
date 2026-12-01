import type { ArtKey } from '../assets/art';
import type { TextKey } from '../i18n';

export const SPECIES_IDS = ['ladybug', 'ant', 'bee', 'wasp', 'butterfly', 'moth', 'beetle', 'cockroach', 'grasshopper', 'cricket', 'mantis', 'dragonfly', 'fly', 'mosquito', 'earwig'] as const;
export type SpeciesId = typeof SPECIES_IDS[number];
export interface SpeciesPassive {
  traitTextKey: TextKey;
  gravityScale: number;
  walkSpeedScale: number;
  jumpScale: number;
  explosionDamageScale: number;
}
export interface SpeciesDef {
  id: SpeciesId; nameKey: TextKey; family: 'mancha' | 'cuartel' | 'filo' | 'bajo-tierra';
  passive: SpeciesPassive;
  palette: { body: number; shell: number; cloth: number; accent: number; trim: number };
  portraitKey: ArtKey; silhouette: SpeciesId; outfit: string; accessory: string; idle: string;
}

const details: Record<SpeciesId, [SpeciesDef['family'], number, number, number, number, number, string, string, string]> = {
  ladybug: ['mancha', 0xd9534f, 0xb52f35, 0x20232b, 0xd9b47a, 0xe7d9bb, 'suit', 'sunglasses', 'puff'],
  ant: ['cuartel', 0x995137, 0x703525, 0x465138, 0xb1a36a, 0xd5c68c, 'vest', 'helmet', 'clench'],
  bee: ['cuartel', 0xe3bb42, 0xd7a62f, 0x384759, 0xe8c65c, 0xf6e39c, 'jacket', 'cap', 'buzz'],
  wasp: ['filo', 0xebc82d, 0xe3b525, 0x272731, 0xc54345, 0xf0d67a, 'jacket', 'bandana', 'crack'],
  butterfly: ['mancha', 0xb77eb7, 0x9456a5, 0x9a507c, 0xe9a9bb, 0xe9c56e, 'gown', 'holder', 'fan'],
  moth: ['mancha', 0xa99984, 0x8c7c75, 0x584963, 0xd3c2a8, 0xe0c875, 'cape', 'pendant', 'dust'],
  beetle: ['filo', 0x425d48, 0x263e34, 0x373231, 0xc29d53, 0xdcc988, 'vest', 'chain', 'fist'],
  cockroach: ['bajo-tierra', 0x84523a, 0x6a3d2c, 0x51453c, 0xc3a36b, 0xd8bc80, 'coat', 'tie', 'shrug'],
  grasshopper: ['filo', 0x81a84a, 0x60843a, 0x963c3b, 0xe0d5aa, 0xf4e7c2, 'shorts', 'wraps', 'bounce'],
  cricket: ['bajo-tierra', 0x63573e, 0x4c493b, 0x3a4850, 0xd2ab58, 0xe4c77c, 'bomber', 'headphones', 'nod'],
  mantis: ['filo', 0x86a75a, 0x668443, 0xddd4b0, 0x8f4b43, 0xefe3c1, 'gi', 'wrap', 'wipe'],
  dragonfly: ['cuartel', 0x56a7a4, 0x377c80, 0x625448, 0xd88b52, 0xefd39a, 'flight', 'goggles', 'flutter'],
  fly: ['bajo-tierra', 0x54716a, 0x344c49, 0x595c5b, 0xb73e3b, 0xd4caae, 'jacket', 'notepad', 'shifty'],
  mosquito: ['mancha', 0xc1bba4, 0x9c9b8c, 0x692c40, 0xd5ba77, 0xe6d7a4, 'cape', 'ledger', 'tap'],
  earwig: ['bajo-tierra', 0x8c4937, 0x663428, 0x5e493d, 0xe3c699, 0xe8d8b8, 'vest', 'bowtie', 'snip'],
};

// Small, deterministic family passives keep all species on the same core movement and damage paths.
const familyPassives: Record<SpeciesDef['family'], SpeciesPassive> = {
  mancha: { traitTextKey: 'speciesTraitMancha', gravityScale: 0.96, walkSpeedScale: 1, jumpScale: 1, explosionDamageScale: 1 },
  cuartel: { traitTextKey: 'speciesTraitCuartel', gravityScale: 1, walkSpeedScale: 1.04, jumpScale: 1, explosionDamageScale: 1 },
  filo: { traitTextKey: 'speciesTraitFilo', gravityScale: 1, walkSpeedScale: 1, jumpScale: 1.05, explosionDamageScale: 1 },
  'bajo-tierra': { traitTextKey: 'speciesTraitBajoTierra', gravityScale: 1, walkSpeedScale: 1, jumpScale: 1, explosionDamageScale: 0.95 },
};

export const SPECIES: SpeciesDef[] = SPECIES_IDS.map((id) => {
  const [family, body, shell, cloth, accent, trim, outfit, accessory, idle] = details[id];
  return { id, nameKey: id === 'fly' ? 'speciesFly' : id, family, passive: familyPassives[family], palette: { body, shell, cloth, accent, trim }, portraitKey: `portrait-${id}`, silhouette: id, outfit, accessory, idle };
});
export function getSpeciesDef(id: unknown): SpeciesDef { return SPECIES.find((def) => def.id === id) ?? SPECIES[0]; }