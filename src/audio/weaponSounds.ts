import { viewRandom } from '../fx/viewRandom';

export type WeaponSoundEvent = 'fire' | 'flight' | 'bounce' | 'impact';

interface TonePart {
  frequency: number;
  endFrequency: number;
  wave: OscillatorType;
  level: number;
  duration: number;
  delay?: number;
  filter?: { type: BiquadFilterType; frequency: number };
}

interface NoisePart {
  level: number;
  duration: number;
  filter: BiquadFilterType;
  frequency: number;
}

interface SoundRecipe {
  tones: readonly TonePart[];
  noise?: NoisePart;
  loop?: boolean;
}

export interface WeaponSoundSet {
  fire: SoundRecipe;
  flight?: SoundRecipe;
  bounce?: SoundRecipe;
  impact: SoundRecipe;
}

export type WeaponSoundId = 'bazooka' | 'gall_grenade' | 'egg_sac' | 'skip' | 'formic_spit' | 'hopper_kick'
  | 'blast_cocoon' | 'antlion_pit' | 'insecticide' | 'flamethrower' | 'wings';

export const weaponSoundSets: Record<WeaponSoundId, WeaponSoundSet> = {
  bazooka: {
    fire: { tones: [{ frequency: 150, endFrequency: 65, wave: 'triangle', level: 0.42, duration: 0.22 }], noise: { level: 0.42, duration: 0.18, filter: 'lowpass', frequency: 850 } },
    flight: { loop: true, tones: [{ frequency: 115, endFrequency: 88, wave: 'sawtooth', level: 0.12, duration: 1 }], noise: { level: 0.2, duration: 1, filter: 'bandpass', frequency: 720 } },
    impact: { tones: [{ frequency: 86, endFrequency: 28, wave: 'sine', level: 0.62, duration: 0.42 }], noise: { level: 0.48, duration: 0.3, filter: 'lowpass', frequency: 540 } },
  },
  gall_grenade: {
    fire: { tones: [{ frequency: 270, endFrequency: 170, wave: 'triangle', level: 0.32, duration: 0.14 }], noise: { level: 0.5, duration: 0.12, filter: 'bandpass', frequency: 1150 } },
    flight: { loop: true, tones: [{ frequency: 180, endFrequency: 160, wave: 'sine', level: 0.08, duration: 1 }], noise: { level: 0.16, duration: 1, filter: 'highpass', frequency: 2100 } },
    bounce: { tones: [{ frequency: 240, endFrequency: 380, wave: 'sine', level: 0.34, duration: 0.12 }] },
    impact: { tones: [{ frequency: 92, endFrequency: 35, wave: 'sine', level: 0.56, duration: 0.36 }], noise: { level: 0.5, duration: 0.22, filter: 'lowpass', frequency: 660 } },
  },
  egg_sac: {
    fire: { tones: [{ frequency: 230, endFrequency: 110, wave: 'triangle', level: 0.35, duration: 0.2 }], noise: { level: 0.58, duration: 0.2, filter: 'lowpass', frequency: 520 } },
    flight: { loop: true, tones: [{ frequency: 145, endFrequency: 125, wave: 'sine', level: 0.07, duration: 1 }], noise: { level: 0.1, duration: 1, filter: 'lowpass', frequency: 400 } },
    impact: { tones: [{ frequency: 620, endFrequency: 250, wave: 'triangle', level: 0.3, duration: 0.09 }], noise: { level: 0.4, duration: 0.08, filter: 'highpass', frequency: 1800 } },
  },
  skip: {
    fire: { tones: [{ frequency: 660, endFrequency: 920, wave: 'sine', level: 0.26, duration: 0.34 }, { frequency: 990, endFrequency: 1320, wave: 'sine', level: 0.12, duration: 0.44, delay: 0.08 }] },
    impact: { tones: [{ frequency: 660, endFrequency: 520, wave: 'sine', level: 0.2, duration: 0.28 }] },
  },
  formic_spit: {
    fire: { tones: [{ frequency: 720, endFrequency: 390, wave: 'sawtooth', level: 0.22, duration: 0.18 }], noise: { level: 0.5, duration: 0.17, filter: 'highpass', frequency: 1600 } },
    flight: { loop: true, tones: [{ frequency: 360, endFrequency: 250, wave: 'sawtooth', level: 0.08, duration: 1 }], noise: { level: 0.12, duration: 1, filter: 'highpass', frequency: 1700 } },
    impact: { tones: [{ frequency: 980, endFrequency: 340, wave: 'sawtooth', level: 0.26, duration: 0.24 }], noise: { level: 0.52, duration: 0.22, filter: 'highpass', frequency: 2400 } },
  },
  hopper_kick: {
    fire: { tones: [{ frequency: 190, endFrequency: 920, wave: 'triangle', level: 0.36, duration: 0.16 }, { frequency: 900, endFrequency: 440, wave: 'sine', level: 0.12, duration: 0.11, delay: 0.12 }] },
    impact: { tones: [{ frequency: 120, endFrequency: 48, wave: 'triangle', level: 0.48, duration: 0.22 }], noise: { level: 0.18, duration: 0.1, filter: 'lowpass', frequency: 700 } },
  },
  blast_cocoon: {
    fire: { tones: [{ frequency: 470, endFrequency: 260, wave: 'sine', level: 0.2, duration: 0.3 }], noise: { level: 0.3, duration: 0.28, filter: 'bandpass', frequency: 980 } },
    flight: { loop: true, tones: [{ frequency: 420, endFrequency: 720, wave: 'sine', level: 0.07, duration: 1 }], noise: { level: 0.08, duration: 1, filter: 'highpass', frequency: 2500 } },
    impact: { tones: [{ frequency: 78, endFrequency: 24, wave: 'triangle', level: 0.7, duration: 0.46 }], noise: { level: 0.6, duration: 0.34, filter: 'lowpass', frequency: 950 } },
  },
  antlion_pit: {
    fire: { tones: [{ frequency: 140, endFrequency: 70, wave: 'triangle', level: 0.25, duration: 0.3 }], noise: { level: 0.55, duration: 0.28, filter: 'lowpass', frequency: 780 } },
    flight: { loop: true, tones: [{ frequency: 72, endFrequency: 96, wave: 'sawtooth', level: 0.11, duration: 1 }], noise: { level: 0.16, duration: 1, filter: 'bandpass', frequency: 460 } },
    impact: { tones: [{ frequency: 92, endFrequency: 48, wave: 'sawtooth', level: 0.38, duration: 0.38 }], noise: { level: 0.62, duration: 0.4, filter: 'lowpass', frequency: 540 } },
  },
  insecticide: {
    fire: { tones: [{ frequency: 520, endFrequency: 420, wave: 'sawtooth', level: 0.12, duration: 0.12 }], noise: { level: 0.3, duration: 0.13, filter: 'highpass', frequency: 2300 } },
    flight: { loop: true, tones: [{ frequency: 320, endFrequency: 270, wave: 'sawtooth', level: 0.06, duration: 1 }], noise: { level: 0.22, duration: 1, filter: 'highpass', frequency: 1900 } },
    impact: { tones: [{ frequency: 180, endFrequency: 70, wave: 'square', level: 0.16, duration: 0.24 }], noise: { level: 0.42, duration: 0.22, filter: 'lowpass', frequency: 520 } },
  },
  flamethrower: {
    fire: { tones: [{ frequency: 110, endFrequency: 180, wave: 'sawtooth', level: 0.16, duration: 0.2 }], noise: { level: 0.3, duration: 0.2, filter: 'lowpass', frequency: 1450 } },
    flight: { loop: true, tones: [{ frequency: 92, endFrequency: 108, wave: 'sawtooth', level: 0.18, duration: 1 }], noise: { level: 0.32, duration: 1, filter: 'lowpass', frequency: 1700 } },
    impact: { tones: [{ frequency: 150, endFrequency: 70, wave: 'triangle', level: 0.18, duration: 0.18 }], noise: { level: 0.3, duration: 0.16, filter: 'highpass', frequency: 2800 } },
  },
  wings: {
    fire: { tones: [{ frequency: 520, endFrequency: 780, wave: 'triangle', level: 0.16, duration: 0.16 }], noise: { level: 0.08, duration: 0.14, filter: 'highpass', frequency: 2600 } },
    flight: { loop: true, tones: [{ frequency: 230, endFrequency: 255, wave: 'sawtooth', level: 0.14, duration: 1 }, { frequency: 460, endFrequency: 490, wave: 'triangle', level: 0.07, duration: 1 }], noise: { level: 0.1, duration: 1, filter: 'highpass', frequency: 3200 } },
    impact: { tones: [{ frequency: 310, endFrequency: 160, wave: 'triangle', level: 0.2, duration: 0.16 }] },
  },
};

const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>();

function getNoiseBuffer(context: AudioContext): AudioBuffer {
  const cached = noiseBuffers.get(context);
  if (cached) return cached;
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index++) samples[index] = viewRandom() * 2 - 1;
  noiseBuffers.set(context, buffer);
  return buffer;
}

function connectPart(
  context: AudioContext,
  destination: AudioNode,
  recipe: SoundRecipe,
  pitch: number,
  updateTail: (seconds: number) => void,
): AudioScheduledSourceNode[] {
  const sources: AudioScheduledSourceNode[] = [];
  const now = context.currentTime;
  for (const part of recipe.tones) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = now + (part.delay ?? 0);
    const duration = part.duration;
    oscillator.type = part.wave;
    oscillator.frequency.setValueAtTime(Math.max(1, part.frequency * pitch), start);
    if (!recipe.loop) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, part.endFrequency * pitch), start + duration);
    else oscillator.frequency.setTargetAtTime(Math.max(1, part.endFrequency * pitch), start, 0.4);
    if (part.filter) {
      const filter = context.createBiquadFilter();
      filter.type = part.filter.type;
      filter.frequency.value = part.filter.frequency;
      oscillator.connect(filter); filter.connect(gain);
      oscillator.onended = () => { oscillator.disconnect(); filter.disconnect(); gain.disconnect(); };
    } else {
      oscillator.connect(gain);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    }
    gain.connect(destination);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(part.level, start + Math.min(0.018, duration * 0.2));
    if (!recipe.loop) gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.start(start);
    if (!recipe.loop) oscillator.stop(start + duration + 0.005);
    sources.push(oscillator);
    updateTail((part.delay ?? 0) + duration);
  }
  if (recipe.noise) {
    const part = recipe.noise;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = getNoiseBuffer(context);
    source.loop = recipe.loop === true;
    source.playbackRate.value = pitch;
    filter.type = part.filter;
    filter.frequency.value = part.frequency;
    source.connect(filter); filter.connect(gain); gain.connect(destination);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(part.level, now + 0.02);
    if (!recipe.loop) gain.gain.exponentialRampToValueAtTime(0.0001, now + part.duration);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start(now);
    if (!recipe.loop) source.stop(now + part.duration + 0.005);
    sources.push(source);
    updateTail(part.duration);
  }
  return sources;
}

export function playWeaponRecipe(context: AudioContext, destination: AudioNode, recipe: SoundRecipe, pitch: number): number {
  let tail = 0;
  connectPart(context, destination, recipe, pitch, (duration) => { tail = Math.max(tail, duration); });
  return tail;
}

export interface WeaponFlightLoop {
  setSpatial(pan: number, attenuation: number): void;
  stop(): void;
}

export function createWeaponFlightLoop(
  context: AudioContext,
  destination: AudioNode,
  recipe: SoundRecipe,
  pitch: number,
): WeaponFlightLoop {
  const panner = context.createStereoPanner();
  const spatialGain = context.createGain();
  const sources = connectPart(context, panner, recipe, pitch, () => undefined);
  panner.connect(spatialGain); spatialGain.connect(destination);
  spatialGain.gain.value = 1;
  return {
    setSpatial(pan, attenuation) {
      panner.pan.value = pan;
      spatialGain.gain.value = attenuation;
    },
    stop() {
      for (const source of sources) {
        try { source.stop(); } catch { /* The loop may already have stopped. */ }
        source.disconnect();
      }
      panner.disconnect(); spatialGain.disconnect();
    },
  };
}