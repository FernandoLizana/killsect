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

async function loadTake(context: AudioContext, path: string): Promise<AudioBuffer | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4000);
  let decodeTimeout: number | null = null;
  try {
    const response = await fetch(`/assets/voice/${path}`, { signal: controller.signal });
    if (!response.ok || response.headers.get('content-type')?.toLowerCase().includes('text/html')) return null;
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
  return null;
}

async function loadEvent(context: AudioContext, species: SpeciesId, event: VoiceEvent, files: string[]): Promise<void> {
  const available: AudioBuffer[] = [];
  for (const file of files) {
    const clip = await loadTake(context, file);
    if (clip) available.push(clip);
  }
  if (available.length) clips.set(key(species, event), available);
}

export function preloadVoiceClips(context: AudioContext): Promise<void> {
  if (preload) return preload;
  preload = (async () => {
    const response = await fetch('/assets/voice/manifest.json');
    if (!response.ok || response.headers.get('content-type')?.toLowerCase().includes('text/html')) return;
    const manifest: { files?: unknown } = await response.json();
    const files = Array.isArray(manifest.files) ? manifest.files.filter((file): file is string => typeof file === 'string') : [];
    const tasks = SPECIES_IDS.flatMap((species) => VOICE_EVENTS.map((event) => ({ species, event, files: files.filter((file) => new RegExp(`^${species}/${event}_[1-9][0-9]*\\.(ogg|mp3|wav)$`).test(file)) })));
    let next = 0;
    const workers = Array.from({ length: Math.min(8, tasks.length) }, async () => {
      while (next < tasks.length) {
        const task = tasks[next++];
        try { await loadEvent(context, task.species, task.event, task.files); } catch { /* Keep loading other events. */ }
      }
    });
    await Promise.all(workers);
  })().catch(() => undefined);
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