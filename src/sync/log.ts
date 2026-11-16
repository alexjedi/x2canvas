export interface LogEntry {
  time: number;
  client: string;
  name: string;
  mark: string;
  payload: Uint8Array;
}

export const log: LogEntry[] = [];
export const stats = { version: 0, latency: 0, paused: false };

const listeners = new Set<() => void>();
let scheduled = false;

export function onLog(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function touchLog() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    stats.version++;
    listeners.forEach((fn) => fn());
  });
}
