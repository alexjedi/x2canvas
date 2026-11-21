import { Client } from "x2sdk/lib_x2cli/client";
import { gatewayUrl, runCommand } from "./path";

export interface StreamEntry {
  path: string;
  name: string;
  folder: boolean;
  count: number;
  size: number;
  children: StreamEntry[];
}

const ROOT_PATH = "/public/canvas";
const FIELD = /(\w+):("(?:[^"\\]|\\.)*"|\S*)/g;

function parse(output: string, into: Map<string, StreamEntry>) {
  for (const line of output.split("\n")) {
    if (!line.startsWith("x2rest.Pathentry")) continue;
    const fields: Record<string, string> = {};
    for (const match of line.matchAll(FIELD)) fields[match[1]] = match[2].startsWith('"') ? match[2].slice(1, -1) : match[2];
    const path = fields.path ?? "";
    if (!path.startsWith(`${ROOT_PATH}/`)) continue;
    into.set(path, {
      path,
      name: path.slice(path.lastIndexOf("/") + 1),
      folder: (fields.flags ?? "").startsWith("d"),
      count: Number(fields.nmsg) || 0,
      size: Number(fields.size) || 0,
      children: [],
    });
  }
}

function nest(entries: Map<string, StreamEntry>): StreamEntry[] {
  const top: StreamEntry[] = [];
  const sorted = [...entries.values()].sort((a, b) => (a.path < b.path ? -1 : 1));
  for (const entry of sorted) {
    const parent = entries.get(entry.path.slice(0, entry.path.lastIndexOf("/")));
    (parent ? parent.children : top).push(entry);
  }
  return top;
}

export function listStreams(configured: string): Promise<StreamEntry[]> {
  return new Promise((resolve, reject) => {
    const client = new Client({ gw: gatewayUrl(configured), hb: true });
    let asked = false;
    const finish = (settle: () => void) => {
      client.leave();
      settle();
    };
    client.on((event) => {
      if (event.kind === "authok" && !asked) {
        asked = true;
        Promise.all([runCommand(client, `ls ${ROOT_PATH}/% -l -ssim`), runCommand(client, `ls ${ROOT_PATH}/%/% -l -ssim`)]).then(
          (outputs) => {
            const entries = new Map<string, StreamEntry>();
            for (const output of outputs) parse(output, entries);
            finish(() => resolve(nest(entries)));
          },
          (error) => finish(() => reject(error)),
        );
      } else if (event.kind === "unreachable" && !asked) {
        finish(() => reject(new Error(`gateway unreachable: ${event.error}`)));
      }
    });
    client.start();
  });
}
