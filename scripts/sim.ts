import { CARS } from '../src/core/cars';
import { DIFFICULTIES } from '../src/core/difficulty';
import { Race } from '../src/core/race';
import { TRACKS, buildTrack } from '../src/core/tracks';
import type { InputState } from '../src/core/types';

const DT = 1 / 120;
const idle: InputState = { steer: 0, throttle: false, brake: false, drift: false, nitro: false };

for (const def of TRACKS) {
  const track = buildTrack(def);
  for (const difficulty of DIFFICULTIES) {
    const race = new Race({ track, car: CARS[0], difficulty, seed: 1, autopilot: true });
    let steps = 0;
    while (!race.done && steps < 600 / DT) {
      race.step(DT, idle);
      steps++;
    }
    console.log(`\n${def.id} / ${difficulty.id}  (${(track.length / 1000).toFixed(2)} km x ${track.laps})`);
    race.state.standings.forEach((id, i) => {
      const c = race.state.cars[id];
      console.log(`${i + 1}. ${c.name.padEnd(6)} ${c.finishTime.toFixed(2)}s   best lap ${Math.min(...c.lapTimes).toFixed(2)}s`);
    });
  }
}
