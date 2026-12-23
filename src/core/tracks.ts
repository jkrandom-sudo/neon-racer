import { TrackBuilder, type TrackDef } from './track';
import type { Track } from './types';

const K = (radius: number): number => 1 / radius;

export const TRACKS: TrackDef[] = [
  {
    id: 'sunset',
    laps: 3,
    build: (b) => {
      b.straight(40)
        .curve(30, K(160))
        .hill(30, 6)
        .curve(40, -K(140))
        .sCurve(25, K(130))
        .hill(30, -6)
        .close();
    },
  },
  {
    id: 'city',
    laps: 3,
    build: (b) => {
      b.straight(25)
        .curve(25, K(70))
        .sCurve(20, K(64))
        .hill(25, 12)
        .curve(30, -K(64))
        .rollers(8, 3, 2) // 3 m on top of the 12 m hill: peak 15 m, the city's documented relief
        .curve(18, K(64)) // the tightest bend the city allows (radius 64 m)
        .sCurve(18, -K(64))
        .hill(25, -12)
        .close();
    },
  },
  {
    id: 'aurora',
    laps: 3,
    build: (b) => {
      b.straight(20)
        .hill(25, 18)
        .hairpin(1)
        .hill(20, -10)
        .sCurve(16, K(40))
        .curve(30, -K(45))
        .rollers(10, 6, 2) // on the lower shelf, so the rollers stay under the 30 m summit
        .hill(25, 22)
        .hairpin(-1)
        .curve(25, K(50))
        .hill(25, -30)
        .close();
    },
  },
];

export function buildTrack(def: TrackDef): Track {
  const builder = new TrackBuilder(def.id, 1000 + TRACKS.indexOf(def));
  def.build(builder);
  return builder.build(def.laps);
}
