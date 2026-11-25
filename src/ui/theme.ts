export const FONT_TITLE = '"Silkscreen", "Pixelify Sans", sans-serif';
export const FONT_UI = '"Pixelify Sans", sans-serif';

export const palette = {
  deepNight: '#0b1220',
  moss: '#3f6b3a',
  leaf: '#8fd16a',
  amber: '#ffcf6b',
  bark: '#5a3d2b',
  teal: '#72e0cb',
  text: '#eef3e6',
  muted: '#a9b6a0',
} as const;

type TextStyleOptions = {
  color?: string;
  fontFamily?: string;
  title?: boolean;
  shadow?: boolean;
};

export function textStyle(size: number, options: TextStyleOptions = {}) {
  return {
    fontFamily: options.fontFamily ?? (options.title ? FONT_TITLE : FONT_UI),
    fontSize: `${Math.round(size)}px`,
    fontStyle: options.title || options.fontFamily?.includes('Silkscreen') ? 'bold' : 'normal',
    color: options.color ?? palette.text,
    stroke: palette.deepNight,
    strokeThickness: 1,
    ...(options.shadow ? { shadow: { offsetX: 0, offsetY: 2, color: palette.deepNight, blur: 0 } } : {}),
  };
}