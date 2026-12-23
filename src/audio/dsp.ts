import { mulberry32 } from '../core/math';

export type Wave = 'sine' | 'saw' | 'square' | 'tri';

export interface Note {
  t: number; // start, seconds
  dur: number; // seconds
  freq: number;
  gain: number;
  wave: Wave;
}

const TAU = Math.PI * 2;

function sample(wave: Wave, phase: number): number {
  const p = phase - Math.floor(phase);
  switch (wave) {
    case 'sine':
      return Math.sin(TAU * p);
    case 'saw':
      return 2 * p - 1;
    case 'square':
      return p < 0.5 ? 1 : -1;
    case 'tri':
      return 1 - 4 * Math.abs(p - 0.5);
  }
}

/** Mix notes into a mono buffer with short attack and release envelopes. */
export function renderNotes(notes: Note[], sampleRate: number, seconds: number): Float32Array {
  const out = new Float32Array(Math.floor(seconds * sampleRate));
  const attackSamples = 0.004 * sampleRate;
  const releaseSamples = 0.03 * sampleRate;
  for (const n of notes) {
    const start = Math.floor(n.t * sampleRate);
    const count = Math.min(out.length - start, Math.floor(n.dur * sampleRate));
    let phase = 0;
    for (let i = 0; i < count; i++) {
      // Sample i sits at time i / sampleRate, so the phase is stepped after writing it.
      const env = Math.min(1, i / attackSamples) * Math.min(1, (count - 1 - i) / releaseSamples);
      out[start + i] += sample(n.wave, phase) * n.gain * Math.max(0, env);
      phase += n.freq / sampleRate;
    }
  }
  return out;
}

/** White noise with an exponential decay, for drums and hits. A long decay gives a steady hiss. */
export function renderNoise(sampleRate: number, seconds: number, seed: number, gain: number, decay: number): Float32Array {
  const rng = mulberry32(seed);
  const out = new Float32Array(Math.floor(seconds * sampleRate));
  for (let i = 0; i < out.length; i++) out[i] = (rng() * 2 - 1) * gain * Math.exp(-i / sampleRate / decay);
  return out;
}

export function mixInto(target: Float32Array, source: Float32Array, at = 0): void {
  const start = Math.floor(at);
  for (let i = 0; i < source.length && start + i < target.length; i++) target[start + i] += source[i];
}

/** One-pole low-pass filter. */
export function lowpass(buf: Float32Array, cutoffHz: number, sampleRate: number): Float32Array {
  const a = 1 - Math.exp((-TAU * cutoffHz) / sampleRate);
  const out = new Float32Array(buf.length);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += a * (buf[i] - y);
    out[i] = y;
  }
  return out;
}

export function highpass(buf: Float32Array, cutoffHz: number, sampleRate: number): Float32Array {
  const lp = lowpass(buf, cutoffHz, sampleRate);
  return buf.map((v, i) => v - lp[i]);
}

export function normalize(buf: Float32Array, peak = 0.9): Float32Array {
  let max = 0;
  for (const v of buf) max = Math.max(max, Math.abs(v));
  if (max > 0) for (let i = 0; i < buf.length; i++) buf[i] *= peak / max;
  return buf;
}

/** Make a buffer loop cleanly by fading the part after its end into its head. Returns a buffer `fade` samples shorter. */
export function makeLoop(buf: Float32Array, fade: number): Float32Array {
  const n = buf.length - fade;
  const out = buf.slice(0, n);
  // The first fade sample is the continuation of the tail, the last is the untouched head.
  const span = Math.max(1, fade - 1);
  for (let i = 0; i < fade; i++) {
    const w = i / span;
    out[i] = buf[i] * w + buf[n + i] * (1 - w);
  }
  return out;
}
