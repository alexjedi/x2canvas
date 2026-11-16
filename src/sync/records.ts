import { RawRecord, RawText } from "x2sdk/lib_x2cli/client";
import { normalizeNode } from "../doc/create";
import { nodes } from "../doc/store";
import type { SceneNode } from "../doc/types";

const FORMAT = 1;
const RECORD_BUDGET = 48_000;

export interface Change {
  client: string;
  name: string;
  mark: string;
  set: SceneNode[];
  del: string[];
}

const frame = (author: Author, set: string[], del: string[]) =>
  RawRecord(`{"v":${FORMAT},"c":${JSON.stringify(author.client)},"n":${JSON.stringify(author.name)},"set":[${set.join(",")}],"del":${JSON.stringify(del)}}`);

export interface Author {
  client: string;
  name: string;
}

export const encodeMark = (author: Author, mark: string) =>
  RawRecord(JSON.stringify({ v: FORMAT, c: author.client, n: author.name, mark, set: [], del: [] }));

export function encodeChanges(author: Author, ids: Iterable<string>, removed: readonly string[] = []): Uint8Array[] {
  const records: Uint8Array[] = [];
  const del: string[] = [...removed];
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
      records.push(frame(author, set, []));
      set = [];
      size = 0;
    }
    set.push(text);
    size += text.length;
  }
  if (set.length > 0 || del.length > 0) records.push(frame(author, set, del));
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
      name: typeof record.n === "string" ? record.n : "",
      mark: typeof record.mark === "string" ? record.mark : "",
      set: record.set.filter(isNode).map(normalizeNode),
      del: record.del.filter((id: unknown) => typeof id === "string"),
    };
  } catch {
    return null;
  }
}
