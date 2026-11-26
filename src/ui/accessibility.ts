import { state, type ColorPalette } from '../config/matchConfig';

const paletteColors: Record<Exclude<ColorPalette, 'normal'>, readonly number[]> = {
  deuteranopia: [0x0072b2, 0xd55e00, 0x009e73, 0xcc79a7],
  protanopia: [0x56b4e9, 0xd55e00, 0x009e73, 0xf0e442],
  tritanopia: [0xd55e00, 0x0072b2, 0xcc79a7, 0x009e73],
};

const teamMarks = ['●', '▥', '▲', '■'] as const;

export function teamDisplayColor(original: number, teamIndex: number): number {
  const palette = state.settings.colorPalette;
  return palette === 'normal' ? original : paletteColors[palette][((teamIndex % 4) + 4) % 4]!;
}

export function teamPatternMark(teamIndex: number): string {
  return teamMarks[((teamIndex % teamMarks.length) + teamMarks.length) % teamMarks.length]!;
}

export function accessibleTextSize(size: number): number {
  return size * state.settings.textSize / 100;
}

export function shakeScale(): number {
  return state.settings.screenShake / 100;
}