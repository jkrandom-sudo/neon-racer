const KEY = 'neon-racer.records.v1';
const BOARD_SIZE = 5;

export interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface BoardEntry {
  time: number; // seconds
  difficulty: number;
  date: string;
}

export interface TrackRecord {
  bestLap: number | null; // seconds
  bestRace: number | null; // seconds
  board: BoardEntry[]; // fastest race times, best first
}

export interface SubmitResult {
  newBestLap: boolean;
  newBestRace: boolean;
  rank: number | null; // place on the board, or null if it did not make the top five
}

const empty = (): TrackRecord => ({ bestLap: null, bestRace: null, board: [] });

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function sanitize(raw: unknown): Record<string, TrackRecord> {
  const out: Record<string, TrackRecord> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== 'object' || value === null) continue;
    const v = value as Partial<TrackRecord>;
    const board = Array.isArray(v.board)
      ? v.board
          .filter((e): e is BoardEntry => typeof e === 'object' && e !== null && num((e as BoardEntry).time))
          .map((e) => ({ time: e.time, difficulty: num(e.difficulty) ? e.difficulty : 0, date: String(e.date ?? '') }))
      : [];
    out[id] = { bestLap: num(v.bestLap) ? v.bestLap : null, bestRace: num(v.bestRace) ? v.bestRace : null, board };
  }
  return out;
}

export class Records {
  private readonly data: Record<string, TrackRecord>;

  constructor(private readonly storage: Storage | null) {
    this.data = this.load();
  }

  get(trackId: string): TrackRecord {
    return this.data[trackId] ?? empty();
  }

  submit(trackId: string, raceTime: number, bestLap: number, difficulty: number, date: string): SubmitResult {
    const rec = this.data[trackId] ?? (this.data[trackId] = empty());
    const newBestLap = bestLap > 0 && (rec.bestLap === null || bestLap < rec.bestLap);
    if (newBestLap) rec.bestLap = bestLap;
    const newBestRace = raceTime > 0 && (rec.bestRace === null || raceTime < rec.bestRace);
    if (newBestRace) rec.bestRace = raceTime;
    let rank: number | null = null;
    if (raceTime > 0) {
      const entry: BoardEntry = { time: raceTime, difficulty, date };
      rec.board.push(entry);
      rec.board.sort((a, b) => a.time - b.time);
      rank = rec.board.indexOf(entry) + 1;
      rec.board.length = Math.min(rec.board.length, BOARD_SIZE);
      if (rank > BOARD_SIZE) rank = null;
    }
    this.save();
    return { newBestLap, newBestRace, rank };
  }

  private load(): Record<string, TrackRecord> {
    try {
      const raw = this.storage?.getItem(KEY);
      return raw ? sanitize(JSON.parse(raw)) : {};
    } catch {
      return {};
    }
  }

  private save(): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Storage full or blocked: records stay in memory for this session.
    }
  }
}
