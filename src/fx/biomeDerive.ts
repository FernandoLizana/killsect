import Phaser from 'phaser';
import type { BiomeDef, BiomeRecolor, ProceduralPropId } from './biomes';

type PixelSource = HTMLImageElement | HTMLCanvasElement;
type PixelData = { image: ImageData; width: number; height: number };
type Manifest = { scenes?: Record<string, { file?: string }> };
type AtlasFrame = { frame?: { x?: number; y?: number; w?: number; h?: number }; pivot?: { x: number; y: number }; [key: string]: unknown };
type PropsData = { frames?: Record<string, AtlasFrame>; [key: string]: unknown };
type ParticleSheet = { name: string; width: number; height: number; frames: number; frameRate: number; additive?: boolean };

const sourcePixels = new WeakMap<object, PixelData>();
const derivedBiomes = new Map<string, string[]>();
const preparing = new Map<string, Promise<void>>();
const particleSheets = new Map<string, ParticleSheet>();
const replacementBiomes = new Set<string>();
const originalBiomeIds = new Set(['musgo', 'arroyo', 'desierto', 'hielo']);
const layers = ['sky', 'far', 'mid1', 'mid2', 'near', 'front'] as const;
const manifestPromise: Promise<Manifest | null> = fetch('/assets/hd2d2/manifest.json')
  .then(async (response) => response.ok ? await response.json() as Manifest : null)
  .catch(() => null);

function colorChannels(color: number): [number, number, number] {
  return [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff];
}

function imageSize(source: PixelSource): { width: number; height: number } {
  if (source instanceof HTMLImageElement) return { width: source.naturalWidth, height: source.naturalHeight };
  return { width: source.width, height: source.height };
}

function readPixels(source: PixelSource): PixelData | null {
  const cached = sourcePixels.get(source);
  if (cached) return cached;
  const { width, height } = imageSize(source);
  if (!width || !height) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.imageSmoothingEnabled = false;
    context.drawImage(source, 0, 0);
    const pixels = { image: context.getImageData(0, 0, width, height), width, height };
    sourcePixels.set(source, pixels);
    return pixels;
  } catch {
    return null;
  }
}

function interpolateColor(ramp: BiomeRecolor['ramp'], amount: number): [number, number, number] {
  const position = Math.max(0, Math.min(1, amount)) * 3;
  const index = Math.min(2, Math.floor(position));
  const mix = position - index;
  const from = colorChannels(ramp[index]!);
  const to = colorChannels(ramp[index + 1]!);
  return [
    Math.round(from[0] + (to[0] - from[0]) * mix),
    Math.round(from[1] + (to[1] - from[1]) * mix),
    Math.round(from[2] + (to[2] - from[2]) * mix),
  ];
}

function shiftHueAndSaturation(color: [number, number, number], hueShift: number, satMul: number): [number, number, number] {
  if (!hueShift && satMul === 1) return color;
  const red = color[0] / 255;
  const green = color[1] / 255;
  const blue = color[2] / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  let hue = 0;
  const lightness = (max + min) / 2;
  let saturation = delta ? delta / (1 - Math.abs(2 * lightness - 1)) : 0;
  if (delta) {
    if (max === red) hue = ((green - blue) / delta) % 6;
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue /= 6;
  }
  hue = (hue + hueShift / 360 + 1) % 1;
  saturation = Math.max(0, Math.min(1, saturation * satMul));
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const h = hue * 6;
  const x = chroma * (1 - Math.abs((h % 2) - 1));
  const sector: [number, number, number] = h < 1 ? [chroma, x, 0] : h < 2 ? [x, chroma, 0] : h < 3 ? [0, chroma, x] : h < 4 ? [0, x, chroma] : h < 5 ? [x, 0, chroma] : [chroma, 0, x];
  const offset = lightness - chroma / 2;
  return sector.map((channel) => Math.round((channel + offset) * 255)) as [number, number, number];
}

function recolorImage(source: PixelSource, recolor: BiomeRecolor, isSky = false): HTMLCanvasElement | null {
  const sourceData = readPixels(source);
  if (!sourceData) return null;
  const canvas = document.createElement('canvas');
  canvas.width = sourceData.width;
  canvas.height = sourceData.height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const output = context.createImageData(sourceData.width, sourceData.height);
  const input = sourceData.image.data;
  const pixels = output.data;
  const mix = isSky && recolor.sky ? recolor.sky.mix : recolor.mix;
  const satMul = recolor.satMul ?? 1;
  const hueShift = recolor.hueShift ?? 0;
  const ramp = Array.from({ length: 256 }, (_, value) => shiftHueAndSaturation(interpolateColor(recolor.ramp, value / 255), hueShift, satMul));
  const sky = isSky ? recolor.sky : undefined;
  const skyRows = sky ? Array.from({ length: sourceData.height }, (_, row) => {
    const top = colorChannels(sky.top); const bottom = colorChannels(sky.bottom);
    const y = row / Math.max(1, sourceData.height - 1);
    return shiftHueAndSaturation(top.map((channel, index) => Math.round(channel + (bottom[index]! - channel) * y)) as [number, number, number], hueShift, satMul);
  }) : null;
  for (let index = 0; index < input.length; index += 4) {
    const red = input[index]!;
    const green = input[index + 1]!;
    const blue = input[index + 2]!;
    const luminance = Math.round(red * 0.2126 + green * 0.7152 + blue * 0.0722);
    const shifted = skyRows ? skyRows[Math.floor(index / 4 / sourceData.width)]! : ramp[luminance]!;
    pixels[index] = Math.round(red + (shifted[0] - red) * mix);
    pixels[index + 1] = Math.round(green + (shifted[1] - green) * mix);
    pixels[index + 2] = Math.round(blue + (shifted[2] - blue) * mix);
    pixels[index + 3] = input[index + 3]!;
  }
  context.putImageData(output, 0, 0);
  return canvas;
}

function addCanvasTexture(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement, normal?: PixelSource): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const texture = scene.textures.createCanvas(key, canvas.width, canvas.height);
  if (!texture) return;
  texture.getContext().drawImage(canvas, 0, 0);
  if (normal) texture.setDataSource(normal);
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function tintCanvas(source: PixelSource, color: number): HTMLCanvasElement | null {
  const { width, height } = imageSize(source);
  if (!width || !height) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(source, 0, 0);
  context.globalCompositeOperation = 'source-atop';
  const [red, green, blue] = colorChannels(color);
  context.fillStyle = `rgb(${red}, ${green}, ${blue})`;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = 'source-over';
  return canvas;
}

function hashSeed(value: string): number {
  let seed = 2166136261;
  for (let index = 0; index < value.length; index++) seed = Math.imul(seed ^ value.charCodeAt(index), 16777619);
  return seed >>> 0;
}

function seededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}

function proceduralLayer(biome: BiomeDef): [HTMLCanvasElement, HTMLCanvasElement] {
  const width = 960;
  const height = 540;
  const image = document.createElement('canvas');
  const normal = document.createElement('canvas');
  image.width = normal.width = width;
  image.height = normal.height = height;
  const context = image.getContext('2d')!;
  const normalContext = normal.getContext('2d')!;
  context.imageSmoothingEnabled = false;
  normalContext.imageSmoothingEnabled = false;
  const ramp = biome.recolor?.ramp ?? [biome.lighting.grade.shadowTint, biome.farTint, biome.lighting.grade.highlightTint, biome.lighting.sun.color];
  const colors = ramp.map((color) => { const [r, g, b] = colorChannels(color); return `${r},${g},${b}`; });
  const random = seededRandom((biome.extraLayer?.seed ?? hashSeed(biome.id)) >>> 0);
  const count = Math.max(8, Math.floor(biome.extraLayer?.density ?? 32));
  const pixel = (x: number, y: number, colorIndex: number, alpha = 0.9): void => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    context.fillStyle = `rgba(${colors[Math.max(0, Math.min(3, colorIndex))]},${alpha})`;
    context.fillRect(x, y, 1, 1);
    normalContext.fillStyle = 'rgba(128,128,255,0.95)';
    normalContext.fillRect(x, y, 1, 1);
  };
  const kind = biome.extraLayer?.kind ?? 'spires';
  if (kind === 'hive') {
    const radius = Math.max(8, Math.floor(45 - count / 2));
    for (let row = -1; row < Math.ceil(height / (radius * 1.65)); row++) {
      for (let column = -1; column < Math.ceil(width / (radius * 1.75)); column++) {
        const cx = column * radius * 1.75 + (row % 2) * radius * 0.875 + radius;
        const cy = height * 0.48 + row * radius * 1.65;
        const color = random() > 0.7 ? 3 : 1;
        const span = Math.floor(radius * 0.86);
        for (let y = -span; y <= span; y++) {
          const xSpan = Math.floor(radius * 0.86 - Math.abs(y) * 0.5);
          if (Math.abs(y) >= span - 1) {
            for (let x = -xSpan; x <= xSpan; x++) pixel(Math.round(cx + x), Math.round(cy + y), color, 0.62);
          } else {
            pixel(Math.round(cx - xSpan), Math.round(cy + y), color, 0.62);
            pixel(Math.round(cx + xSpan), Math.round(cy + y), color, 0.62);
          }
        }
      }
    }
  } else {
    const step = Math.max(8, Math.floor(width / count));
    for (let index = -1; index <= count; index++) {
      const x = index * step + Math.floor(random() * step);
      const base = Math.floor(height * (0.62 + random() * 0.24));
      const size = Math.floor(28 + random() * (kind === 'spires' || kind === 'trunks' ? 230 : 140));
      const color = Math.floor(random() * 3);
      const thickness = Math.max(3, Math.floor(4 + random() * 15));
      if (kind === 'mushrooms') {
        for (let y = base - size; y < base; y++) for (let dx = -2; dx <= 2; dx++) pixel(x + dx, y, color);
        for (let dx = -thickness * 2; dx <= thickness * 2; dx++) {
          const capHeight = Math.floor(Math.sqrt(Math.max(0, thickness * thickness * 4 - dx * dx)));
          for (let dy = 0; dy <= capHeight; dy++) pixel(x + dx, base - size + dy, color + 1);
        }
      } else if (kind === 'crystals' || kind === 'shards') {
        for (let y = 0; y < size; y++) {
          const span = Math.floor((kind === 'crystals' ? thickness : thickness * 0.7) * y / size);
          for (let dx = -span; dx <= span; dx++) pixel(x + dx, base - size + y, color + (dx === -span ? 1 : 0));
        }
      } else if (kind === 'clouds') {
        for (let y = 0; y < thickness * 2; y++) for (let dx = -size; dx < size; dx++) {
          if (random() > 0.12) pixel(x + dx, base - y, color, 0.48);
        }
      } else if (kind === 'reeds') {
        for (let y = 0; y < size; y++) pixel(x + Math.round(Math.sin(y / 12) * thickness), base - y, color);
      } else if (kind === 'junk') {
        for (let y = 0; y < thickness * 3; y++) for (let dx = 0; dx < size; dx++) {
          if (random() > 0.16) pixel(x + dx, base - y, color + (y % 5 === 0 ? 1 : 0));
        }
      } else {
        for (let y = 0; y < size; y++) {
          const span = Math.max(1, Math.floor(thickness * (1 - y / size)));
          for (let dx = -span; dx <= span; dx++) pixel(x + dx, base - size + y, color + (dx === -span ? 1 : 0));
        }
        if (kind === 'trunks') {
          for (let y = base - size / 2; y < base; y += 14) for (let dx = 3; dx < thickness; dx++) pixel(x + dx, y, 2);
          if (index === 0 && biome.id === 'invernadero') {
            for (let frameX = 64; frameX < width; frameX += 144) {
              for (let frameY = 76; frameY < height * 0.8; frameY++) pixel(frameX, frameY, 2, 0.34);
              for (let frameY = 76; frameY < height * 0.8; frameY += 112) {
                for (let frameDx = 0; frameDx < 144; frameDx++) pixel(frameX + frameDx, frameY, 1, 0.24);
              }
            }
          }
        }
      }
    }
  }
  return [image, normal];
}

function propPixels(id: ProceduralPropId, color: number): { image: HTMLCanvasElement; normal: HTMLCanvasElement; emissive: HTMLCanvasElement } {
  const size = 16;
  const image = document.createElement('canvas');
  const normal = document.createElement('canvas');
  const emissive = document.createElement('canvas');
  image.width = normal.width = emissive.width = size;
  image.height = normal.height = emissive.height = size;
  const ctx = image.getContext('2d')!;
  const nctx = normal.getContext('2d')!;
  const ectx = emissive.getContext('2d')!;
  const [red, green, blue] = colorChannels(color);
  const place = (x: number, y: number, r = red, g = green, b = blue, glow = false): void => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fillRect(x, y, 1, 1);
    nctx.fillStyle = 'rgb(128,128,255)'; nctx.fillRect(x, y, 1, 1);
    if (glow) { ectx.fillStyle = id === 'crystal-cluster' ? 'rgba(130,255,255,0.95)' : 'rgba(255,195,82,0.9)'; ectx.fillRect(x, y, 1, 1); }
  };
  const base = id === 'frozen-comb' ? [184, 219, 236] : id === 'glass-shard' ? [87, 211, 199] :
    id === 'fulgurite' ? [193, 139, 90] : id === 'glowing-cap' ? [64, 230, 215] : id === 'vent' ? [49, 39, 43] :
      id === 'lily-pad' ? [70, 158, 103] : id === 'reed' ? [124, 151, 68] : id === 'fruit' ? [221, 78, 91] :
        id === 'fruit-stem' ? [119, 87, 49] : id === 'glowing-flower' ? [231, 205, 124] : id === 'acorn' ? [157, 97, 49] :
          id === 'twig' ? [115, 77, 50] : id === 'crystal-cluster' ? [83, 208, 220] : id === 'pot' ? [184, 112, 80] :
            id === 'vine' ? [70, 143, 78] : id === 'can' ? [143, 139, 113] : id === 'bolt' ? [181, 149, 83] :
              id === 'gear' ? [145, 105, 61] : [74, 35, 29];
  const tint = colorChannels(color);
  const legacyProp = ['frozen-comb', 'glass-shard', 'fulgurite', 'glowing-cap', 'vent', 'ant-tunnel'].includes(id);
  const mix = legacyProp ? 0.4 : 0.66;
  const [r, g, b] = base.map((channel, index) => Math.round(channel * mix + tint[index]! * (1 - mix)));
  const row = (from: number, to: number, y: number, color: [number, number, number] = [r, g, b], glow = false): void => {
    for (let x = from; x <= to; x++) place(x, y, color[0], color[1], color[2], glow);
  };
  if (id === 'lily-pad') {
    for (let y = 3; y <= 11; y++) {
      const span = Math.floor(Math.sqrt(Math.max(0, 25 - (y - 7) ** 2)));
      row(8 - span, 8 + span, y, y < 5 ? [r + 18, g + 24, b + 12] : [r, g, b]);
    }
    for (let y = 7; y <= 11; y++) place(8, y, 22, 111, 77);
    row(6, 9, 12, [45, 93, 62]);
  } else if (id === 'reed') {
    for (const x of [5, 10]) {
      for (let y = 3; y <= 14; y++) place(x + Math.floor((y - 3) / 8), y, r, g, b);
      for (let offset = 0; offset < 4; offset++) {
        place(x - 1 - offset, 8 + offset, 75, 139, 72);
        place(x + 1 + offset, 11 - offset, 92, 155, 73);
      }
      row(x, x + 1, 2, [107, 76, 49]);
    }
  } else if (id === 'fruit') {
    for (let y = 4; y <= 13; y++) {
      const span = Math.floor(Math.sqrt(Math.max(0, 25 - (y - 8) ** 2)));
      row(8 - span, 8 + span, y, [r, g, b]);
      if (span > 2) { place(8 - span + 1, y, 250, 229, 188); place(8 + span - 1, y, 244, 139, 71); }
    }
    place(7, 9, 72, 43, 36); place(9, 10, 72, 43, 36);
  } else if (id === 'fruit-stem') {
    for (let y = 4; y <= 13; y++) place(8 + (y < 7 ? -1 : 0), y, r, g, b);
    row(7, 10, 4, [87, 121, 57]); row(4, 7, 5, [89, 146, 73]); row(9, 12, 3, [113, 163, 77]);
  } else if (id === 'glowing-flower') {
    for (let y = 7; y <= 14; y++) place(8, y, 69, 135, 75);
    row(5, 10, 3, [233, 186, 128], true); row(4, 11, 4, [245, 204, 148], true);
    place(3, 5, 236, 190, 132, true); place(12, 5, 236, 190, 132, true);
    place(4, 6, 243, 197, 146, true); place(11, 6, 243, 197, 146, true);
    row(6, 9, 7, [255, 233, 126], true); row(7, 8, 8, [255, 239, 157], true);
  } else if (id === 'acorn') {
    row(7, 9, 3, [88, 123, 61]); row(7, 8, 4, [104, 134, 67]);
    for (let y = 7; y <= 13; y++) {
      const span = Math.floor(Math.sqrt(Math.max(0, 16 - (y - 8) ** 2)));
      row(8 - span, 8 + span, y, y < 9 ? [r + 20, g + 12, b] : [r, g, b]);
    }
    row(4, 11, 6, [91, 64, 45]); row(5, 10, 5, [117, 78, 47]); row(6, 9, 4, [126, 87, 48]);
  } else if (id === 'twig') {
    for (let offset = 0; offset < 10; offset++) place(3 + offset, 13 - offset, r, g, b);
    for (let offset = 0; offset < 4; offset++) place(7 + offset, 10 - offset, 138, 94, 55);
    for (let offset = 0; offset < 3; offset++) place(5 - offset, 11 - offset, 134, 90, 51);
  } else if (id === 'crystal-cluster') {
    for (let y = 5; y <= 14; y++) { const span = Math.floor((y - 4) / 3); row(4 - span, 4 + span, y, [r, g, b]); }
    for (let y = 2; y <= 14; y++) { const span = Math.floor((y - 1) / 4); row(9 - span, 9 + span, y, [119, 238, 242]); }
    for (let y = 8; y <= 14; y++) { const span = Math.floor((y - 7) / 3); row(13 - span, 13 + span, y, [91, 160, 205]); }
    for (let y = 4; y < 12; y++) place(9, y, 225, 255, 255, true);
  } else if (id === 'pot') {
    row(3, 12, 4, [107, 67, 55]); row(4, 11, 5, [r + 18, g + 14, b + 8]);
    for (let y = 6; y <= 13; y++) row(5 - Math.floor((y - 6) / 4), 10 + Math.floor((y - 6) / 4), y, [r, g, b]);
    row(5, 10, 14, [101, 61, 52]);
  } else if (id === 'vine') {
    for (let y = 2; y <= 14; y++) place(8 + Math.floor(Math.sin(y * 0.8) * 2), y, r, g, b);
    row(4, 7, 5, [92, 166, 85]); row(9, 12, 8, [89, 160, 79]); row(4, 7, 11, [105, 176, 92]);
  } else if (id === 'can') {
    row(5, 10, 3, [102, 99, 81]); row(4, 11, 4, [174, 148, 105]);
    for (let y = 5; y <= 13; y++) row(4, 11, y, y % 3 === 0 ? [r + 18, g + 14, b + 10] : [r, g, b]);
    row(5, 10, 14, [87, 82, 71]); row(6, 8, 5, [94, 94, 84]);
  } else if (id === 'bolt') {
    row(5, 10, 3, [217, 193, 126]); row(4, 11, 4, [r, g, b]); row(5, 10, 5, [r, g, b]);
    for (let y = 6; y <= 12; y++) row(7, 8, y, [r, g, b]); row(6, 11, 13, [117, 93, 60]);
  } else if (id === 'gear') {
    for (let y = 4; y <= 12; y++) {
      const span = Math.floor(Math.sqrt(Math.max(0, 16 - (y - 8) ** 2)));
      row(8 - span, 8 + span, y, [r, g, b]);
    }
    row(7, 9, 2, [r, g, b]); row(7, 9, 14, [r, g, b]); row(2, 4, 7, [r, g, b]); row(12, 14, 9, [r, g, b]);
    row(7, 9, 7, [87, 68, 46]); row(7, 9, 8, [87, 68, 46]); row(7, 9, 9, [87, 68, 46]);
  } else {
    for (let y = 7; y < 15; y++) for (let x = 5; x < 11; x++) {
      if (id === 'frozen-comb' && (x < 6 || x > 9) && (y < 9 || y > 12)) continue;
      if (id === 'ant-tunnel' && ((x + y) % 4 === 0 || y < 9 && x > 8)) continue;
      if (id === 'vent' && y < 10 && x > 8) continue;
      place(x, y, r, g, b, id === 'glowing-cap' || id === 'vent');
    }
    for (let x = 3; x <= 12; x++) {
      const edge = Math.abs(x - 7.5);
      const y = id === 'glass-shard' ? Math.floor(edge * 1.4) + 1 : id === 'fulgurite' ? Math.floor(edge * 0.9) + 4 : Math.floor(edge * 0.55) + 4;
      for (let dy = 0; dy < (id === 'glass-shard' ? 1 : 3); dy++) place(x, y + dy, r, g, b, id === 'glowing-cap');
    }
    if (id === 'ant-tunnel') for (let x = 2; x < 14; x++) place(x, 14, 122, 74, 48);
    if (id === 'vent') for (let x = 6; x <= 9; x++) place(x, 5, 255, 112, 52, true);
  }
  const mask = ctx.getImageData(0, 0, size, size).data;
  const opaque = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < size && y < size && mask[(y * size + x) * 4 + 3]! > 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!opaque(x, y)) continue;
    const dx = Number(opaque(x - 1, y)) - Number(opaque(x + 1, y));
    const dy = Number(opaque(x, y + 1)) - Number(opaque(x, y - 1));
    nctx.fillStyle = `rgb(${128 + dx * 40},${128 + dy * 40},240)`;
    nctx.fillRect(x, y, 1, 1);
  }
  return { image, normal, emissive };
}

function buildProps(scene: Phaser.Scene, biome: BiomeDef, keyPrefix: string, cacheKeys: string[]): void {
  const propsKey = `${keyPrefix}-props`;
  const hasReplacementProps = scene.textures.exists(propsKey);
  const procedural = biome.props?.procedural ?? [];
  if (hasReplacementProps && !procedural.length) return;
  const sourceKey = hasReplacementProps ? propsKey : `hd2d2-${biome.base}-props`;
  if (!scene.textures.exists(sourceKey)) return;
  const baseTexture = scene.textures.get(sourceKey);
  const baseSource = baseTexture.getSourceImage() as PixelSource;
  const { width: baseWidth, height: baseHeight } = imageSize(baseSource);
  const baseData = scene.registry.get(hasReplacementProps ? `${propsKey}-data` : `hd2d2-${biome.base}-props-data`) as PropsData | undefined;
  const baseFrames = baseData?.frames ?? {};
  const propSize = 16;
  const width = baseWidth + procedural.length * propSize;
  const height = Math.max(baseHeight, propSize);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d')!;
  const recolored = !hasReplacementProps && biome.recolor ? recolorImage(baseSource, biome.recolor) : null;
  context.drawImage(recolored ?? baseSource, 0, 0);
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = width; normalCanvas.height = height;
  const normalContext = normalCanvas.getContext('2d')!;
  const sourceNormalKey = hasReplacementProps ? `${keyPrefix}-props-normal` : `hd2d2-${biome.base}-props-normal`;
  const sourceNormal = scene.textures.exists(sourceNormalKey) ? scene.textures.get(sourceNormalKey).getSourceImage() as PixelSource : null;
  if (sourceNormal) normalContext.drawImage(sourceNormal, 0, 0);
  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = width; emissiveCanvas.height = height;
  const emissiveContext = emissiveCanvas.getContext('2d')!;
  const sourceEmissiveKey = hasReplacementProps ? `${keyPrefix}-props-emissive` : `hd2d2-${biome.base}-props-emissive`;
  if (scene.textures.exists(sourceEmissiveKey)) {
    const emissiveSource = scene.textures.get(sourceEmissiveKey).getSourceImage() as PixelSource;
    const tinted = tintCanvas(emissiveSource, biome.lighting.glow);
    if (tinted) emissiveContext.drawImage(tinted, 0, 0);
  }
  const frames: Record<string, AtlasFrame> = { ...baseFrames };
  procedural.forEach((id, index) => {
    const generated = propPixels(id, biome.recolor?.ramp[3] ?? biome.lighting.glow);
    const x = baseWidth + index * propSize;
    context.drawImage(generated.image, x, 0);
    normalContext.drawImage(generated.normal, x, 0);
    emissiveContext.drawImage(generated.emissive, x, 0);
    const name = `proc_${id}`;
    frames[name] = { frame: { x, y: 0, w: propSize, h: propSize }, pivot: { x: 0.5, y: 0.94 } };
  });
  if (scene.textures.exists(propsKey)) scene.textures.remove(propsKey);
  const texture = scene.textures.createCanvas(propsKey, width, height);
  if (!texture) return;
  texture.getContext().drawImage(canvas, 0, 0);
  if (sourceNormal || procedural.length) texture.setDataSource(normalCanvas);
  for (const [name, data] of Object.entries(frames)) {
    const frame = data.frame;
    if (frame?.x !== undefined && frame.y !== undefined && frame.w !== undefined && frame.h !== undefined) texture.add(name, 0, frame.x, frame.y, frame.w, frame.h);
  }
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  scene.registry.set(`${keyPrefix}-props-data`, { frames });
  cacheKeys.push(propsKey);
  if (scene.textures.exists(sourceEmissiveKey) || procedural.length) {
    const emissiveKey = `${keyPrefix}-props-emissive`;
    if (scene.textures.exists(emissiveKey)) scene.textures.remove(emissiveKey);
    const emissiveTexture = scene.textures.createCanvas(emissiveKey, width, height);
    if (emissiveTexture) {
      emissiveTexture.getContext().drawImage(emissiveCanvas, 0, 0);
      for (const [name, data] of Object.entries(frames)) {
        const frame = data.frame;
        if (frame?.x !== undefined && frame.y !== undefined && frame.w !== undefined && frame.h !== undefined) emissiveTexture.add(name, 0, frame.x, frame.y, frame.w, frame.h);
      }
      emissiveTexture.refresh();
      emissiveTexture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      cacheKeys.push(emissiveKey);
    }
  }
}

function createParticleSheet(scene: Phaser.Scene, biome: BiomeDef, prefix: string, name: string, cacheKeys: string[]): void {
  const key = `${prefix}-fx-${name}`;
  if (scene.textures.exists(key)) return;
  const size = 12;
  const frames = 4;
  const canvas = document.createElement('canvas');
  canvas.width = size * frames; canvas.height = size;
  const context = canvas.getContext('2d')!;
  const lower = name.toLowerCase();
  const color = lower.includes('glass') || lower.includes('crystal') || lower.includes('ice') ? 0xbaf8ff :
    lower.includes('ember') || lower.includes('lava') || lower.includes('rust') ? 0xffa34d :
      lower.includes('bubble') || lower.includes('drop') || lower.includes('rain') ? 0x69d8e8 :
        lower.includes('gold') || lower.includes('sugar') ? 0xffdf77 :
          lower.includes('leaf') ? 0xd7803b : lower.includes('petal') ? 0xe9a9ce : biome.lighting.glow;
  const [red, green, blue] = colorChannels(color);
  const random = seededRandom(hashSeed(`${biome.id}:${name}`));
  const setPixel = (frame: number, x: number, y: number, alpha = 0.9): void => {
    context.fillStyle = `rgba(${red},${green},${blue},${alpha})`;
    context.fillRect(frame * size + x, y, 1, 1);
  };
  for (let frame = 0; frame < frames; frame++) {
    if (lower.includes('flake') || lower.includes('spark') || lower.includes('glint') || lower.includes('crystal')) {
      const center = 5 + (frame % 2);
      for (let offset = -4; offset <= 4; offset++) {
        setPixel(frame, center + offset, 5);
        setPixel(frame, center, 5 + offset);
        if (offset % 2 === 0) {
          setPixel(frame, center + offset / 2, 5 + offset / 2);
          setPixel(frame, center - offset / 2, 5 + offset / 2);
        }
      }
    } else if (lower.includes('spore') || lower.includes('firefly') || lower.includes('ember')) {
      const radius = frame % 2 ? 3 : 2;
      for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) if (x * x + y * y <= radius * radius + 1) setPixel(frame, 5 + x, 5 + y, 0.45 + random() * 0.5);
    } else if (lower.includes('bubble') || lower.includes('drop') || lower.includes('rain')) {
      for (let y = 2; y < 10; y++) for (let x = 3; x < 9; x++) {
        const dx = (x - 6) / 3; const dy = (y - 5) / 4;
        if (dx * dx + dy * dy < 1) setPixel(frame, x + (frame % 2), y, 0.7);
      }
    } else if (lower.includes('petal') || lower.includes('leaf')) {
      const shift = frame % 2;
      for (let y = 2; y < 10; y++) {
        const halfWidth = Math.max(1, Math.floor(4 * (1 - Math.abs(y - 6) / 5)));
        for (let x = -halfWidth; x <= halfWidth; x++) setPixel(frame, 6 + x + shift, y, 0.7 + random() * 0.25);
      }
      for (let y = 7; y < 11; y++) setPixel(frame, 6 + (y % 2 ? 0 : 1), y, 0.9);
    } else if (lower.includes('rust')) {
      for (let index = 0; index < 22; index++) {
        const x = 2 + Math.floor(random() * 8);
        const y = 2 + Math.floor(random() * 8);
        setPixel(frame, x, y, 0.65 + random() * 0.3);
        if (index % 2 === 0) setPixel(frame, x + (frame % 2 ? 1 : -1), y, 0.8);
      }
    } else if (lower.includes('mist')) {
      for (let y = 3; y < 10; y++) for (let x = 2; x < 10; x++) {
        const distance = (x - 6) ** 2 + (y - 6) ** 2;
        if (distance < 19 && random() > 0.18) setPixel(frame, x + (frame % 2), y, 0.25 + random() * 0.35);
      }
    } else {
      for (let index = 0; index < 18; index++) setPixel(frame, Math.floor(random() * size), Math.floor(random() * size), 0.6 + random() * 0.35);
    }
  }
  const texture = scene.textures.addCanvas(key, canvas);
  if (texture) {
    for (let frame = 0; frame < frames; frame++) texture.add(frame, 0, frame * size, 0, size, size);
    texture.refresh();
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  cacheKeys.push(key);
  particleSheets.set(`${biome.id}:${name}`, { name, width: size, height: size, frames, frameRate: 10, additive: /glint|spark|firefly|spore|ember/i.test(name) });
}

function addImageTexture(scene: Phaser.Scene, key: string, image: HTMLImageElement, cacheKeys: string[]): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.addImage(key, image);
  texture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
  cacheKeys.push(key);
}

function loadImage(path: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    let settled = false;
    const finish = (result: HTMLImageElement | null): void => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      image.onload = null; image.onerror = null;
      resolve(result);
    };
    const timeout = window.setTimeout(() => finish(null), 3000);
    image.onload = () => finish(image.naturalWidth && image.naturalHeight ? image : null);
    image.onerror = () => finish(null);
    image.src = path;
  });
}

async function loadJson(path: string): Promise<Record<string, unknown> | null> {
  try {
    const response = await fetch(path);
    return response.ok ? await response.json() as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

async function loadReplacementArt(scene: Phaser.Scene, biome: BiomeDef, prefix: string, cacheKeys: string[]): Promise<void> {
  const manifest = await manifestPromise;
  const entry = manifest?.scenes?.[biome.id];
  const file = entry?.file;
  if (!file || !file.includes(`scenes/${biome.id}/`)) return;
  const folder = file.slice(0, file.lastIndexOf('/') + 1);
  const definitions: [string, string][] = [];
  for (const layer of layers) {
    definitions.push([`${prefix}-${layer}`, `${folder}${layer}.png`]);
    if (['mid1', 'mid2', 'near', 'front'].includes(layer)) definitions.push([`${prefix}-${layer}-normal`, `${folder}${layer}_n.png`]);
    definitions.push([`${prefix}-${layer}-emissive`, `${folder}${layer}_e.png`]);
  }
  definitions.push(
    [`hd2d2-terrain-${biome.id}-inner`, `${folder}terrain_inner.png`],
    [`hd2d2-terrain-${biome.id}-inner-n`, `${folder}terrain_inner_n.png`],
    [`hd2d2-terrain-${biome.id}-crust`, `${folder}terrain_crust.png`],
    [`hd2d2-terrain-${biome.id}-crust-n`, `${folder}terrain_crust_n.png`],
    [`${prefix}-props-image`, `${folder}props.png`],
    [`${prefix}-props-normal`, `${folder}props_n.png`],
    [`${prefix}-props-emissive-image`, `${folder}props_e.png`],
    ...['cloud0', 'cloud1', 'cloud2'].map((name): [string, string] => [`${prefix}-fx-${name}`, `${folder}fx/${name}.png`]),
  );
  const [images, propsData, sceneData] = await Promise.all([
    Promise.all(definitions.map(async ([key, path]) => [key, await loadImage(`/assets/hd2d2/${path}`)] as const)),
    loadJson(`/assets/hd2d2/${folder}props.json`),
    loadJson(`/assets/hd2d2/${file}`),
  ]);
  for (const [key, image] of images) if (image) addImageTexture(scene, key, image, cacheKeys);
  const fx = sceneData?.fx && typeof sceneData.fx === 'object' ? sceneData.fx as Record<string, Record<string, unknown>> : {};
  const fxNames = new Set([...Object.keys(fx), ...biome.particles.map((particle) => particle.name)]);
  const particleImages = await Promise.all([...fxNames].map(async (name) => {
    const relative = typeof fx[name]?.file === 'string' ? fx[name].file as string : `fx/${name}.png`;
    return [name, relative.startsWith('fx/') && !relative.includes('..') ? await loadImage(`/assets/hd2d2/${folder}${relative}`) : null] as const;
  }));
  for (const [name, image] of particleImages) {
    if (!image) continue;
    const metadata = fx[name];
    const height = typeof metadata?.frameHeight === 'number' ? metadata.frameHeight : image.naturalHeight;
    const width = typeof metadata?.frameWidth === 'number' ? metadata.frameWidth : height;
    const frameCount = typeof metadata?.frames === 'number' ? metadata.frames : width > 0 && image.naturalWidth % width === 0 ? image.naturalWidth / width : 1;
    if (height <= 0 || width <= 0 || frameCount < 1 || frameCount > 32 || width * frameCount > image.naturalWidth) continue;
    const key = `${prefix}-fx-${name}`;
    if (scene.textures.exists(key)) continue;
    const texture = scene.textures.addSpriteSheet(key, image, { frameWidth: width, frameHeight: height });
    texture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    if (texture) cacheKeys.push(key);
    particleSheets.set(`${biome.id}:${name}`, {
      name, width, height, frames: frameCount, frameRate: typeof metadata?.frameRate === 'number' ? metadata.frameRate : 10,
      additive: metadata?.blend === 'ADD' || /glint|spark|firefly|spore|ember/i.test(name),
    });
  }
  const propsKey = `${prefix}-props`;
  const propsImage = scene.textures.exists(`${prefix}-props-image`) ? scene.textures.get(`${prefix}-props-image`).getSourceImage() as HTMLImageElement : null;
  const propsNormal = scene.textures.exists(`${prefix}-props-normal`) ? scene.textures.get(`${prefix}-props-normal`).getSourceImage() as HTMLImageElement : null;
  const propsEmissive = scene.textures.exists(`${prefix}-props-emissive-image`) ? scene.textures.get(`${prefix}-props-emissive-image`).getSourceImage() as HTMLImageElement : null;
  if (propsImage && propsData?.frames && !scene.textures.exists(propsKey)) {
    const atlas = scene.textures.addAtlas(propsKey, propsImage, propsData, propsNormal ?? undefined);
    atlas?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    if (atlas) cacheKeys.push(propsKey);
    scene.registry.set(`${propsKey}-data`, propsData);
    if (propsEmissive) {
      const emissive = scene.textures.addAtlas(`${prefix}-props-emissive`, propsEmissive, propsData);
      emissive?.setFilter(Phaser.Textures.FilterMode.NEAREST);
      if (emissive) cacheKeys.push(`${prefix}-props-emissive`);
    }
  }
  if (layers.every((layer) => scene.textures.exists(`${prefix}-${layer}`)) && scene.textures.exists(propsKey) &&
      scene.textures.exists(`hd2d2-terrain-${biome.id}-inner`) && scene.textures.exists(`hd2d2-terrain-${biome.id}-crust`)) {
    replacementBiomes.add(biome.id);
  }
}

function touchDerived(scene: Phaser.Scene, biome: BiomeDef, key: string, high: boolean): void {
  const keys = derivedBiomes.get(key);
  if (!keys) return;
  derivedBiomes.delete(key);
  derivedBiomes.set(key, keys);
  const prefix = `hd2d2-${biomeTextureId(biome)}`;
  const extraKey = `${prefix}-extra`;
  if (high && biome.extraLayer && !replacementBiomes.has(key) && !scene.textures.exists(extraKey)) {
    const [image, normal] = proceduralLayer(biome);
    addCanvasTexture(scene, extraKey, image, normal);
    keys.push(extraKey);
  }
}

function evictOldDerived(scene: Phaser.Scene): void {
  while (derivedBiomes.size > 2) {
    const oldest = derivedBiomes.keys().next().value as string | undefined;
    if (!oldest) return;
    const keys = derivedBiomes.get(oldest) ?? [];
    keys.forEach((key) => { if (scene.textures.exists(key)) scene.textures.remove(key); });
    scene.registry.remove(`hd2d2-${oldest}-props-data`);
    for (const particleKey of particleSheets.keys()) if (particleKey.startsWith(`${oldest}:`)) particleSheets.delete(particleKey);
    replacementBiomes.delete(oldest);
    derivedBiomes.delete(oldest);
  }
}

export function biomeTextureId(biome: BiomeDef): string {
  return originalBiomeIds.has(biome.id) ? biome.base : biome.id;
}

export function biomeParticleSheet(biome: BiomeDef, name: string): ParticleSheet | undefined {
  return particleSheets.get(`${biome.id}:${name}`);
}

export async function clearDerivedBiomeAssets(scene: Phaser.Scene): Promise<void> {
  await Promise.all([...preparing.values()]);
  for (const [id, keys] of derivedBiomes) {
    keys.forEach((key) => { if (scene.textures.exists(key)) scene.textures.remove(key); });
    scene.registry.remove(`hd2d2-${id}-props-data`);
  }
  derivedBiomes.clear();
  particleSheets.clear();
  replacementBiomes.clear();
}

export async function prepareBiomeAssets(scene: Phaser.Scene, biome: BiomeDef, high: boolean): Promise<void> {
  const key = biome.id;
  if (originalBiomeIds.has(key)) return;
  if (derivedBiomes.has(key)) { touchDerived(scene, biome, key, high); return; }
  const pending = preparing.get(key);
  if (pending) return pending;
  const preparation = (async (): Promise<void> => {
    const prefix = `hd2d2-${biomeTextureId(biome)}`;
    const cacheKeys: string[] = [];
    await loadReplacementArt(scene, biome, prefix, cacheKeys);
    for (const layer of layers) {
      const key = `${prefix}-${layer}`;
      const sourceKey = `hd2d2-${biome.base}-${layer}`;
      const sourceNormalKey = `hd2d2-${biome.base}-${layer}-normal`;
      if (scene.textures.exists(key) || !biome.recolor || !scene.textures.exists(sourceKey)) continue;
      const source = scene.textures.get(sourceKey).getSourceImage() as PixelSource;
      const canvas = recolorImage(source, biome.recolor, layer === 'sky');
      if (!canvas) continue;
      const normal = scene.textures.exists(sourceNormalKey) ? scene.textures.get(sourceNormalKey).getSourceImage() as PixelSource : undefined;
      addCanvasTexture(scene, key, canvas, normal);
      cacheKeys.push(key);
    }
    const terrainRecolor = biome.terrainRecolor ?? biome.recolor;
    for (const layer of ['inner', 'crust'] as const) {
      const key = `hd2d2-terrain-${biome.id}-${layer}`;
      const sourceKey = `hd2d2-terrain-${biome.base}-${layer}`;
      if (!scene.textures.exists(key) && terrainRecolor && scene.textures.exists(sourceKey)) {
        const source = scene.textures.get(sourceKey).getSourceImage() as PixelSource;
        const canvas = recolorImage(source, terrainRecolor);
        if (canvas) { addCanvasTexture(scene, key, canvas); cacheKeys.push(key); }
      }
      const normalKey = `hd2d2-terrain-${biome.id}-${layer}-n`;
      const baseNormalKey = `hd2d2-terrain-${biome.base}-${layer}-n`;
      if (!scene.textures.exists(normalKey) && scene.textures.exists(baseNormalKey)) {
        const source = scene.textures.get(baseNormalKey).getSourceImage() as HTMLImageElement;
        addImageTexture(scene, normalKey, source, cacheKeys);
      }
    }
    if (!replacementBiomes.has(key)) buildProps(scene, biome, prefix, cacheKeys);
    if (high && biome.extraLayer && !replacementBiomes.has(key) && !scene.textures.exists(`${prefix}-extra`)) {
      const [image, normal] = proceduralLayer(biome);
      addCanvasTexture(scene, `${prefix}-extra`, image, normal);
      cacheKeys.push(`${prefix}-extra`);
    }
    for (const particle of biome.particles) createParticleSheet(scene, biome, prefix, particle.name, cacheKeys);
    derivedBiomes.set(key, cacheKeys);
    evictOldDerived(scene);
  })().catch(() => undefined).finally(() => preparing.delete(key));
  preparing.set(key, preparation);
  return preparation;
}