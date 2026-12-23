import { describe, expect, it } from 'vitest';
import { Records, type Storage } from '../src/core/records';
import { MemoryStorage } from './helpers';

const empty = { bestLap: null, bestRace: null, board: [] };

describe('Records', () => {
  it('starts empty', () => {
    expect(new Records(new MemoryStorage()).get('sunset')).toEqual(empty);
  });
  it('keeps the best lap and race time per track', () => {
    const r = new Records(new MemoryStorage());
    expect(r.submit('sunset', 200, 62, 1, '2026-12-23')).toEqual({ newBestLap: true, newBestRace: true, rank: 1 });
    expect(r.submit('sunset', 210, 60, 1, '2026-12-23')).toEqual({ newBestLap: true, newBestRace: false, rank: 2 });
    expect(r.submit('sunset', 190, 65, 2, '2026-12-23')).toEqual({ newBestLap: false, newBestRace: true, rank: 1 });
    expect(r.get('sunset').bestLap).toBe(60);
    expect(r.get('sunset').bestRace).toBe(190);
    expect(r.get('sunset').board.map((e) => e.time)).toEqual([190, 200, 210]);
    expect(r.get('city')).toEqual(empty);
  });
  it('keeps only the five fastest results', () => {
    const r = new Records(new MemoryStorage());
    for (const t of [300, 290, 280, 270, 260, 250, 240]) r.submit('city', t, 60, 0, 'x');
    expect(r.get('city').board.map((e) => e.time)).toEqual([240, 250, 260, 270, 280]);
    expect(r.submit('city', 400, 60, 0, 'x').rank).toBeNull();
    expect(r.submit('city', 245, 60, 0, 'x').rank).toBe(2);
    expect(r.get('city').board).toHaveLength(5);
  });
  it('persists across instances', () => {
    const storage = new MemoryStorage();
    new Records(storage).submit('aurora', 123.4, 40, 2, '2026-12-23');
    const again = new Records(storage).get('aurora');
    expect(again.bestRace).toBe(123.4);
    expect(again.board).toEqual([{ time: 123.4, difficulty: 2, date: '2026-12-23' }]);
  });
  it('survives broken, blocked or missing storage', () => {
    const broken: Storage = {
      getItem: () => '{not json',
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const r = new Records(broken);
    expect(r.submit('sunset', 100, 30, 0, 'x').newBestRace).toBe(true);
    expect(r.get('sunset').bestRace).toBe(100);
    expect(new Records(null).get('sunset')).toEqual(empty);
    const junk = new MemoryStorage();
    junk.setItem('neon-racer.records.v1', JSON.stringify({ sunset: { bestLap: 'x', board: 'nope' } }));
    expect(new Records(junk).get('sunset')).toEqual(empty);
  });
});
