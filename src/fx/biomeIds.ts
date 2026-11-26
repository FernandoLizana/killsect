export const BIOME_IDS = [
  'musgo', 'arroyo', 'desierto', 'hielo',
  'colmena-helada', 'desierto-vidrio', 'cueva-fungica', 'volcan-hormiguero',
  'estanque-hundido', 'huerto-frutal', 'prado-nocturno', 'hojarasca-otonal',
  'geoda-cristal', 'invernadero', 'chatarreria', 'islas-tormenta',
] as const;

export type BiomeId = typeof BIOME_IDS[number];
export type BiomeChoice = 'auto' | 'random' | BiomeId;
export const BIOME_CHOICES: readonly BiomeChoice[] = ['auto', 'random', ...BIOME_IDS];