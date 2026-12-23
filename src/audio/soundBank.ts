import { highpass, lowpass, makeLoop, mixInto, normalize, renderNoise, renderNotes, type Note } from './dsp';

export type SoundId =
  | 'engine'
  | 'skid'
  | 'nitro'
  | 'music'
  | 'beep'
  | 'go'
  | 'hit'
  | 'boost'
  | 'whoosh'
  | 'lap'
  | 'finish'
  | 'move'
  | 'select'
  | 'back';

export interface SoundBank {
  channels: Float32Array[];
  loop: boolean;
}

const sine = (t: number, dur: number, freq: number, gain: number): Note => ({ t, dur, freq, gain, wave: 'sine' });
const square = (t: number, dur: number, freq: number, gain: number): Note => ({ t, dur, freq, gain, wave: 'square' });

export function buildSoundBank(sampleRate: number): Record<SoundId, SoundBank> {
  return {
    engine: { channels: [engine(sampleRate)], loop: true },
    skid: { channels: [skid(sampleRate)], loop: true },
    nitro: { channels: [nitro(sampleRate)], loop: true },
    music: { channels: music(sampleRate), loop: true },
    beep: { channels: [renderNotes([square(0, 0.12, 440, 0.5)], sampleRate, 0.14)], loop: false },
    go: { channels: [renderNotes([square(0, 0.45, 880, 0.5)], sampleRate, 0.48)], loop: false },
    hit: { channels: [hit(sampleRate)], loop: false },
    boost: { channels: [boost(sampleRate)], loop: false },
    whoosh: { channels: [normalize(highpass(renderNoise(sampleRate, 0.35, 5, 1, 0.12), 900, sampleRate), 0.6)], loop: false },
    lap: { channels: [renderNotes([sine(0, 0.1, 660, 0.4), sine(0.1, 0.18, 990, 0.4)], sampleRate, 0.3)], loop: false },
    finish: {
      channels: [renderNotes([523, 659, 784, 1047].map((freq, i) => square(i * 0.14, i === 3 ? 0.5 : 0.14, freq, 0.4)), sampleRate, 1.0)],
      loop: false,
    },
    move: { channels: [renderNotes([sine(0, 0.05, 660, 0.3)], sampleRate, 0.06)], loop: false },
    select: { channels: [renderNotes([sine(0, 0.06, 880, 0.3), sine(0.06, 0.1, 1320, 0.3)], sampleRate, 0.18)], loop: false },
    back: { channels: [renderNotes([sine(0, 0.06, 440, 0.3), sine(0.06, 0.1, 330, 0.3)], sampleRate, 0.18)], loop: false },
  };
}

/** One second of engine drone. Every partial is a whole number of hertz, so the loop is seamless. */
function engine(sampleRate: number): Float32Array {
  const out = new Float32Array(sampleRate);
  for (let i = 0; i < out.length; i++) {
    const t = i / sampleRate;
    let v = 0;
    for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * 80 * h * t) / Math.pow(h, 0.8);
    v += 0.6 * Math.sin(2 * Math.PI * 40 * t);
    out[i] = Math.tanh(v * 0.6 * (0.85 + 0.15 * Math.sin(2 * Math.PI * 20 * t)));
  }
  return normalize(out, 0.8);
}

function skid(sampleRate: number): Float32Array {
  const noise = renderNoise(sampleRate, 1.1, 11, 1, 1000);
  const band = highpass(lowpass(noise, 3200, sampleRate), 700, sampleRate);
  return normalize(makeLoop(band, Math.floor(sampleRate * 0.1)), 0.7);
}

function nitro(sampleRate: number): Float32Array {
  const hiss = lowpass(renderNoise(sampleRate, 1.1, 13, 1, 1000), 1500, sampleRate);
  for (let i = 0; i < hiss.length; i++) {
    const t = i / sampleRate;
    hiss[i] += 0.3 * Math.sin(2 * Math.PI * 55 * t) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 11 * t));
  }
  return normalize(makeLoop(hiss, Math.floor(sampleRate * 0.1)), 0.7);
}

function hit(sampleRate: number): Float32Array {
  const out = renderNoise(sampleRate, 0.3, 3, 0.8, 0.06);
  mixInto(out, renderNotes([sine(0, 0.2, 70, 0.9)], sampleRate, 0.3));
  return normalize(lowpass(out, 2500, sampleRate), 0.9);
}

function boost(sampleRate: number): Float32Array {
  const out = new Float32Array(Math.floor(sampleRate * 0.5));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sampleRate;
    phase += (180 + (900 * t) / 0.5) / sampleRate;
    out[i] = (2 * (phase - Math.floor(phase)) - 1) * 0.4 * (1 - t / 0.5);
  }
  mixInto(out, highpass(renderNoise(sampleRate, 0.5, 7, 0.5, 0.2), 600, sampleRate));
  return normalize(out, 0.8);
}

/** Eight bars at 110 bpm over A minor, F, C and G, two bars each. */
function music(sampleRate: number): Float32Array[] {
  const beat = 60 / 110;
  const bars = 8;
  const seconds = bars * 4 * beat;
  const length = Math.floor(seconds * sampleRate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const roots = [55.0, 43.65, 65.41, 49.0];
  const thirds = [1.189, 1.26, 1.26, 1.26]; // minor third on A minor, major on the rest
  const bass: Note[] = [];
  const arp: Note[] = [];
  const pad: Note[] = [];
  for (let bar = 0; bar < bars; bar++) {
    const root = roots[bar >> 1];
    const third = thirds[bar >> 1];
    const t0 = bar * 4 * beat;
    for (let e = 0; e < 8; e++) {
      bass.push({ t: t0 + (e * beat) / 2, dur: (beat / 2) * 0.9, freq: root * (e % 2 === 1 ? 2 : 1), gain: 0.5, wave: 'saw' });
    }
    const tones = [root * 4, root * 4 * 1.498, root * 8, root * 4 * third * 2];
    for (let s = 0; s < 16; s++) {
      arp.push({ t: t0 + (s * beat) / 4, dur: (beat / 4) * 0.8, freq: tones[s % 4], gain: 0.12, wave: 'square' });
    }
    if (bar % 2 === 0) {
      for (const mult of [4, 4 * third, 4 * 1.498]) pad.push({ t: t0, dur: 8 * beat * 0.98, freq: root * mult, gain: 0.05, wave: 'saw' });
    }
  }
  const bassBuf = lowpass(renderNotes(bass, sampleRate, seconds), 500, sampleRate);
  const arpBuf = renderNotes(arp, sampleRate, seconds);
  const padBuf = lowpass(renderNotes(pad, sampleRate, seconds), 1200, sampleRate);
  for (let bar = 0; bar < bars; bar++) {
    const t0 = bar * 4 * beat;
    for (let b = 0; b < 4; b++) {
      const kick = renderNotes([sine(0, 0.16, 48, 0.9)], sampleRate, 0.16);
      mixInto(left, kick, t0 + b * beat);
      mixInto(right, kick, t0 + b * beat);
      if (b % 2 === 1) {
        const snare = renderNoise(sampleRate, 0.14, 20 + bar * 4 + b, 0.45, 0.05);
        mixInto(left, snare, t0 + b * beat);
        mixInto(right, snare, t0 + b * beat);
      }
      const hat = highpass(renderNoise(sampleRate, 0.03, 40 + bar * 4 + b, 0.12, 0.01), 6000, sampleRate);
      mixInto(left, hat, t0 + b * beat);
      mixInto(right, hat, t0 + b * beat + beat / 2);
    }
  }
  const layers: [Float32Array, number, number][] = [
    [bassBuf, 0.9, 0.9],
    [arpBuf, 0.8, 0.45],
    [padBuf, 0.9, 1.0],
  ];
  let peak = 0;
  for (const [buf, gl, gr] of layers) {
    for (let i = 0; i < length; i++) {
      left[i] += buf[i] * gl;
      right[i] += buf[i] * gr;
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    }
  }
  const k = peak > 0 ? 0.8 / peak : 1;
  for (let i = 0; i < length; i++) {
    left[i] *= k;
    right[i] *= k;
  }
  return [left, right];
}
