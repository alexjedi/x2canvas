import { normalizeNode } from "./create";
import { isValid, readAsset, replaceDocument, type StoredAsset } from "./persist";
import { newRoomId, rememberRoom, roomDatabase, syncEnabled } from "./room";
import { nodes } from "./store";
import type { SceneNode } from "./types";

interface FileAsset {
  id: string;
  width: number;
  height: number;
  data: string;
}

interface DocumentFile {
  format: "canvas";
  version: 1;
  nodes: SceneNode[];
  assets: FileAsset[];
}

const FILE_NAME = "canvas.json";

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export async function saveFile() {
  const used = new Set<string>();
  for (const node of nodes.values()) if (node.asset) used.add(node.asset);
  const assets: FileAsset[] = [];
  for (const id of used) {
    const stored = await readAsset(id);
    if (stored) assets.push({ id, width: stored.width, height: stored.height, data: await toDataUrl(stored.blob) });
  }
  const file: DocumentFile = { format: "canvas", version: 1, nodes: [...nodes.values()], assets };
  const url = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = FILE_NAME;
  link.click();
  URL.revokeObjectURL(url);
}

export async function readFile(source: Blob): Promise<{ nodes: SceneNode[]; assets: StoredAsset[] } | null> {
  try {
    const file = JSON.parse(await source.text()) as Partial<DocumentFile>;
    if (file.format !== "canvas" || !Array.isArray(file.nodes) || !isValid(file.nodes)) return null;
    const assets: StoredAsset[] = [];
    for (const asset of file.assets ?? []) {
      assets.push({ id: asset.id, width: asset.width, height: asset.height, blob: await (await fetch(asset.data)).blob() });
    }
    return { nodes: file.nodes.map(normalizeNode), assets };
  } catch {
    return null;
  }
}

async function openFile(source: Blob) {
  const file = await readFile(source);
  if (!file) return;
  if (!syncEnabled) {
    if (await replaceDocument(file.nodes, file.assets)) location.reload();
    return;
  }
  const id = newRoomId();
  if (!(await replaceDocument(file.nodes, file.assets, roomDatabase(id)))) return;
  rememberRoom(id);
  location.hash = id;
}

export function pickFile() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "application/json,.json";
  input.onchange = () => input.files?.[0] && void openFile(input.files[0]);
  input.click();
}
