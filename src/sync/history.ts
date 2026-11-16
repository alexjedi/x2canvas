import { nodes } from "../doc/store";
import type { SceneNode } from "../doc/types";
import { applyChange } from "./apply";
import { log, stats, touchLog, type LogEntry } from "./log";
import { decodeChange } from "./records";
import { publishMark, publishState, setPaused } from "./start";

export interface Version {
  count: number;
  time: number;
  names: string[];
  mark: string;
}

const IDLE_GAP = 30_000;
const MAX_SPAN = 300_000;
const PLAY_DURATION = 8000;
const PLAY_TICK = 33;

export const view = { count: 0, playing: false };

let playTimer = 0;

export function versions(): Version[] {
  const list: Version[] = [];
  let names = new Set<string>();
  let start = 0;
  let previous: LogEntry | null = null;
  const close = (count: number, entry: LogEntry) => {
    list.push({ count, time: entry.time, names: [...names], mark: entry.mark });
    names = new Set();
  };
  for (let index = 0; index < log.length; index++) {
    const entry = log[index];
    if (previous && !previous.mark && (entry.time - previous.time > IDLE_GAP || entry.time - start > MAX_SPAN)) close(index, previous);
    if (names.size === 0) start = entry.time;
    if (entry.name) names.add(entry.name);
    if (entry.mark) close(index + 1, entry);
    previous = entry;
  }
  if (previous && !previous.mark) close(log.length, previous);
  return list.reverse();
}

function replay(count: number): Map<string, SceneNode> {
  const state = new Map<string, SceneNode>();
  for (let index = 0; index < count && index < log.length; index++) {
    const change = decodeChange(log[index].payload);
    if (!change) continue;
    for (const node of change.set) state.set(node.id, node);
    for (const id of change.del) state.delete(id);
  }
  return state;
}

function show(state: Map<string, SceneNode>) {
  const removed: string[] = [];
  for (const id of nodes.keys()) if (!state.has(id)) removed.push(id);
  applyChange([...state.values()], removed);
}

function stopPlaying() {
  window.clearInterval(playTimer);
  playTimer = 0;
  view.playing = false;
}

export function preview(count: number) {
  stopPlaying();
  setPaused(true);
  view.count = count;
  show(replay(count));
  touchLog();
}

export function backToLatest() {
  stopPlaying();
  view.count = 0;
  show(replay(log.length));
  setPaused(false);
  touchLog();
}

export function restore() {
  if (!stats.paused || view.count === 0) return;
  stopPlaying();
  const state = replay(view.count);
  const removed: string[] = [];
  for (const id of replay(log.length).keys()) if (!state.has(id)) removed.push(id);
  show(state);
  view.count = 0;
  setPaused(false);
  publishState([...state.keys()], removed);
  touchLog();
}

export function play() {
  if (log.length < 2) return;
  stopPlaying();
  setPaused(true);
  view.playing = true;
  view.count = 1;
  show(replay(1));
  const step = Math.max(1, Math.ceil(log.length / (PLAY_DURATION / PLAY_TICK)));
  playTimer = window.setInterval(() => {
    const end = Math.min(log.length, view.count + step);
    for (let index = view.count; index < end; index++) {
      const change = decodeChange(log[index].payload);
      if (change) applyChange(change.set, change.del);
    }
    view.count = end;
    if (end >= log.length) stopPlaying();
    touchLog();
  }, PLAY_TICK);
  touchLog();
}

export function saveVersion(name: string) {
  const label = name.trim();
  if (label && !stats.paused) publishMark(label);
}
