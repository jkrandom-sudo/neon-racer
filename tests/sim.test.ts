import { describe, expect, it } from 'vitest';
import { AI_X_LIMIT, PLAYER_X_LIMIT } from '../src/config';
import { CARS } from '../src/core/cars';
import { DIFFICULTIES } from '../src/core/difficulty';
import { Race } from '../src/core/race';
import { TRACKS, buildTrack } from '../src/core/tracks';
import { DT, idle } from './helpers';

function runFull(defIndex: number, difficultyIndex: number): Race {
  const race = new Race({
    track: buildTrack(TRACKS[defIndex]),
    car: CARS[0],
    difficulty: DIFFICULTIES[difficultyIndex],
    seed: 1,
    autopilot: true,
  });
  let steps = 0;
  while (!race.done && steps < 600 / DT) {
    race.step(DT, idle);
    steps++;
  }
  return race;
}

describe('full race simulation', () => {
  TRACKS.forEach((def, ti) => {
    DIFFICULTIES.forEach((difficulty, di) => {
      it(`${def.id} on ${difficulty.id}: everyone finishes three clean laps`, () => {
        const race = runFull(ti, di);
        expect(race.done).toBe(true);
        let bad = false;
        for (const c of race.state.cars) {
          if (!Number.isFinite(c.z + c.x + c.speed) || c.speed < 0) bad = true;
          if (Math.abs(c.x) > (c.isPlayer ? PLAYER_X_LIMIT : AI_X_LIMIT)) bad = true;
          if (!c.finished || c.lapTimes.length !== 3) bad = true;
        }
        expect(bad).toBe(false);
        const times = race.state.standings.map((id) => race.state.cars[id].finishTime);
        expect(times).toEqual([...times].sort((a, b) => a - b));
      });
    });
  });

  it('is winnable: the autopilot wins on easy and reaches the podium on hard', () => {
    expect(runFull(0, 0).position).toBe(1);
    expect(runFull(0, 2).position).toBeLessThanOrEqual(3);
  });
});
