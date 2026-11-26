import { state } from '../config/matchConfig';
import type { SpeciesId } from '../game/species';
import type { VoiceId } from '../profile/playerProfile';
import { playVoiceClip, preloadVoiceClips, type VoiceEvent } from './voiceClips';

type Sound = 'fire' | 'explosion' | 'hit' | 'death' | 'footstep' | 'jump' | 'hover' | 'click' | 'turn' | 'round' | 'win';

const voicePriority: Record<VoiceEvent, number> = {
  turn_start: 1, taunt: 1, hit: 2, miss: 2, hurt: 3, kill: 4, death: 5, victory: 6,
};

const voicePitch: Record<SpeciesId, number> = {
  ladybug: 190, ant: 145, bee: 285, wasp: 250, butterfly: 220, moth: 165, beetle: 125, cockroach: 115,
  grasshopper: 205, cricket: 230, mantis: 155, dragonfly: 270, fly: 310, mosquito: 335, earwig: 175,
};

const profileVoices: Record<VoiceId, { pitch: number; wave: OscillatorType; filter: BiquadFilterType; cutoff: number }> = {
  chirp: { pitch: 1.12, wave: 'triangle', filter: 'bandpass', cutoff: 2100 },
  buzz: { pitch: 0.88, wave: 'sawtooth', filter: 'lowpass', cutoff: 1200 },
  croak: { pitch: 0.72, wave: 'square', filter: 'lowpass', cutoff: 760 },
  bell: { pitch: 1.28, wave: 'sine', filter: 'highpass', cutoff: 1650 },
};

class AudioEngine {
  private context: AudioContext | null = null;
  private music: 'menu' | 'game' = 'menu';
  private beat = 0;
  private timer: number | null = null;
  private previous: 'menu' | 'game' = 'menu';
  private transition = 0;
  private voiceSources: AudioScheduledSourceNode[] = [];
  private voicePriority = 0;
  private voiceGeneration = 0;
  private musicBus: GainNode | null = null;

  constructor() {
    const unlock = (): void => {
      try {
        if (!this.context) this.context = new AudioContext();
        void this.context.resume().catch(() => undefined);
        if (!this.musicBus) { this.musicBus = this.context.createGain(); this.musicBus.connect(this.context.destination); }
        void preloadVoiceClips(this.context);
        if (this.timer === null) this.timer = window.setInterval(() => this.note(), 350);
        window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock);
      } catch {
        // Audio support can be unavailable without affecting the game.
      }
    };
    window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock);
  }

  setMusic(music: 'menu' | 'game'): void { if (music !== this.music) { this.previous = this.music; this.music = music; this.transition = performance.now(); } }
  private tone(frequency: number, duration: number, volume: number, type: OscillatorType, end = frequency, music = false): void {
    const ctx = this.context; if (!ctx || ctx.state !== 'running' || volume <= 0) return;
    const oscillator = ctx.createOscillator(); const gain = ctx.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, ctx.currentTime); oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, end), ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.connect(gain); gain.connect(music ? this.musicBus ?? ctx.destination : ctx.destination); oscillator.start(); oscillator.stop(ctx.currentTime + duration);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
  private note(): void {
    const patterns = { menu: [220, 277, 330, 277, 247, 294, 370, 294], game: [110, 165, 196, 165, 123, 185, 220, 185] };
    const index = this.beat++ % 8; const mix = Math.min(1, (performance.now() - this.transition) / 1000);
    const volume = 0.035 * state.settings.volume / 100 * state.settings.musicVolume / 100;
    const playVoices = (pattern: number[], level: number): void => {
      const note = pattern[index];
      this.tone(note / 2, 0.48, level * 0.45, 'triangle', note / 2, true);
      this.tone(note, 0.28, level * 0.55, 'sine', note, true);
      this.tone(note * 1.5, 0.65, level * 0.22, 'sine', note * 1.5, true);
    };
    playVoices(patterns[this.music], volume * mix);
    if (mix < 1) playVoices(patterns[this.previous], volume * (1 - mix));
  }
  play(sound: Sound, size = 48, pitch = 1): void {
    const sounds: Record<Sound, [number, number, number, OscillatorType]> = {
      fire: [450, 110, 0.2, 'sawtooth'], explosion: [120, 35, 0.45, 'sawtooth'], hit: [420, 160, 0.1, 'square'], death: [320, 70, 0.22, 'sine'],
      footstep: [140, 90, 0.04, 'triangle'], jump: [180, 420, 0.15, 'sine'], hover: [500, 600, 0.05, 'sine'], click: [600, 300, 0.08, 'triangle'],
      turn: [350, 600, 0.2, 'sine'], round: [300, 750, 0.35, 'triangle'], win: [440, 880, 0.6, 'sine'],
    };
    const [start, end, duration, type] = sounds[sound];
    const sfxVolume = state.settings.volume / 100 * state.settings.sfxVolume / 100;
    const sizeScale = Math.min(1.8, Math.max(0.65, size / 48));
    if (sound === 'explosion') this.tone(88 * sizeScale, 0.32, 0.14 * sfxVolume * sizeScale, 'sine', 28 * sizeScale);
    else this.tone(start * pitch, duration, 0.09 * sfxVolume, type, end * pitch);
    if (sound === 'explosion' && this.context) {
      const ctx = this.context; const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
      const samples = buffer.getChannelData(0); for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
      const source = ctx.createBufferSource(); const gain = ctx.createGain(); source.buffer = buffer;
      source.playbackRate.value = sizeScale;
      gain.gain.value = 0.12 * sfxVolume * sizeScale;
      source.connect(gain); gain.connect(ctx.destination); source.start(); source.onended = () => { source.disconnect(); gain.disconnect(); };
    }
  }

  playVoice(species: SpeciesId, event: VoiceEvent, voice: VoiceId = 'chirp'): void {
    const ctx = this.context;
    const volume = state.settings.volume / 100 * state.settings.sfxVolume / 100;
    if (!ctx || ctx.state !== 'running' || volume <= 0) return;
    const priority = voicePriority[event];
    if (this.voiceSources.length && priority <= this.voicePriority) return;
    if (this.voiceSources.length) {
      this.voiceGeneration++;
      for (const source of this.voiceSources) { try { source.stop(); } catch { /* It may already have ended. */ } }
      this.voiceSources = []; this.voicePriority = 0;
    }
    const generation = ++this.voiceGeneration;
    const style = profileVoices[voice];
    const playbackRate = style.pitch * (0.97 + Math.random() * 0.06);
    const clip = playVoiceClip(ctx, species, event, {
      volume: 0.55 * volume,
      playbackRate,
      filterType: style.filter,
      filterFrequency: style.cutoff,
      onEnded: () => this.finishVoice(generation),
    });
    if (clip) {
      this.voiceSources = [clip]; this.voicePriority = priority;
      this.duckMusic((clip.buffer?.duration ?? 0.4) / playbackRate);
      return;
    }
    this.playSynthVoice(ctx, species, event, volume, priority, generation, voice);
  }

  private playSynthVoice(ctx: AudioContext, species: SpeciesId, event: VoiceEvent, volume: number, priority: number, generation: number, voice: VoiceId): void {
    const contours: Record<VoiceEvent, number[]> = {
      turn_start: [1, 1.3, 1.12], taunt: [0.82, 1.28, 0.76], hit: [1.18, 0.82], kill: [0.92, 1.3, 1.48],
      hurt: [1.2, 0.78], death: [1, 0.72, 0.52], miss: [1, 0.94, 0.8], victory: [1, 1.24, 1.52],
    };
    const notes = contours[event];
    const duration = event === 'victory' ? 0.12 : 0.09;
    const spacing = duration + 0.025;
    const start = ctx.currentTime + 0.01;
    const style = profileVoices[voice];
    let remaining = 0;
    const sources: OscillatorNode[] = [];
    notes.forEach((ratio, index) => {
      try {
        const oscillator = ctx.createOscillator(); const gain = ctx.createGain();
        const noteStart = start + index * spacing;
        const pitch = voicePitch[species] * style.pitch * ratio * (0.97 + Math.random() * 0.06);
        const filter = ctx.createBiquadFilter();
        filter.type = style.filter; filter.frequency.value = style.cutoff;
        oscillator.type = style.wave;
        oscillator.frequency.setValueAtTime(pitch, noteStart);
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, pitch * (index === 1 ? 0.82 : 1.12)), noteStart + duration);
        gain.gain.setValueAtTime(0.0001, noteStart);
        gain.gain.linearRampToValueAtTime(0.1 * volume, noteStart + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + duration);
        oscillator.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
        oscillator.onended = () => {
          oscillator.disconnect(); filter.disconnect(); gain.disconnect();
          remaining--;
          if (remaining === 0) this.finishVoice(generation);
        };
        oscillator.start(noteStart); oscillator.stop(noteStart + duration + 0.005);
        sources.push(oscillator); remaining++;
      } catch {
        // A failed synthesized note must not interrupt the match.
      }
    });
    if (!sources.length) { this.finishVoice(generation); return; }
    this.voiceSources = sources; this.voicePriority = priority;
    this.duckMusic(notes.length * spacing - 0.025);
  }

  private duckMusic(duration: number): void {
    const ctx = this.context; const bus = this.musicBus;
    if (!ctx || !bus) return;
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(0.6, now, 0.03);
    bus.gain.setTargetAtTime(1, now + Math.max(0, duration), 0.1);
  }

  private finishVoice(generation: number): void {
    if (generation !== this.voiceGeneration) return;
    this.voiceSources = []; this.voicePriority = 0;
  }
}
export const sfx = new AudioEngine();