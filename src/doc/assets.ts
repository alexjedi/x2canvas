import { invalidate, subscribe } from "../frame";
import { readAsset, writeAsset, type StoredAsset } from "./persist";

const BITMAP_BUDGET = 256 * 1024 * 1024;
const RETRY_DELAY = 2000;

interface Held {
  bitmap: ImageBitmap;
  blob: Blob;
  bytes: number;
  used: number;
  saved: boolean;
}

const held = new Map<string, Held>();
const loading = new Map<string, Promise<ImageBitmap | undefined>>();
const failedAt = new Map<string, number>();

let source: ((id: string) => Promise<Blob | undefined>) | null = null;
let frame = 0;
let bytes = 0;

function hold(id: string, bitmap: ImageBitmap, blob: Blob, saved: boolean): Held {
  const entry: Held = { bitmap, blob, bytes: bitmap.width * bitmap.height * 4, used: frame, saved };
  held.set(id, entry);
  bytes += entry.bytes;
  failedAt.delete(id);
  invalidate();
  return entry;
}

function releaseStale() {
  frame++;
  if (bytes <= BITMAP_BUDGET) return;
  const stale = [...held].filter(([, entry]) => entry.saved && entry.used < frame - 1).sort((a, b) => a[1].used - b[1].used);
  for (const [id, entry] of stale) {
    if (bytes <= BITMAP_BUDGET) break;
    entry.bitmap.close();
    bytes -= entry.bytes;
    held.delete(id);
  }
}

subscribe(releaseStale);

export function setAssetSource(fetchBlob: (id: string) => Promise<Blob | undefined>) {
  source = fetchBlob;
  failedAt.clear();
  invalidate();
}

async function load(id: string): Promise<ImageBitmap | undefined> {
  try {
    const stored = await readAsset(id);
    const blob = stored?.blob ?? (await source?.(id));
    if (!blob) throw new Error("missing");
    const bitmap = await createImageBitmap(blob);
    const entry = held.get(id) ?? hold(id, bitmap, blob, !!stored);
    if (!entry.saved) void save(id, entry);
    return entry.bitmap;
  } catch {
    failedAt.set(id, performance.now());
    return undefined;
  } finally {
    loading.delete(id);
  }
}

export function ensureBitmap(id: string): Promise<ImageBitmap | undefined> {
  const ready = held.get(id);
  if (ready) {
    ready.used = frame;
    return Promise.resolve(ready.bitmap);
  }
  let pending = loading.get(id);
  if (!pending) {
    pending = load(id);
    loading.set(id, pending);
  }
  return pending;
}

export function getBitmap(id: string): ImageBitmap | undefined {
  if (!id) return undefined;
  const ready = held.get(id);
  if (ready) {
    ready.used = frame;
    return ready.bitmap;
  }
  if (!loading.has(id) && performance.now() - (failedAt.get(id) ?? -RETRY_DELAY) >= RETRY_DELAY) void ensureBitmap(id);
  return undefined;
}

export async function receiveAsset(asset: StoredAsset) {
  await writeAsset(asset);
  loading.delete(asset.id);
  failedAt.delete(asset.id);
  void ensureBitmap(asset.id);
}

export const getBlob = (id: string) => held.get(id)?.blob;

export function heldAsset(id: string): StoredAsset | undefined {
  const entry = held.get(id);
  return entry && { id, blob: entry.blob, width: entry.bitmap.width, height: entry.bitmap.height };
}

async function save(id: string, entry: Held) {
  entry.saved = await writeAsset({ id, blob: entry.blob, width: entry.bitmap.width, height: entry.bitmap.height });
}

export async function importImage(file: Blob): Promise<{ id: string; width: number; height: number } | null> {
  try {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
    let id = "";
    for (let i = 0; i < 16; i++) id += digest[i].toString(16).padStart(2, "0");
    const entry = held.get(id) ?? hold(id, await createImageBitmap(file), file, false);
    entry.used = frame;
    if (!entry.saved) void save(id, entry);
    return { id, width: entry.bitmap.width, height: entry.bitmap.height };
  } catch {
    return null;
  }
}
