import { MessagesOf, RawRecordBytes, TAIL, type Client, type ClientEvent } from "x2sdk/lib_x2cli/client";
import { openWriter, ReopenedError, type Writer } from "x2sdk/lib_x2cli/writer";
import { receiveAsset } from "../doc/assets";
import { assetKeys, readAsset } from "../doc/persist";
import { nodes, onCommit } from "../doc/store";
import { isApplying } from "./apply";
import { createPath, DisconnectedError } from "./path";

interface ChunkHeader {
  id: string;
  i: number;
  n: number;
  w: number;
  h: number;
  t: string;
}

interface Incoming {
  parts: Array<Uint8Array<ArrayBuffer> | null>;
  got: number;
}

const CHUNK_BYTES = 32_000;
const MAX_CHUNKS = 2000;
const FRAME_HEADER = 8;
const ASSET_ID = /^[0-9a-f]{32}$/;
const EMPTY = new Uint8Array(0);

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const known = new Set<string>();
const local = new Set<string>();
const uploading = new Set<string>();
const incoming = new Map<string, Incoming>();

let writer: Writer | null = null;
let reading = -1n;
let history = 0n;
let joining = false;
let caughtUp = false;

function encodeChunk(header: ChunkHeader, data: Uint8Array): Uint8Array {
  const head = encoder.encode(JSON.stringify(header));
  const body = new Uint8Array(2 + head.length + data.length);
  new DataView(body.buffer).setUint16(0, head.length, true);
  body.set(head, 2);
  body.set(data, 2 + head.length);
  return RawRecordBytes(body);
}

function receive(payload: Uint8Array) {
  if (payload.length < FRAME_HEADER + 2) return;
  const body = payload.subarray(FRAME_HEADER);
  const headLength = new DataView(body.buffer, body.byteOffset, body.byteLength).getUint16(0, true);
  let header: ChunkHeader;
  try {
    header = JSON.parse(decoder.decode(body.subarray(2, 2 + headLength)));
  } catch {
    return;
  }
  const { id, i, n } = header;
  if (typeof id !== "string" || !ASSET_ID.test(id) || !Number.isInteger(i) || !Number.isInteger(n) || n < 1 || n > MAX_CHUNKS || i < 0 || i >= n) return;
  if (known.has(id)) return;
  let entry = incoming.get(id);
  if (!entry || entry.parts.length !== n) {
    entry = { parts: new Array(n).fill(null), got: 0 };
    incoming.set(id, entry);
  }
  if (entry.parts[i]) return;
  entry.parts[i] = local.has(id) ? EMPTY : body.slice(2 + headLength);
  entry.got++;
  if (entry.got < n) return;
  incoming.delete(id);
  known.add(id);
  uploading.delete(id);
  if (local.has(id)) return;
  local.add(id);
  const blob = new Blob(entry.parts as Uint8Array<ArrayBuffer>[], { type: typeof header.t === "string" ? header.t : "" });
  void receiveAsset({ id, blob, width: Number(header.w) || 0, height: Number(header.h) || 0 });
}

async function sendChunk(record: Uint8Array): Promise<boolean> {
  for (;;) {
    if (!writer) return false;
    try {
      await writer.publish([record]);
      return true;
    } catch (error) {
      if (!(error instanceof ReopenedError)) return false;
    }
  }
}

async function upload(id: string) {
  if (known.has(id) || uploading.has(id)) return;
  uploading.add(id);
  const stored = await readAsset(id);
  if (!stored) {
    uploading.delete(id);
    return;
  }
  const bytes = new Uint8Array(await stored.blob.arrayBuffer());
  const count = Math.max(1, Math.ceil(bytes.length / CHUNK_BYTES));
  if (count > MAX_CHUNKS) {
    console.info(`[sync] image ${id} is too large to share`);
    return;
  }
  for (let index = 0; index < count; index++) {
    const header = { id, i: index, n: count, w: stored.width, h: stored.height, t: stored.blob.type };
    const sent = await sendChunk(encodeChunk(header, bytes.subarray(index * CHUNK_BYTES, (index + 1) * CHUNK_BYTES)));
    if (!sent) {
      uploading.delete(id);
      return;
    }
  }
}

function uploadMissing() {
  for (const node of nodes.values()) if (node.asset) void upload(node.asset);
}

function onCaughtUp() {
  caughtUp = true;
  uploadMissing();
}

async function join(client: Client, path: string) {
  for (const key of await assetKeys()) local.add(key);
  await createPath(client, path);
  writer = await openWriter(client, path, "lane");
  history = writer.next;
  const request = client.read(writer.sid, 0n, TAIL);
  if (typeof request !== "bigint") throw new Error(`image read refused, why ${request.why}`);
  reading = request;
  if (history === 0n) onCaughtUp();
}

function onEvent(client: Client, path: string, event: ClientEvent) {
  if (event.kind === "authok" && !joining && !writer) {
    joining = true;
    join(client, path).catch((error) => {
      if (error instanceof DisconnectedError) joining = false;
      else console.info(`[sync] images off: ${error}`);
    });
  } else if (event.kind === "records" && event.rid === reading && writer) {
    let last = -1n;
    for (const message of MessagesOf(event, writer.sid)) {
      last = message.pos;
      receive(message.payload);
    }
    if (!caughtUp && last + 1n >= history) onCaughtUp();
  }
}

export function startAssets(client: Client, path: string) {
  client.on((event) => onEvent(client, path, event));
  onCommit((ids) => {
    if (!caughtUp || isApplying()) return;
    for (const id of ids) {
      const asset = nodes.get(id)?.asset;
      if (asset) void upload(asset);
    }
  });
}
