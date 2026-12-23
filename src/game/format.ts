/** 83.456 -> "1:23.45" */
export function formatTime(seconds: number): string {
  const cs = Math.floor(seconds * 100);
  const m = Math.floor(cs / 6000);
  const s = Math.floor(cs / 100) % 60;
  return `${m}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}

/** Which of five gears the speed ratio is in. */
export function gearFor(ratio: number): number {
  return Math.min(5, Math.max(1, Math.floor(ratio * 5) + 1));
}
