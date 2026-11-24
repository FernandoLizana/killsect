import { SPECIES_IDS, type SpeciesId } from '../game/species';

export const VOICE_EVENTS = ['turn_start', 'taunt', 'hit', 'kill', 'hurt', 'death', 'miss', 'victory'] as const;
export type VoiceEvent = typeof VOICE_EVENTS[number];

type VoiceOptions = {
  volume?: number;
  playbackRate?: number;
  filterType?: BiquadFilterType;
  filterFrequency?: number;
  destination?: AudioNode;
  onEnded?: () => void;
};

const clips = new Map<string, AudioBuffer[]>();
let preload: Promise<void> | null = null;

function key(species: SpeciesId, event: VoiceEvent): string { return `${species}:${event}`; }

async function loadTake(context: AudioContext, species: SpeciesId, event: VoiceEvent, take: number): Promise<AudioBuffer | null> {
  for (const extension of ['ogg', 'mp3', 'wav']) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 4000);
    let decodeTimeout: number | null = null;
    try {
      const response = await fetch(`/assets/voice/${species}/${event}_${take}.${extension}`, { signal: controller.signal });
      if (!response.ok || response.headers.get('content-type')?.toLowerCase().includes('text/html')) continue;
      const data = await response.arrayBuffer();
      const decoded = await Promise.race([
        context.decodeAudioData(data),
        new Promise<never>((_, reject) => { decodeTimeout = window.setTimeout(() => reject(new Error('Audio decode timed out')), 4000); }),
      ]);
      if (decoded.length > 0) return decoded;
    } catch {
      // Missing and invalid files are treated as empty takes.
    } finally {
      window.clearTimeout(timeout);
      if (decodeTimeout !== null) window.clearTimeout(decodeTimeout);
    }
  }
  return null;
}

async function loadEvent(context: AudioContext, species: SpeciesId, event: VoiceEvent): Promise<void> {
  const available: AudioBuffer[] = [];
  for (let take = 1; ; take++) {
    const clip = await loadTake(context, species, event, take);
    if (!clip) break;
    available.push(clip);
    clips.set(key(species, event), available);
  }
}

export function preloadVoiceClips(context: AudioContext): Promise<void> {
  if (preload) return preload;
  const tasks = SPECIES_IDS.flatMap((species) => VOICE_EVENTS.map((event) => ({ species, event })));
  let next = 0;
  const workers = Array.from({ length: Math.min(8, tasks.length) }, async () => {
    while (next < tasks.length) {
      const task = tasks[next++];
      try { await loadEvent(context, task.species, task.event); } catch { /* Keep loading other events. */ }
    }
  });
  preload = Promise.all(workers).then(() => undefined).catch(() => undefined);
  return preload;
}

export function hasVoiceClip(species: SpeciesId, event: VoiceEvent): boolean {
  return (clips.get(key(species, event))?.length ?? 0) > 0;
}

export function playVoiceClip(context: AudioContext, species: SpeciesId, event: VoiceEvent, options: VoiceOptions = {}): AudioBufferSourceNode | null {
  const available = clips.get(key(species, event));
  if (!available?.length || context.state !== 'running') return null;
  const clip = available[Math.floor(Math.random() * available.length)];
  try {
    const source = context.createBufferSource();
    const gain = context.createGain();
    const filter = options.filterType ? context.createBiquadFilter() : null;
    source.buffer = clip;
    source.playbackRate.value = options.playbackRate ?? 1;
    gain.gain.value = Math.max(0, options.volume ?? 1);
    if (filter) {
      filter.type = options.filterType!;
      filter.frequency.value = options.filterFrequency ?? 1800;
      source.connect(filter); filter.connect(gain);
    } else source.connect(gain);
    gain.connect(options.destination ?? context.destination);
    source.onended = () => {
      source.disconnect();
      filter?.disconnect();
      gain.disconnect();
      try { options.onEnded?.(); } catch { /* Audio cleanup must not interrupt the scene. */ }
    };
    source.start();
    return source;
  } catch {
    return null;
  }
}