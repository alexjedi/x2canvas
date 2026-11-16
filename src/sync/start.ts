import { Client, MessagesOf, TAIL, type ClientEvent } from "x2sdk/lib_x2cli/client";
import { openWriter, ReopenedError, type Writer } from "x2sdk/lib_x2cli/writer";
import { createId } from "../doc/create";
import { applyRemote, nodes, onCommit } from "../doc/store";
import { ROOT } from "../doc/types";
import { createPath, DisconnectedError } from "./path";
import { decodeChange, encodeChanges, type Change } from "./records";

type Status = "connecting" | "loading" | "live" | "offline" | "failed";

const STREAM_ROOT = "/public/canvas";
const FLUSH_DELAY = 400;

const session = createId();
const dirty = new Set<string>();
const pending = new Map<string, number>();

let client: Client | null = null;
let writer: Writer | null = null;
let reading = -1n;
let history = 0n;
let joining = false;
let applying = false;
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

function roomName(): string {
  return decodeURIComponent(location.hash.slice(1))
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
}

function publish(records: Uint8Array[]) {
  writer?.publish(records).catch((error) => (error instanceof ReopenedError ? publish(records) : fail(error)));
}

function flush() {
  window.clearTimeout(timer);
  timer = 0;
  if (status !== "live" || dirty.size === 0) return;
  const records = encodeChanges(session, dirty);
  for (const id of dirty) pending.set(id, (pending.get(id) ?? 0) + 1);
  dirty.clear();
  publish(records);
}

function settle(change: Change) {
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
  const set = change.set.filter((node) => !pending.has(node.id) && !dirty.has(node.id));
  const del = change.del.filter((id) => !pending.has(id) && !dirty.has(id));
  if (set.length === 0 && del.length === 0) return;
  applying = true;
  try {
    applyRemote(set, del);
  } finally {
    applying = false;
  }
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
  if (orphans.length === 0) return;
  applying = true;
  try {
    applyRemote([], orphans);
  } finally {
    applying = false;
  }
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
      if (change.client === session) settle(change);
      else apply(change);
    }
    if (status === "loading" && last + 1n >= history) goLive();
  } else if (event.kind === "opened" && event.reopen && event.sid === writer?.sid) {
    pending.clear();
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
  const room = roomName();
  if (client || !room) return;
  const path = `${STREAM_ROOT}/${room}`;
  const active = new Client({ gw: gatewayUrl(configured), hb: true });
  client = active;
  console.info(`[sync] connecting: ${path}`);
  active.on((event) => onEvent(active, path, event));
  onCommit((ids) => {
    if (applying) return;
    for (const id of ids) dirty.add(id);
    if (!timer) timer = window.setTimeout(flush, FLUSH_DELAY);
  });
  window.addEventListener("pagehide", flush);
  active.start();
}
