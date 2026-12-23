import { describe, expect, it } from 'vitest';
import { makeLoop, normalize, renderNotes } from '../src/audio/dsp';
import { buildSoundBank, type SoundId } from '../src/audio/soundBank';

const RATE = 22050;

function peak(buf: Float32Array): number {
  let max = 0;
  for (const v of buf) max = Math.max(max, Math.abs(v));
  return max;
}

describe('sound bank', () => {
  const bank = buildSoundBank(RATE);
  const ids = Object.keys(bank) as SoundId[];

  it('has every sound, finite and audible but not clipping', () => {
    expect(ids).toEqual(expect.arrayContaining(['engine', 'skid', 'nitro', 'music', 'beep', 'go', 'hit', 'boost', 'whoosh', 'lap', 'finish', 'move', 'select', 'back']));
    for (const id of ids) {
      for (const ch of bank[id].channels) {
        expect(ch.length).toBeGreaterThan(0);
        expect(ch.every((v) => Number.isFinite(v))).toBe(true);
        expect(peak(ch)).toBeGreaterThan(0.05);
        expect(peak(ch)).toBeLessThanOrEqual(1);
      }
    }
  });
  it('marks loops and one-shots correctly', () => {
    expect(bank.engine.loop).toBe(true);
    expect(bank.skid.loop).toBe(true);
    expect(bank.nitro.loop).toBe(true);
    expect(bank.music.loop).toBe(true);
    expect(bank.beep.loop).toBe(false);
    expect(bank.hit.loop).toBe(false);
  });
  it('makes an engine loop of exactly one second that joins without a click', () => {
    const e = bank.engine.channels[0];
    expect(e.length).toBe(RATE);
    expect(Math.abs(e[0] - e[e.length - 1])).toBeLessThan(0.2);
  });
  it('makes eight bars of stereo music at 110 bpm', () => {
    expect(bank.music.channels).toHaveLength(2);
    expect(bank.music.channels[0].length).toBe(Math.floor(8 * 4 * (60 / 110) * RATE));
    expect(bank.music.channels[0]).not.toBe(bank.music.channels[1]);
  });
  it('is deterministic', () => {
    expect(buildSoundBank(RATE).hit.channels[0][10]).toBe(bank.hit.channels[0][10]);
  });
});

describe('dsp', () => {
  it('renders a note at the right pitch and length', () => {
    const buf = renderNotes([{ t: 0, dur: 0.5, freq: 100, gain: 1, wave: 'sine' }], 1000, 0.5);
    expect(buf.length).toBe(500);
    expect(buf[25]).toBeCloseTo(Math.sin(2 * Math.PI * 100 * 0.025), 2);
    expect(buf[499]).toBeCloseTo(0, 5);
  });
  it('normalises to the requested peak', () => {
    expect(peak(normalize(new Float32Array([2, -4, 1]), 0.8))).toBeCloseTo(0.8, 6);
  });
  it('fades a loop so its end flows into its start', () => {
    const ramp = new Float32Array(100).map((_v, i) => i);
    const loop = makeLoop(ramp, 10);
    expect(loop.length).toBe(90);
    expect(loop[0]).toBeCloseTo(90, 6);
    expect(loop[9]).toBeCloseTo(9, 6);
    expect(loop[89]).toBe(89);
  });
});
