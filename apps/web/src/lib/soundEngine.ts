import { useSyncExternalStore } from 'react';
import type { AmbientTrack, ChimeSound } from '@yespomo/shared';

export interface AmbientTrackMeta {
  id: AmbientTrack;
  label: string;
  subtitle: string;
}

export const AMBIENT_TRACKS: AmbientTrackMeta[] = [
  { id: 'rain', label: '窗外微雨', subtitle: '细密柔和雨幕' },
  { id: 'brown', label: '书房暖噪', subtitle: '低频温润底噪' },
  { id: 'fire', label: '壁炉微响', subtitle: '柴火轻声噼啪' },
  { id: 'pink', label: '静谧粉噪', subtitle: '隔绝自习杂音' },
];

export interface AmbientSnapshot {
  isPlaying: boolean;
  volumes: Record<AmbientTrack, number>;
  activeCount: number;
}

const AMBIENT_STORAGE_KEY = 'yespomo-ambient-volumes';

function loadSavedVolumes(): Record<AmbientTrack, number> {
  const defaults: Record<AmbientTrack, number> = {
    rain: 0.45,
    brown: 0,
    fire: 0,
    pink: 0,
  };
  try {
    const raw = localStorage.getItem(AMBIENT_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<AmbientTrack, number>>;
    return {
      rain: clamp01(parsed.rain ?? defaults.rain),
      brown: clamp01(parsed.brown ?? defaults.brown),
      fire: clamp01(parsed.fire ?? defaults.fire),
      pink: clamp01(parsed.pink ?? defaults.pink),
    };
  } catch {
    return defaults;
  }
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => undefined);
  }
  return sharedAudioCtx;
}

export function playChime(sound: ChimeSound, volume = 0.72): void {
  if (sound === 'mute' || volume <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(clamp01(volume) * 0.45, now);
  master.connect(ctx.destination);

  if (sound === 'bowl') {
    // Warm resonant Tibetan singing bowl harmonics
    const partials = [
      { freq: 396, gain: 0.7, decay: 2.9 },
      { freq: 397.4, gain: 0.4, decay: 2.7 },
      { freq: 792, gain: 0.22, decay: 2.1 },
      { freq: 1188, gain: 0.1, decay: 1.5 },
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(p.gain, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + p.decay + 0.05);
    }
    return;
  }

  if (sound === 'wood') {
    // Crisp gentle bamboo/woodblock double chime
    const notes = [
      { t: 0, freq: 523.25 },
      { t: 0.22, freq: 659.25 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.t);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(n.freq * 1.15, now + n.t);
      filter.Q.setValueAtTime(3.2, now + n.t);
      g.gain.setValueAtTime(0.0001, now + n.t);
      g.gain.linearRampToValueAtTime(0.85, now + n.t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + 0.42);
      osc.connect(filter);
      filter.connect(g);
      g.connect(master);
      osc.start(now + n.t);
      osc.stop(now + n.t + 0.46);
    }
    return;
  }

  // 'piano': soft warm major 7th chord arpeggio
  const chord = [523.25, 659.25, 783.99, 987.77];
  chord.forEach((freq, idx) => {
    const start = now + idx * 0.14;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.42, start + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 1.55);
    osc.connect(filter);
    filter.connect(g);
    g.connect(master);
    osc.start(start);
    osc.stop(start + 1.6);
  });
}

function createNoiseBuffer(ctx: AudioContext, type: AmbientTrack): AudioBuffer {
  const durationSec = 5;
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * durationSec;
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    let lastBrown = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;

      if (type === 'brown') {
        lastBrown = (lastBrown + 0.02 * white) / 1.02;
        data[i] = lastBrown * 3.1;
      } else if (type === 'pink' || type === 'rain') {
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        let sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
        b6 = white * 0.115926;

        if (type === 'rain') {
          // Gentle rainfall droplet texture
          if (Math.random() < 0.00075) {
            sample += (Math.random() * 2 - 1) * 0.22;
          }
        }
        data[i] = sample;
      } else {
        // fire: warm low brown rumble + sparse gentle crackles
        lastBrown = (lastBrown + 0.024 * white) / 1.024;
        let sample = lastBrown * 2.6;
        if (Math.random() < 0.00055) {
          sample += (Math.random() * 2 - 1) * 0.45;
        }
        data[i] = sample;
      }
    }

    // Crossfade last 250ms into first 250ms for clickless seamless looping
    const fadeSamples = Math.floor(sampleRate * 0.25);
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      data[tailIdx] = data[tailIdx] * (1 - t) + data[i] * t;
    }
  }

  return buffer;
}

interface ActiveTrackNodes {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

class AmbientSoundManager {
  private isPlaying = false;
  private volumes: Record<AmbientTrack, number> = loadSavedVolumes();
  private nodes: Partial<Record<AmbientTrack, ActiveTrackNodes>> = {};
  private buffers: Partial<Record<AmbientTrack, AudioBuffer>> = {};
  private listeners = new Set<() => void>();
  private snapshot: AmbientSnapshot;

  constructor() {
    this.snapshot = this.buildSnapshot();
  }

  private buildSnapshot(): AmbientSnapshot {
    const activeCount = (Object.values(this.volumes) as number[]).filter((v) => v > 0.01).length;
    return {
      isPlaying: this.isPlaying,
      volumes: { ...this.volumes },
      activeCount,
    };
  }

  private emit() {
    this.snapshot = this.buildSnapshot();
    this.listeners.forEach((fn) => fn());
  }

  private persistVolumes() {
    try {
      localStorage.setItem(AMBIENT_STORAGE_KEY, JSON.stringify(this.volumes));
    } catch {
      // ignore
    }
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): AmbientSnapshot => this.snapshot;

  private ensureTrackPlaying(track: AmbientTrack) {
    const vol = this.volumes[track];
    if (vol <= 0.01) {
      this.stopTrackNode(track);
      return;
    }

    const ctx = getAudioContext();
    if (!ctx) return;

    const existing = this.nodes[track];
    if (existing) {
      existing.gain.gain.cancelScheduledValues(ctx.currentTime);
      existing.gain.gain.linearRampToValueAtTime(vol * 0.42, ctx.currentTime + 0.15);
      return;
    }

    if (!this.buffers[track]) {
      this.buffers[track] = createNoiseBuffer(ctx, track);
    }
    const source = ctx.createBufferSource();
    source.buffer = this.buffers[track]!;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    if (track === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1150;
      filter.Q.value = 0.55;
    } else if (track === 'brown') {
      filter.type = 'lowpass';
      filter.frequency.value = 340;
    } else if (track === 'fire') {
      filter.type = 'lowpass';
      filter.frequency.value = 620;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 1800;
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(vol * 0.42, ctx.currentTime + 0.4);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.nodes[track] = { source, gain };
  }

  private stopTrackNode(track: AmbientTrack) {
    const existing = this.nodes[track];
    if (!existing) return;
    delete this.nodes[track];
    const ctx = sharedAudioCtx;
    if (ctx) {
      const now = ctx.currentTime;
      existing.gain.gain.cancelScheduledValues(now);
      existing.gain.gain.setValueAtTime(Math.max(existing.gain.gain.value, 0.0001), now);
      existing.gain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
      window.setTimeout(() => {
        try {
          existing.source.stop();
          existing.source.disconnect();
        } catch {
          // ignore
        }
      }, 280);
    } else {
      try {
        existing.source.stop();
      } catch {
        // ignore
      }
    }
  }

  start() {
    const hasAny = (Object.values(this.volumes) as number[]).some((v) => v > 0.01);
    if (!hasAny) {
      this.volumes.rain = 0.45;
      this.persistVolumes();
    }
    this.isPlaying = true;
    (Object.keys(this.volumes) as AmbientTrack[]).forEach((t) => this.ensureTrackPlaying(t));
    this.emit();
  }

  stop() {
    this.isPlaying = false;
    (Object.keys(this.nodes) as AmbientTrack[]).forEach((t) => this.stopTrackNode(t));
    this.emit();
  }

  toggle() {
    if (this.isPlaying) {
      this.stop();
    } else {
      this.start();
    }
  }

  setVolume(track: AmbientTrack, value: number) {
    const next = clamp01(value);
    this.volumes[track] = next;
    this.persistVolumes();

    if (next > 0.01 && !this.isPlaying) {
      this.isPlaying = true;
    }

    if (this.isPlaying) {
      this.ensureTrackPlaying(track);
      const anyActive = (Object.values(this.volumes) as number[]).some((v) => v > 0.01);
      if (!anyActive) {
        this.isPlaying = false;
      }
    }
    this.emit();
  }
}

export const ambientSound = new AmbientSoundManager();

export function useAmbientSound(): AmbientSnapshot {
  return useSyncExternalStore(ambientSound.subscribe, ambientSound.getSnapshot);
}
