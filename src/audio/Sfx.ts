import { state } from '../config/matchConfig';

type Sound = 'fire' | 'explosion' | 'hit' | 'death' | 'footstep' | 'jump' | 'hover' | 'click' | 'turn' | 'round' | 'win';

class AudioEngine {
  private context: AudioContext | null = null;
  private music: 'menu' | 'game' = 'menu';
  private beat = 0;
  private timer: number | null = null;
  private previous: 'menu' | 'game' = 'menu';
  private transition = 0;

  constructor() {
    const unlock = (): void => {
      if (!this.context) this.context = new AudioContext();
      void this.context.resume();
      if (this.timer === null) this.timer = window.setInterval(() => this.note(), 350);
      window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock);
  }

  setMusic(music: 'menu' | 'game'): void { if (music !== this.music) { this.previous = this.music; this.music = music; this.transition = performance.now(); } }
  private tone(frequency: number, duration: number, volume: number, type: OscillatorType, end = frequency): void {
    const ctx = this.context; if (!ctx || ctx.state !== 'running' || volume <= 0) return;
    const oscillator = ctx.createOscillator(); const gain = ctx.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, ctx.currentTime); oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, end), ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.connect(gain); gain.connect(ctx.destination); oscillator.start(); oscillator.stop(ctx.currentTime + duration);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
  private note(): void {
    const patterns = { menu: [220, 277, 330, 277, 247, 294, 370, 294], game: [110, 165, 196, 165, 123, 185, 220, 185] };
    const index = this.beat++ % 8; const mix = Math.min(1, (performance.now() - this.transition) / 1000);
    const volume = 0.035 * state.settings.volume / 100 * state.settings.musicVolume / 100;
    const playVoices = (pattern: number[], level: number): void => {
      const note = pattern[index];
      this.tone(note / 2, 0.48, level * 0.45, 'triangle');
      this.tone(note, 0.28, level * 0.55, 'sine');
      this.tone(note * 1.5, 0.65, level * 0.22, 'sine');
    };
    playVoices(patterns[this.music], volume * mix);
    if (mix < 1) playVoices(patterns[this.previous], volume * (1 - mix));
  }
  play(sound: Sound, size = 48): void {
    const sounds: Record<Sound, [number, number, number, OscillatorType]> = {
      fire: [450, 110, 0.2, 'sawtooth'], explosion: [120, 35, 0.45, 'sawtooth'], hit: [420, 160, 0.1, 'square'], death: [320, 70, 0.22, 'sine'],
      footstep: [140, 90, 0.04, 'triangle'], jump: [180, 420, 0.15, 'sine'], hover: [500, 600, 0.05, 'sine'], click: [600, 300, 0.08, 'triangle'],
      turn: [350, 600, 0.2, 'sine'], round: [300, 750, 0.35, 'triangle'], win: [440, 880, 0.6, 'sine'],
    };
    const [start, end, duration, type] = sounds[sound];
    const sfxVolume = state.settings.volume / 100 * state.settings.sfxVolume / 100;
    const sizeScale = Math.min(1.8, Math.max(0.65, size / 48));
    if (sound === 'explosion') this.tone(88 * sizeScale, 0.32, 0.14 * sfxVolume * sizeScale, 'sine', 28 * sizeScale);
    else this.tone(start, duration, 0.09 * sfxVolume, type, end);
    if (sound === 'explosion' && this.context) {
      const ctx = this.context; const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
      const samples = buffer.getChannelData(0); for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
      const source = ctx.createBufferSource(); const gain = ctx.createGain(); source.buffer = buffer;
      source.playbackRate.value = sizeScale;
      gain.gain.value = 0.12 * sfxVolume * sizeScale;
      source.connect(gain); gain.connect(ctx.destination); source.start(); source.onended = () => { source.disconnect(); gain.disconnect(); };
    }
  }
}
export const sfx = new AudioEngine();