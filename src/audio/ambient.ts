import type { AmbientSoundId } from '../fx/biomes';
import { viewRandom } from '../fx/viewRandom';

type AmbientProfile = {
  filter: BiquadFilterType;
  frequency: number;
  q: number;
  volume: number;
  eventEvery: number;
  eventChance: number;
  eventFrequency: [number, number];
  eventDuration: [number, number];
  eventType: OscillatorType;
  eventVolume: number;
};

export type AmbientBed = {
  gain: GainNode;
  dispose(stopAt?: number): void;
};

const profiles: Record<AmbientSoundId, AmbientProfile> = {
  bosque: { filter: 'bandpass', frequency: 1250, q: 0.5, volume: 0.035, eventEvery: 1700, eventChance: 0.18, eventFrequency: [1800, 3200], eventDuration: [0.1, 0.28], eventType: 'sine', eventVolume: 0.12 },
  agua: { filter: 'lowpass', frequency: 650, q: 0.7, volume: 0.035, eventEvery: 2100, eventChance: 0.12, eventFrequency: [500, 1000], eventDuration: [0.18, 0.42], eventType: 'sine', eventVolume: 0.08 },
  viento: { filter: 'lowpass', frequency: 260, q: 0.7, volume: 0.035, eventEvery: 2600, eventChance: 0.1, eventFrequency: [120, 420], eventDuration: [0.2, 0.65], eventType: 'triangle', eventVolume: 0.08 },
  noche: { filter: 'bandpass', frequency: 2100, q: 0.8, volume: 0.026, eventEvery: 420, eventChance: 0.32, eventFrequency: [2400, 4100], eventDuration: [0.04, 0.12], eventType: 'sine', eventVolume: 0.18 },
  colmena: { filter: 'lowpass', frequency: 190, q: 0.7, volume: 0.028, eventEvery: 2400, eventChance: 0.14, eventFrequency: [80, 190], eventDuration: [0.25, 0.7], eventType: 'triangle', eventVolume: 0.13 },
  lava: { filter: 'lowpass', frequency: 145, q: 0.55, volume: 0.032, eventEvery: 780, eventChance: 0.22, eventFrequency: [90, 460], eventDuration: [0.04, 0.22], eventType: 'sawtooth', eventVolume: 0.13 },
  goteo: { filter: 'lowpass', frequency: 520, q: 0.65, volume: 0.026, eventEvery: 1050, eventChance: 0.2, eventFrequency: [480, 1150], eventDuration: [0.08, 0.22], eventType: 'sine', eventVolume: 0.16 },
  lluvia: { filter: 'lowpass', frequency: 920, q: 0.5, volume: 0.03, eventEvery: 1500, eventChance: 0.05, eventFrequency: [42, 75], eventDuration: [1.2, 2.8], eventType: 'triangle', eventVolume: 0.18 },
  hojas: { filter: 'bandpass', frequency: 720, q: 0.45, volume: 0.027, eventEvery: 1350, eventChance: 0.16, eventFrequency: [280, 1000], eventDuration: [0.18, 0.5], eventType: 'triangle', eventVolume: 0.1 },
  cristal: { filter: 'highpass', frequency: 1350, q: 0.6, volume: 0.022, eventEvery: 1450, eventChance: 0.19, eventFrequency: [520, 1600], eventDuration: [0.28, 0.8], eventType: 'sine', eventVolume: 0.12 },
};

function between(range: [number, number]): number {
  return range[0] + viewRandom() * (range[1] - range[0]);
}

export function createAmbientBed(context: AudioContext, destination: AudioNode, kind: AmbientSoundId, accent?: 'chimes' | 'wind' | 'metal'): AmbientBed {
  const profile = profiles[kind];
  const duration = 4;
  const buffer = context.createBuffer(1, context.sampleRate * duration, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index++) samples[index] = viewRandom() * 2 - 1;

  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  source.loop = true;
  filter.type = profile.filter;
  filter.frequency.value = profile.frequency;
  filter.Q.value = profile.q;
  const now = context.currentTime;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(profile.volume, now + 1.5);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  source.start(now);

  const sources = new Set<AudioScheduledSourceNode>([source]);
  const nodes = new Set<AudioNode>([source, filter, gain]);
  const removeOnEnd = (eventSource: AudioScheduledSourceNode, eventNodes: AudioNode[]): void => {
    eventSource.onended = () => {
      sources.delete(eventSource);
      eventSource.disconnect();
      eventNodes.forEach((node) => { nodes.delete(node); node.disconnect(); });
    };
  };
  const drone = kind === 'colmena' || kind === 'lava' ? context.createOscillator() : null;
  if (drone) {
    const droneGain = context.createGain();
    drone.type = kind === 'lava' ? 'sawtooth' : 'triangle';
    drone.frequency.value = kind === 'lava' ? 54 : 86;
    droneGain.gain.value = kind === 'lava' ? 0.045 : 0.12;
    drone.connect(droneGain);
    droneGain.connect(gain);
    nodes.add(drone); nodes.add(droneGain); sources.add(drone);
    removeOnEnd(drone, [droneGain]);
    drone.start(now);
  }

  const eventTimer = window.setInterval(() => {
    if (viewRandom() > profile.eventChance || context.state !== 'running') return;
    const oscillator = context.createOscillator();
    const eventGain = context.createGain();
    const frequency = between(profile.eventFrequency);
    const eventDuration = between(profile.eventDuration);
    const eventStart = context.currentTime;
    oscillator.type = profile.eventType;
    oscillator.frequency.setValueAtTime(frequency, eventStart);
    if (kind === 'cristal') oscillator.frequency.exponentialRampToValueAtTime(Math.max(100, frequency * 1.5), eventStart + eventDuration);
    if (kind === 'lava') oscillator.frequency.exponentialRampToValueAtTime(Math.max(40, frequency * 0.45), eventStart + eventDuration);
    eventGain.gain.setValueAtTime(0.0001, eventStart);
    eventGain.gain.linearRampToValueAtTime(profile.eventVolume, eventStart + Math.min(0.04, eventDuration / 3));
    eventGain.gain.exponentialRampToValueAtTime(0.0001, eventStart + eventDuration);
    oscillator.connect(eventGain);
    eventGain.connect(gain);
    sources.add(oscillator); nodes.add(oscillator); nodes.add(eventGain);
    removeOnEnd(oscillator, [eventGain]);
    oscillator.start(eventStart);
    oscillator.stop(eventStart + eventDuration);
    if (kind === 'goteo' && viewRandom() > 0.6) {
      const echo = context.createOscillator();
      const echoGain = context.createGain();
      echo.type = 'sine'; echo.frequency.value = frequency * 0.72;
      echoGain.gain.setValueAtTime(0.0001, eventStart + 0.22);
      echoGain.gain.linearRampToValueAtTime(profile.eventVolume * 0.36, eventStart + 0.28);
      echoGain.gain.exponentialRampToValueAtTime(0.0001, eventStart + 0.58);
      echo.connect(echoGain); echoGain.connect(gain);
      sources.add(echo); nodes.add(echo); nodes.add(echoGain);
      removeOnEnd(echo, [echoGain]);
      echo.start(eventStart + 0.22); echo.stop(eventStart + 0.58);
    }
  }, profile.eventEvery);

  const accentTimer = accent ? window.setInterval(() => {
    if (context.state !== 'running' || viewRandom() > 0.18) return;
    const oscillator = context.createOscillator();
    const accentGain = context.createGain();
    const start = context.currentTime;
    oscillator.type = accent === 'chimes' ? 'sine' : 'triangle';
    oscillator.frequency.value = accent === 'chimes' ? 700 + viewRandom() * 900 : accent === 'metal' ? 180 + viewRandom() * 160 : 90 + viewRandom() * 130;
    if (accent === 'metal') oscillator.frequency.exponentialRampToValueAtTime(82, start + 0.85);
    accentGain.gain.setValueAtTime(0.0001, start);
    accentGain.gain.linearRampToValueAtTime(accent === 'chimes' ? 0.09 : accent === 'metal' ? 0.045 : 0.06, start + 0.15);
    accentGain.gain.exponentialRampToValueAtTime(0.0001, start + (accent === 'metal' ? 1.2 : 1));
    oscillator.connect(accentGain); accentGain.connect(gain);
    sources.add(oscillator); nodes.add(oscillator); nodes.add(accentGain);
    removeOnEnd(oscillator, [accentGain]);
    oscillator.start(start); oscillator.stop(start + (accent === 'metal' ? 1.2 : 1));
  }, 2200) : null;

  let disposed = false;
  return {
    gain,
    dispose(stopAt = context.currentTime): void {
      if (!disposed) {
        disposed = true;
        window.clearInterval(eventTimer);
        if (accentTimer !== null) window.clearInterval(accentTimer);
      }
      for (const scheduled of sources) {
        scheduled.onended = null;
        try { scheduled.stop(stopAt); } catch { /* Sources may already have ended. */ }
      }
      window.setTimeout(() => nodes.forEach((node) => node.disconnect()), Math.max(0, (stopAt - context.currentTime) * 1000) + 30);
    },
  };
}