import { RawRecord, RawText } from "x2sdk/lib_x2cli/client";
import { normalizeNode } from "../doc/create";
import { nodes } from "../doc/store";
import type { SceneNode } from "../doc/types";

const FORMAT = 1;
const RECORD_BUDGET = 48_000;

export interface Change {
  client: string;
  set: SceneNode[];
  del: string[];
}

const frame = (client: string, set: string[], del: string[]) => RawRecord(`{"v":${FORMAT},"c":${JSON.stringify(client)},"set":[${set.join(",")}],"del":${JSON.stringify(del)}}`);

export function encodeChanges(client: string, ids: Iterable<string>): Uint8Array[] {
  const records: Uint8Array[] = [];
  const del: string[] = [];
  let set: string[] = [];
  let size = 0;
  for (const id of ids) {
    const node = nodes.get(id);
    if (!node) {
      del.push(id);
      continue;
    }
    const text = JSON.stringify(node);
    if (size > 0 && size + text.length > RECORD_BUDGET) {
      records.push(frame(client, set, []));
      set = [];
      size = 0;
    }
    set.push(text);
    size += text.length;
  }
  if (set.length > 0 || del.length > 0) records.push(frame(client, set, del));
  return records;
}

const isNode = (value: unknown): value is SceneNode => {
  const node = value as SceneNode | null;
  return !!node && typeof node.id === "string" && typeof node.kind === "string" && typeof node.parent === "string" && Array.isArray(node.children);
};

export function decodeChange(payload: Uint8Array): Change | null {
  try {
    const record = JSON.parse(RawText(payload) ?? "");
    if (record.v !== FORMAT || typeof record.c !== "string" || !Array.isArray(record.set) || !Array.isArray(record.del)) return null;
    return {
      client: record.c,
      set: record.set.filter(isNode).map(normalizeNode),
      del: record.del.filter((id: unknown) => typeof id === "string"),
    };
  } catch {
    return null;
  }
}
