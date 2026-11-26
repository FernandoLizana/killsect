import { state } from '../config/matchConfig';
import type { SpeciesId } from '../game/species';
import type { VoiceId } from '../profile/playerProfile';
import { playVoiceClip, preloadVoiceClips, type VoiceEvent } from './voiceClips';
import { createWeaponFlightLoop, playWeaponRecipe, weaponSoundSets, type WeaponFlightLoop, type WeaponSoundEvent, type WeaponSoundId } from './weaponSounds';
import { viewRandom } from '../fx/viewRandom';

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

interface FlightSlot { key: number; loop: WeaponFlightLoop; frame: number }
const WEAPON_IDS = new Set(Object.keys(weaponSoundSets));
const WEAPON_SOUND_EVENTS = new Set<WeaponSoundEvent>(['fire', 'flight', 'bounce', 'impact']);
const FLIGHT_KEYS: Record<WeaponSoundId, string> = Object.fromEntries(Object.keys(weaponSoundSets).map((id) => [id, `${id}:flight`])) as Record<WeaponSoundId, string>;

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
  private masterBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicDuck: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private voiceBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private replayMuted = false;
  private pageMuted = false;
  private ambienceKind: 'bosque' | 'agua' | 'viento' | null = null;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private ambienceFilter: BiquadFilterNode | null = null;
  private ambienceGain: GainNode | null = null;
  private weaponLoad: Promise<void> | null = null;
  private readonly weaponBuffers = new Map<string, AudioBuffer>();
  private readonly pendingWeaponBuffers = new Map<string, ArrayBuffer>();
  private readonly flightSlots: (FlightSlot | null)[] = [null, null, null];
  private flightFrame = 0;

  constructor() {
    const unlock = (): void => {
      try {
        if (!this.context) this.context = new AudioContext();
        void this.context.resume().catch(() => undefined);
        this.ensureBuses(this.context);
        this.applySettings();
        this.startAmbience();
        void this.decodePendingWeaponBuffers(this.context);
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
  applySettings(): void {
    this.pageMuted = typeof document !== 'undefined' && state.settings.muteWhenHidden && document.hidden;
    if (this.context) this.updateBusVolumes(this.context);
    if (this.pageMuted) { this.stopAllWeaponFlights(); this.stopVoices(); }
  }
  setPageMuted(muted: boolean): void {
    this.pageMuted = muted;
    if (this.context) this.updateBusVolumes(this.context);
    if (muted) { this.stopAllWeaponFlights(); this.stopVoices(); }
  }
  setAmbience(kind: 'bosque' | 'agua' | 'viento' | null): void {
    if (kind === this.ambienceKind && (kind === null || this.ambienceSource)) return;
    this.ambienceKind = kind;
    this.stopAmbience();
    if (kind) this.startAmbience();
  }
  setReplayMuted(muted: boolean): void {
    if (this.replayMuted === muted) return;
    this.replayMuted = muted;
    if (this.context) this.updateBusVolumes(this.context);
    if (muted) {
      this.stopAllWeaponFlights();
      this.stopVoices();
    }
  }

  async loadWeaponSoundOverrides(): Promise<void> {
    if (this.weaponLoad) return this.weaponLoad;
    this.weaponLoad = (async () => {
      try {
        const response = await fetch('/assets/sfx/manifest.json');
        if (response.status !== 200 || response.headers.get('content-type')?.toLowerCase().includes('text/html')) return;
        const manifest = await response.json() as { files?: unknown };
        if (!Array.isArray(manifest.files)) return;
        const filenames = new Set<string>();
        for (const entry of manifest.files) {
          if (typeof entry !== 'string') continue;
          const filename = entry.slice(entry.lastIndexOf('/') + 1);
          const match = /^([a-z_]+)-(fire|flight|bounce|impact)\.(ogg|mp3)$/i.exec(filename);
          if (!match || !WEAPON_IDS.has(match[1]!) || !WEAPON_SOUND_EVENTS.has(match[2] as WeaponSoundEvent)) continue;
          if (entry !== filename && entry !== `/assets/sfx/${filename}`) continue;
          filenames.add(filename);
        }
        await Promise.all([...filenames].map(async (filename) => {
          try {
            const audio = await fetch(`/assets/sfx/${filename}`);
            if (audio.status !== 200 || audio.type === 'opaque' || audio.headers.get('content-type')?.toLowerCase().includes('text/html')) return;
            const match = /^([a-z_]+)-(fire|flight|bounce|impact)\.(ogg|mp3)$/i.exec(filename);
            if (!match) return;
            const key = `${match[1]}:${match[2]}`;
            const data = await audio.arrayBuffer();
            this.pendingWeaponBuffers.set(key, data.slice(0));
            if (this.context) await this.decodeWeaponBuffer(this.context, key, data);
          } catch { /* Missing or undecodable sound files remain silent and use the procedural recipe. */ }
        }));
      } catch { /* The manifest is optional; procedural recipes remain available. */ }
    })();
    return this.weaponLoad;
  }

  private ensureBuses(context: AudioContext): void {
    if (!this.masterBus) { this.masterBus = context.createGain(); this.masterBus.connect(context.destination); }
    if (!this.musicBus) this.musicBus = context.createGain();
    if (!this.musicDuck) { this.musicDuck = context.createGain(); this.musicDuck.gain.value = 1; this.musicDuck.connect(this.masterBus); this.musicBus.connect(this.musicDuck); }
    if (!this.sfxBus) { this.sfxBus = context.createGain(); this.sfxBus.connect(this.masterBus); }
    if (!this.voiceBus) { this.voiceBus = context.createGain(); this.voiceBus.connect(this.masterBus); }
    if (!this.ambienceBus) { this.ambienceBus = context.createGain(); this.ambienceBus.connect(this.masterBus); }
  }

  private updateBusVolumes(context: AudioContext): void {
    this.ensureBuses(context);
    const now = context.currentTime;
    const master = this.replayMuted || this.pageMuted ? 0 : Math.max(0, state.settings.volume / 100);
    this.masterBus!.gain.setTargetAtTime(master, now, 0.015);
    this.musicBus!.gain.setTargetAtTime(Math.max(0, state.settings.musicVolume / 100), now, 0.015);
    this.sfxBus!.gain.setTargetAtTime(Math.max(0, state.settings.sfxVolume / 100), now, 0.015);
    this.voiceBus!.gain.setTargetAtTime(Math.max(0, state.settings.voiceVolume / 100), now, 0.015);
    this.ambienceBus!.gain.setTargetAtTime(Math.max(0, state.settings.ambientVolume / 100), now, 0.015);
  }

  private ensureSfxBus(context: AudioContext): number {
    this.ensureBuses(context);
    return this.replayMuted || this.pageMuted ? 0 : Math.max(0, state.settings.volume / 100 * state.settings.sfxVolume / 100);
  }

  private ensureVoiceBus(context: AudioContext): number {
    this.ensureBuses(context);
    return this.replayMuted || this.pageMuted ? 0 : Math.max(0, state.settings.volume / 100 * state.settings.voiceVolume / 100);
  }

  private startAmbience(): void {
    const context = this.context; const kind = this.ambienceKind;
    if (!context || !kind || this.ambienceSource) return;
    this.ensureBuses(context);
    try {
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
      const source = context.createBufferSource(); const filter = context.createBiquadFilter(); const gain = context.createGain();
      source.buffer = buffer; source.loop = true;
      filter.type = kind === 'bosque' ? 'bandpass' : 'lowpass';
      filter.frequency.value = kind === 'bosque' ? 1250 : kind === 'agua' ? 650 : 260;
      filter.Q.value = kind === 'bosque' ? 0.5 : 0.7;
      gain.gain.value = 0.035;
      source.connect(filter); filter.connect(gain); gain.connect(this.ambienceBus!); source.start();
      this.ambienceSource = source; this.ambienceFilter = filter; this.ambienceGain = gain;
    } catch {
      this.stopAmbience();
    }
  }

  private stopAmbience(): void {
    const source = this.ambienceSource;
    if (source) {
      source.onended = null;
      try { source.stop(); } catch { /* The ambient bed may already have stopped. */ }
      source.disconnect();
    }
    this.ambienceFilter?.disconnect(); this.ambienceGain?.disconnect();
    this.ambienceSource = null; this.ambienceFilter = null; this.ambienceGain = null;
  }

  private vibrate(intensity: number): void {
    if (!state.settings.vibration || typeof navigator === 'undefined') return;
    const duration = Math.round(55 + intensity * 90);
    try { navigator.vibrate?.(duration); } catch { /* Vibration is optional and may be denied. */ }
    try {
      for (const candidate of navigator.getGamepads?.() ?? []) {
        const pad = candidate as (Gamepad & { vibrationActuator?: { playEffect: (type: 'dual-rumble', effect: { duration: number; strongMagnitude: number; weakMagnitude: number }) => Promise<string> } }) | null;
        if (pad?.connected && pad.vibrationActuator) {
          void pad.vibrationActuator.playEffect('dual-rumble', { duration, strongMagnitude: intensity, weakMagnitude: intensity * 0.55 }).catch(() => undefined);
        }
      }
    } catch { /* Gamepad haptics are optional. */ }
  }

  private async decodePendingWeaponBuffers(context: AudioContext): Promise<void> {
    for (const [key, data] of this.pendingWeaponBuffers) await this.decodeWeaponBuffer(context, key, data);
  }

  private async decodeWeaponBuffer(context: AudioContext, key: string, data: ArrayBuffer): Promise<void> {
    try {
      const buffer = await context.decodeAudioData(data.slice(0));
      if (buffer.length > 0) {
        this.weaponBuffers.set(key, buffer);
        this.pendingWeaponBuffers.delete(key);
      }
    } catch { /* Undecodable overrides silently fall back to their procedural recipes. */ }
  }

  private tone(frequency: number, duration: number, volume: number, type: OscillatorType, end = frequency, music = false): void {
    const ctx = this.context; if (!ctx || ctx.state !== 'running' || volume <= 0) return;
    this.ensureBuses(ctx);
    const destination = music ? this.musicBus! : this.sfxBus!;
    if (!music && this.ensureSfxBus(ctx) <= 0) return;
    const oscillator = ctx.createOscillator(); const gain = ctx.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, ctx.currentTime); oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, end), ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.connect(gain); gain.connect(destination); oscillator.start(); oscillator.stop(ctx.currentTime + duration);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
  private note(): void {
    if (this.replayMuted || this.pageMuted) return;
    const patterns = { menu: [220, 277, 330, 277, 247, 294, 370, 294], game: [110, 165, 196, 165, 123, 185, 220, 185] };
    const index = this.beat++ % 8; const mix = Math.min(1, (performance.now() - this.transition) / 1000);
    const volume = 0.035;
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
    if (this.replayMuted || this.pageMuted) return;
    const ctx = this.context;
    if (!ctx || ctx.state !== 'running' || this.ensureSfxBus(ctx) <= 0) return;
    const sounds: Record<Sound, [number, number, number, OscillatorType]> = {
      fire: [450, 110, 0.2, 'sawtooth'], explosion: [120, 35, 0.45, 'sawtooth'], hit: [420, 160, 0.1, 'square'], death: [320, 70, 0.22, 'sine'],
      footstep: [140, 90, 0.04, 'triangle'], jump: [180, 420, 0.15, 'sine'], hover: [500, 600, 0.05, 'sine'], click: [600, 300, 0.08, 'triangle'],
      turn: [350, 600, 0.2, 'sine'], round: [300, 750, 0.35, 'triangle'], win: [440, 880, 0.6, 'sine'],
    };
    const [start, end, duration, type] = sounds[sound];
    if (sound === 'explosion' || sound === 'hit' || sound === 'death') this.vibrate(sound === 'explosion' ? 0.65 : 0.35);
    const sizeScale = Math.min(1.8, Math.max(0.65, size / 48));
    if (sound === 'explosion') this.tone(88 * sizeScale, 0.32, 0.14 * sizeScale, 'sine', 28 * sizeScale);
    else this.tone(start * pitch, duration, 0.09, type, end * pitch);
    if (sound === 'explosion' && this.context) {
      const ctx = this.context; const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
      const samples = buffer.getChannelData(0); for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
      const source = ctx.createBufferSource(); const gain = ctx.createGain(); source.buffer = buffer;
      source.playbackRate.value = sizeScale;
      gain.gain.value = 0.12 * sizeScale;
      source.connect(gain); gain.connect(this.sfxBus ?? ctx.destination); source.start(); source.onended = () => { source.disconnect(); gain.disconnect(); };
    }
  }

  playWeapon(id: string, event: WeaponSoundEvent, x: number, y: number, cameraX: number, cameraY: number, viewWidth: number): void {
    if (this.replayMuted) return;
    const context = this.context;
    if (!context || context.state !== 'running' || this.ensureSfxBus(context) <= 0) return;
    const soundId = (id === 'larva' ? 'egg_sac' : id) as WeaponSoundId;
    const set = weaponSoundSets[soundId];
    const recipe = set?.[event];
    const buffer = this.weaponBuffers.get(`${soundId}:${event}`);
    if (!recipe && !buffer) return;
    const { panner, spatialGain, attenuation } = this.createSpatialNodes(context, x, y, cameraX, cameraY, viewWidth);
    spatialGain.gain.value = attenuation;
    const pitch = 0.96 + viewRandom() * 0.08;
    if (buffer) {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = pitch;
      source.connect(panner);
      source.onended = () => { source.disconnect(); panner.disconnect(); spatialGain.disconnect(); };
      source.start();
      return;
    }
    const duration = playWeaponRecipe(context, panner, recipe!, pitch);
    window.setTimeout(() => { panner.disconnect(); spatialGain.disconnect(); }, duration * 1000 + 100);
  }

  beginWeaponFlightFrame(): void {
    this.flightFrame++;
    if (!this.replayMuted && this.context) this.ensureSfxBus(this.context);
  }

  updateWeaponFlight(key: number, id: string, x: number, y: number, cameraX: number, cameraY: number, viewWidth: number): void {
    if (this.replayMuted) return;
    const context = this.context;
    if (!context || context.state !== 'running' || this.ensureSfxBus(context) <= 0) return;
    const soundId = (id === 'larva' ? 'egg_sac' : id) as WeaponSoundId;
    const recipe = weaponSoundSets[soundId]?.flight;
    const buffer = this.weaponBuffers.get(FLIGHT_KEYS[soundId]);
    if (!recipe && !buffer) return;
    let slot: FlightSlot | null = null;
    let freeIndex = -1;
    for (let index = 0; index < this.flightSlots.length; index++) {
      const candidate = this.flightSlots[index];
      if (candidate?.key === key) { slot = candidate; break; }
      if (!candidate && freeIndex < 0) freeIndex = index;
    }
    if (!slot) {
      if (freeIndex < 0) return;
      const pitch = 0.96 + viewRandom() * 0.08;
      const loop = buffer
        ? this.createOverrideFlightLoop(context, buffer, pitch)
        : createWeaponFlightLoop(context, this.sfxBus ?? context.destination, recipe!, pitch);
      slot = { key, loop, frame: this.flightFrame };
      this.flightSlots[freeIndex] = slot;
    }
    slot.frame = this.flightFrame;
    const halfWidth = Math.max(1, viewWidth / 2);
    const pan = Math.max(-1, Math.min(1, (x - cameraX) / halfWidth));
    const attenuation = Math.max(0.12, 1 / (1 + Math.hypot(x - cameraX, y - cameraY) / Math.max(viewWidth * 0.75, 1)));
    slot.loop.setSpatial(pan, attenuation);
  }

  endWeaponFlightFrame(): void {
    for (let index = 0; index < this.flightSlots.length; index++) {
      const slot = this.flightSlots[index];
      if (slot && slot.frame !== this.flightFrame) {
        slot.loop.stop();
        this.flightSlots[index] = null;
      }
    }
  }

  stopWeaponFlight(key: number): void {
    for (let index = 0; index < this.flightSlots.length; index++) {
      const slot = this.flightSlots[index];
      if (slot?.key !== key) continue;
      slot.loop.stop();
      this.flightSlots[index] = null;
    }
  }

  stopAllWeaponFlights(): void {
    for (let index = 0; index < this.flightSlots.length; index++) {
      this.flightSlots[index]?.loop.stop();
      this.flightSlots[index] = null;
    }
  }

  hasActiveVoice(): boolean { return this.voiceSources.length > 0; }

  playBark(species: SpeciesId, voice: VoiceId): void {
    const context = this.context;
    if (this.replayMuted || this.pageMuted || this.hasActiveVoice() || !context || context.state !== 'running' || this.ensureVoiceBus(context) <= 0) return;
    this.playSynthVoice(context, species, 'hit', 0.55, 1, ++this.voiceGeneration, voice);
  }

  playVoice(species: SpeciesId, event: VoiceEvent, voice: VoiceId = 'chirp'): void {
    const ctx = this.context;
    const volume = ctx ? this.ensureVoiceBus(ctx) : 0;
    if (this.replayMuted || !ctx || ctx.state !== 'running' || volume <= 0) return;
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
      volume: 0.55,
      playbackRate,
      filterType: style.filter,
      filterFrequency: style.cutoff,
      destination: this.voiceBus ?? ctx.destination,
      onEnded: () => this.finishVoice(generation),
    });
    if (clip) {
      this.voiceSources = [clip]; this.voicePriority = priority;
      this.duckMusic((clip.buffer?.duration ?? 0.4) / playbackRate);
      return;
    }
    this.playSynthVoice(ctx, species, event, 0.55, priority, generation, voice);
  }

  private createSpatialNodes(context: AudioContext, x: number, y: number, cameraX: number, cameraY: number, viewWidth: number): { panner: StereoPannerNode; spatialGain: GainNode; attenuation: number } {
    const panner = context.createStereoPanner();
    const spatialGain = context.createGain();
    const pan = Math.max(-1, Math.min(1, (x - cameraX) / Math.max(1, viewWidth / 2)));
    const attenuation = Math.max(0.12, 1 / (1 + Math.hypot(x - cameraX, y - cameraY) / Math.max(viewWidth * 0.75, 1)));
    panner.pan.value = pan;
    panner.connect(spatialGain); spatialGain.connect(this.sfxBus ?? context.destination);
    return { panner, spatialGain, attenuation };
  }

  private createOverrideFlightLoop(context: AudioContext, buffer: AudioBuffer, pitch: number): WeaponFlightLoop {
    const source = context.createBufferSource();
    const panner = context.createStereoPanner();
    const spatialGain = context.createGain();
    source.buffer = buffer; source.loop = true; source.playbackRate.value = pitch;
    source.connect(panner); panner.connect(spatialGain); spatialGain.connect(this.sfxBus ?? context.destination);
    source.start();
    return {
      setSpatial(pan, attenuation) { panner.pan.value = pan; spatialGain.gain.value = attenuation; },
      stop() {
        source.onended = null;
        try { source.stop(); } catch { /* The loop may already have stopped. */ }
        source.disconnect(); panner.disconnect(); spatialGain.disconnect();
      },
    };
  }

  private stopVoices(): void {
    this.voiceGeneration++;
    for (const source of this.voiceSources) { try { source.stop(); } catch { /* It may already have ended. */ } }
    this.voiceSources = []; this.voicePriority = 0;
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
        oscillator.connect(filter); filter.connect(gain); gain.connect(this.voiceBus ?? ctx.destination);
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
    const ctx = this.context;
    if (!ctx || !this.musicDuck) return;
    const now = ctx.currentTime;
    this.musicDuck.gain.cancelScheduledValues(now);
    this.musicDuck.gain.setTargetAtTime(0.6, now, 0.03);
    this.musicDuck.gain.setTargetAtTime(1, now + Math.max(0, duration), 0.1);
  }

  private finishVoice(generation: number): void {
    if (generation !== this.voiceGeneration) return;
    this.voiceSources = []; this.voicePriority = 0;
  }
}
export const sfx = new AudioEngine();