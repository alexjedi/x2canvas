import { Client, MessagesOf, TAIL, type ClientEvent } from "x2sdk/lib_x2cli/client";
import { openWriter, ReopenedError, type Writer } from "x2sdk/lib_x2cli/writer";
import { roomId } from "../doc/room";
import { nodes, onCommit } from "../doc/store";
import { ROOT } from "../doc/types";
import { applyChange, isApplying, session } from "./apply";
import { startAssets } from "./assets";
import { identity } from "./identity";
import { log, stats, touchLog } from "./log";
import { createPath, DisconnectedError } from "./path";
import { startPresence } from "./presence";
import { decodeChange, encodeChanges, encodeMark, type Change } from "./records";

type Status = "connecting" | "loading" | "live" | "offline" | "failed";

const STREAM_ROOT = "/public/canvas";
const FLUSH_DELAY = 400;

const author = { client: session, name: identity.name };
const dirty = new Set<string>();
const sentAt: number[] = [];
const pending = new Map<string, number>();

let client: Client | null = null;
let writer: Writer | null = null;
let reading = -1n;
let history = 0n;
let joining = false;
let timer = 0;
let status: Status = "connecting";

function setStatus(next: Status, detail = "") {
  if (status === "failed" || status === next) return;
  status = next;
  console.info(`[sync] ${next}${detail ? `: ${detail}` : ""}`);
}

function fail(reason: unknown) {
  setStatus("failed", String(reason));
  window.clearTimeout(timer);
  client?.leave();
}

function gatewayUrl(configured: string): string {
  if (configured.includes("://")) return configured;
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/.well-known/x2`;
}

function publish(records: Uint8Array[]) {
  const now = performance.now();
  for (let index = 0; index < records.length; index++) sentAt.push(now);
  writer?.publish(records).catch((error) => (error instanceof ReopenedError ? publish(records) : fail(error)));
}

function flush() {
  window.clearTimeout(timer);
  timer = 0;
  if (status !== "live" || stats.paused || dirty.size === 0) return;
  const records = encodeChanges(author, dirty);
  for (const id of dirty) pending.set(id, (pending.get(id) ?? 0) + 1);
  dirty.clear();
  publish(records);
}

export function setPaused(paused: boolean) {
  if (stats.paused === paused) return;
  if (paused) flush();
  else dirty.clear();
  stats.paused = paused;
}

export function publishState(ids: readonly string[], removed: readonly string[]) {
  if (status !== "live") return;
  const records = encodeChanges(author, ids, removed);
  for (const id of ids) pending.set(id, (pending.get(id) ?? 0) + 1);
  for (const id of removed) pending.set(id, (pending.get(id) ?? 0) + 1);
  publish(records);
}

export function publishMark(mark: string) {
  if (status === "live") publish([encodeMark(author, mark)]);
}

function settle(change: Change) {
  const sent = sentAt.shift();
  if (sent !== undefined) stats.latency = Math.round(performance.now() - sent);
  for (const node of change.set) release(node.id);
  for (const id of change.del) release(id);
}

function release(id: string) {
  const count = pending.get(id);
  if (!count) return;
  if (count > 1) pending.set(id, count - 1);
  else pending.delete(id);
}

function apply(change: Change) {
  if (stats.paused) return;
  const set = change.set.filter((node) => !pending.has(node.id) && !dirty.has(node.id));
  const del = change.del.filter((id) => !pending.has(id) && !dirty.has(id));
  applyChange(set, del);
}

function pruneUnreachable() {
  const reachable = new Set<string>();
  const stack = [ROOT];
  while (stack.length > 0) {
    const id = stack.pop()!;
    const node = nodes.get(id);
    if (!node || reachable.has(id)) continue;
    reachable.add(id);
    for (const child of node.children) stack.push(child);
  }
  const orphans: string[] = [];
  for (const id of nodes.keys()) if (!reachable.has(id)) orphans.push(id);
  applyChange([], orphans);
}

function goLive() {
  if (history === 0n) for (const id of nodes.keys()) dirty.add(id);
  else pruneUnreachable();
  setStatus("live");
  flush();
}

async function join(active: Client, path: string) {
  await createPath(active, path);
  writer = await openWriter(active, path, "lane");
  history = writer.next;
  const request = active.read(writer.sid, 0n, TAIL);
  if (typeof request !== "bigint") throw new Error(`read refused, why ${request.why}`);
  reading = request;
  if (history === 0n) goLive();
  else setStatus("loading", `${history} records`);
}

function onEvent(active: Client, path: string, event: ClientEvent) {
  if (event.kind === "authok" && !joining && !writer) {
    joining = true;
    join(active, path).catch((error) => {
      if (error instanceof DisconnectedError) joining = false;
      else fail(error);
    });
  } else if (event.kind === "records" && event.rid === reading && writer) {
    let last = -1n;
    for (const message of MessagesOf(event, writer.sid)) {
      last = message.pos;
      const change = decodeChange(message.payload);
      if (!change) continue;
      log.push({ time: Number(message.carrier.seq_time_ns / 1_000_000n), client: change.client, name: change.name, mark: change.mark, payload: message.payload.slice() });
      if (change.client === session) settle(change);
      else apply(change);
    }
    touchLog();
    if (status === "loading" && last + 1n >= history) goLive();
  } else if (event.kind === "opened" && event.reopen && event.sid === writer?.sid) {
    pending.clear();
    sentAt.length = 0;
    if (status === "offline") setStatus("live");
    flush();
  } else if (event.kind === "disconnected" && status === "live") {
    setStatus("offline", event.error);
  } else if (event.kind === "fetchend" && event.rid === reading) {
    fail(`read ended: ${event.text}`);
  } else if (event.kind === "gwerror" && event.rid !== null && event.rid === reading) {
    fail(`read refused: ${event.text}`);
  } else if (event.kind === "unreachable") {
    console.info(`[sync] gateway unreachable: ${event.error}`);
  } else if (event.kind === "ended") {
    fail(`client ended, reason ${event.reason}`);
  }
}

export function startSync(configured: string) {
  if (client || !roomId) return;
  const path = `${STREAM_ROOT}/${roomId}/doc`;
  const active = new Client({ gw: gatewayUrl(configured), hb: true });
  client = active;
  console.info(`[sync] connecting: ${path}`);
  active.on((event) => onEvent(active, path, event));
  startPresence(active, `${STREAM_ROOT}/${roomId}/cursors`);
  startAssets(active, `${STREAM_ROOT}/${roomId}/assets`);
  onCommit((ids) => {
    if (isApplying() || stats.paused) return;
    for (const id of ids) dirty.add(id);
    if (!timer) timer = window.setTimeout(flush, FLUSH_DELAY);
  });
  window.addEventListener("pagehide", flush);
  active.start();
}
