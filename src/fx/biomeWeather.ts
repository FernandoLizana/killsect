import type { BiomeId } from './biomeIds';

export type BiomeWeather = {
  headingBias: number;
  headingArc: number;
  strengthScale: number;
  drag: number;
};

// Headings are world-space radians (0 points right), independent of planetary up.
// headingArc is the total angular width centered on headingBias.
const unbiased: BiomeWeather = { headingBias: 0, headingArc: Math.PI * 2, strengthScale: 1, drag: 0 };
const profiles: Record<BiomeId, BiomeWeather> = {
  musgo: { ...unbiased, strengthScale: 0.9 },
  arroyo: { ...unbiased, strengthScale: 0.9 },
  desierto: { headingBias: 0, headingArc: Math.PI / 3, strengthScale: 1, drag: 0 },
  hielo: { ...unbiased, strengthScale: 0.8 },
  'colmena-helada': { ...unbiased, strengthScale: 0.7 },
  'desierto-vidrio': { headingBias: Math.PI, headingArc: Math.PI / 3, strengthScale: 0.9, drag: 0 },
  'cueva-fungica': { ...unbiased, strengthScale: 0.3 },
  'volcan-hormiguero': { ...unbiased, strengthScale: 1 },
  'estanque-hundido': { ...unbiased, strengthScale: 0.8 },
  'huerto-frutal': { ...unbiased, strengthScale: 0.9 },
  'prado-nocturno': { ...unbiased, strengthScale: 0.8 },
  'hojarasca-otonal': { ...unbiased, strengthScale: 1 },
  'geoda-cristal': { ...unbiased, strengthScale: 0.8 },
  invernadero: { ...unbiased, strengthScale: 0.25 },
  chatarreria: { ...unbiased, strengthScale: 1 },
  'islas-tormenta': { headingBias: 0, headingArc: Math.PI / 4, strengthScale: 1.15, drag: 0.08 },
};

export function weatherForBiome(id: string): BiomeWeather {
  return Object.prototype.hasOwnProperty.call(profiles, id) ? profiles[id as BiomeId] : unbiased;
}