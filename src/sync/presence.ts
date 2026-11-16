import { MessagesOf, RawRecord, RawText, TAIL, type Client, type ClientEvent } from "x2sdk/lib_x2cli/client";
import { openWriter, type Writer } from "x2sdk/lib_x2cli/writer";
import { normalizeNode } from "../doc/create";
import { nodes, onCommit, openIds } from "../doc/store";
import type { SceneNode } from "../doc/types";
import { editor, toWorld } from "../editor/state";
import { applyChange, isApplying, session } from "./apply";
import { identity } from "./identity";
import { createPath, DisconnectedError } from "./path";

export interface Peer {
  id: string;
  name: string;
  color: string;
  page: string;
  x: number;
  y: number;
  visible: boolean;
  selection: string[];
  seen: number;
}

interface Beat {
  c: string;
  n: string;
  k: string;
  p: string;
  x: number;
  y: number;
  v: number;
  s: string[];
  set?: SceneNode[];
  del?: string[];
}

const SEND_INTERVAL = 70;
const HEARTBEAT = 4000;
const PEER_TIMEOUT = 10_000;
const LIVE_BUDGET = 32_000;

export const peers = new Map<string, Peer>();
export const roster = { version: 0 };

const rosterListeners = new Set<() => void>();
const moveListeners = new Set<() => void>();
const pointer = { x: 0, y: 0, visible: false };
const live = new Map<string, number>();

let writer: Writer | null = null;
let reading = -1n;
let joining = false;
let changed = false;
let sentAt = 0;
let sentSelection: readonly string[] = editor.selection;
let sentPage = "";

export function onRoster(fn: () => void) {
  rosterListeners.add(fn);
  return () => {
    rosterListeners.delete(fn);
  };
}

export function onPeerMove(fn: () => void) {
  moveListeners.add(fn);
  return () => {
    moveListeners.delete(fn);
  };
}

function bumpRoster() {
  roster.version++;
  rosterListeners.forEach((fn) => fn());
}

export function trackPointer(host: HTMLElement) {
  const move = (event: PointerEvent) => {
    const bounds = host.getBoundingClientRect();
    const world = toWorld(event.clientX - bounds.left, event.clientY - bounds.top);
    pointer.x = world.x;
    pointer.y = world.y;
    pointer.visible = true;
    changed = true;
  };
  const hide = () => {
    if (!pointer.visible) return;
    pointer.visible = false;
    changed = true;
  };
  window.addEventListener("pointermove", move, { passive: true });
  document.documentElement.addEventListener("pointerleave", hide);
  window.addEventListener("blur", hide);
  return () => {
    window.removeEventListener("pointermove", move);
    document.documentElement.removeEventListener("pointerleave", hide);
    window.removeEventListener("blur", hide);
  };
}

function collectLive(beat: Beat) {
  const open = openIds();
  const set: string[] = [];
  const del: string[] = [];
  let size = 0;
  const include = (id: string) => {
    const node = nodes.get(id);
    if (!node) {
      del.push(id);
      return;
    }
    const text = JSON.stringify(node);
    size += text.length;
    set.push(text);
  };
  if (open) {
    for (const id of open) {
      const version = nodes.get(id)?.version ?? -1;
      if (live.get(id) === version) continue;
      live.set(id, version);
      include(id);
    }
  } else if (live.size > 0) {
    for (const id of live.keys()) include(id);
    live.clear();
  }
  if (size > LIVE_BUDGET) return "";
  if (del.length > 0) beat.del = del;
  return set.length > 0 ? `,"set":[${set.join(",")}]` : "";
}

function send() {
  const now = performance.now();
  for (const [id, peer] of peers) {
    if (now - peer.seen < PEER_TIMEOUT) continue;
    peers.delete(id);
    bumpRoster();
  }
  if (!writer) return;
  const beat: Beat = {
    c: session,
    n: identity.name,
    k: identity.color,
    p: editor.page,
    x: Math.round(pointer.x * 10) / 10,
    y: Math.round(pointer.y * 10) / 10,
    v: pointer.visible ? 1 : 0,
    s: editor.selection as string[],
  };
  const liveSet = collectLive(beat);
  const idle = !changed && !liveSet && !beat.del && sentSelection === editor.selection && sentPage === editor.page;
  if (idle && now - sentAt < HEARTBEAT) return;
  changed = false;
  sentAt = now;
  sentSelection = editor.selection;
  sentPage = editor.page;
  const text = JSON.stringify(beat);
  writer.publish([RawRecord(liveSet ? `${text.slice(0, -1)}${liveSet}}` : text)]).catch(() => undefined);
}

const isNode = (value: unknown): value is SceneNode => {
  const node = value as SceneNode | null;
  return !!node && typeof node.id === "string" && typeof node.kind === "string" && typeof node.parent === "string" && Array.isArray(node.children);
};

function receive(payload: Uint8Array) {
  let beat: Beat;
  try {
    beat = JSON.parse(RawText(payload) ?? "");
  } catch {
    return;
  }
  if (!beat || typeof beat.c !== "string" || beat.c === session || typeof beat.x !== "number" || typeof beat.y !== "number") return;
  let peer = peers.get(beat.c);
  const selection = Array.isArray(beat.s) ? beat.s.filter((id) => typeof id === "string") : [];
  if (!peer) {
    peer = { id: beat.c, name: "", color: "", page: "", x: beat.x, y: beat.y, visible: false, selection, seen: 0 };
    peers.set(beat.c, peer);
    bumpRoster();
  }
  peer.name = String(beat.n ?? "");
  peer.color = String(beat.k ?? "");
  peer.page = String(beat.p ?? "");
  peer.x = beat.x;
  peer.y = beat.y;
  peer.visible = beat.v === 1;
  peer.selection = selection;
  peer.seen = performance.now();
  const open = openIds();
  const mine = open ? new Set(open) : null;
  const set = Array.isArray(beat.set) ? beat.set.filter((node) => isNode(node) && !mine?.has(node.id)).map(normalizeNode) : [];
  const del = Array.isArray(beat.del) ? beat.del.filter((id) => typeof id === "string" && !mine?.has(id)) : [];
  applyChange(set, del);
}

async function join(client: Client, path: string) {
  await createPath(client, path);
  writer = await openWriter(client, path, "lane");
  const request = client.read(writer.sid, writer.next, TAIL);
  if (typeof request !== "bigint") throw new Error(`cursor read refused, why ${request.why}`);
  reading = request;
}

function onEvent(client: Client, path: string, event: ClientEvent) {
  if (event.kind === "authok" && !joining && !writer) {
    joining = true;
    join(client, path).catch((error) => {
      if (error instanceof DisconnectedError) joining = false;
      else console.info(`[sync] cursors off: ${error}`);
    });
  } else if (event.kind === "records" && event.rid === reading && writer) {
    for (const message of MessagesOf(event, writer.sid)) receive(message.payload);
    moveListeners.forEach((fn) => fn());
  }
}

export function startPresence(client: Client, path: string) {
  client.on((event) => onEvent(client, path, event));
  onCommit((ids) => {
    if (isApplying()) return;
    for (const id of ids) live.delete(id);
  });
  window.setInterval(send, SEND_INTERVAL);
}
