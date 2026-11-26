export interface FlatWorldBounds {
  width: number;
  height: number;
}

export type FlatLandDef =
  | { kind: 'ground'; from: number; to: number; base: number; hills: number; roughness: number }
  | { kind: 'island'; x: number; y: number; width: number; thickness: number }
  | { kind: 'cave'; x: number; y: number; rx: number; ry: number };

export interface FlatTerrainDef {
  bounds: FlatWorldBounds;
  pieces: FlatLandDef[];
  bend?: { amplitude: number; wavelength: number; phase: number };
}

export function offsetFlatLand(pieces: FlatLandDef[], xOffset: number, yOffset: number): FlatLandDef[] {
  return pieces.map((piece) => {
    if (piece.kind === 'ground') return { ...piece, from: piece.from + xOffset, to: piece.to + xOffset, base: piece.base + yOffset };
    if (piece.kind === 'island') return { ...piece, x: piece.x + xOffset, y: piece.y + yOffset };
    return { ...piece, x: piece.x + xOffset, y: piece.y + yOffset };
  });
}

export function flatGroundHeight(ground: Extract<FlatLandDef, { kind: 'ground' }>, x: number, seed: number, offset = 0): number {
  const noiseX = x - offset;
  const broad = Math.sin(noiseX * 0.0021 + seed) * 0.52 + Math.sin(noiseX * 0.0047 + seed * 0.37) * 0.3;
  const detail = Math.sin(noiseX * 0.019 + seed * 0.73) * 0.65 + Math.sin(noiseX * 0.043 + seed * 1.13) * 0.35;
  return ground.base + broad * ground.hills + detail * ground.roughness;
}

export function flatBendOffset(x: number, bend: FlatTerrainDef['bend'], origin = 0): number {
  if (!bend || bend.wavelength <= 0) return 0;
  return Math.sin((x - origin) / bend.wavelength * Math.PI * 2 + bend.phase) * bend.amplitude;
}

function islandTop(island: Extract<FlatLandDef, { kind: 'island' }>, x: number, seed: number, offset: number, bend?: FlatTerrainDef['bend']): number {
  const noiseX = x - offset;
  return island.y + Math.sin(noiseX * 0.012 + seed * 0.41) * Math.min(3, island.thickness * 0.035) +
    Math.sin(noiseX * 0.031 + seed * 0.83) * Math.min(1.5, island.thickness * 0.018) + flatBendOffset(x, bend, offset);
}

function solidFromPiece(piece: Exclude<FlatLandDef, { kind: 'cave' }>, x: number, y: number, seed: number, offset: number, bend?: FlatTerrainDef['bend']): boolean {
  if (piece.kind === 'ground') return x >= piece.from && x <= piece.to && y >= flatGroundHeight(piece, x, seed, offset) + flatBendOffset(x, bend, offset);
  const halfWidth = piece.width / 2;
  if (piece.width <= 0 || piece.thickness <= 0 || Math.abs(x - piece.x) > halfWidth) return false;
  const normalizedX = (x - piece.x) / halfWidth;
  const top = islandTop(piece, x, seed, offset, bend);
  const bottom = top + piece.thickness * Math.sqrt(Math.max(0, 1 - normalizedX * normalizedX));
  return y >= top && y <= bottom;
}

function insideCave(cave: Extract<FlatLandDef, { kind: 'cave' }>, x: number, y: number): boolean {
  if (cave.rx <= 0 || cave.ry <= 0) return false;
  const dx = (x - cave.x) / cave.rx;
  const dy = (y - cave.y) / cave.ry;
  return dx * dx + dy * dy <= 1;
}

export function flatSurfaceAt(pieces: FlatLandDef[], x: number, seed: number, offset = 0, bend?: FlatTerrainDef['bend']): number | null {
  let surface = Infinity;
  for (const piece of pieces) {
    if (piece.kind === 'ground' && x >= piece.from && x <= piece.to) surface = Math.min(surface, flatGroundHeight(piece, x, seed, offset) + flatBendOffset(x, bend, offset));
    else if (piece.kind === 'island' && piece.width > 0 && Math.abs(x - piece.x) <= piece.width / 2) {
      surface = Math.min(surface, islandTop(piece, x, seed, offset, bend));
    }
  }
  return Number.isFinite(surface) ? surface : null;
}

export function rasterizeFlatTerrain(
  cells: Uint8Array,
  columns: number,
  rows: number,
  left: number,
  top: number,
  cellSize: number,
  pieces: FlatLandDef[],
  seed: number,
  bend?: FlatTerrainDef['bend'],
): void {
  const solids = pieces.filter((piece): piece is Exclude<FlatLandDef, { kind: 'cave' }> => piece.kind !== 'cave');
  const caves = pieces.filter((piece): piece is Extract<FlatLandDef, { kind: 'cave' }> => piece.kind === 'cave');
  for (let row = 0; row < rows; row++) {
    const y = top + (row + 0.5) * cellSize;
    for (let column = 0; column < columns; column++) {
      const x = left + (column + 0.5) * cellSize;
      const solid = solids.some((piece) => solidFromPiece(piece, x, y, seed, left, bend));
      cells[row * columns + column] = solid && !caves.some((cave) => insideCave(cave, x, y)) ? 1 : 0;
    }
  }
}