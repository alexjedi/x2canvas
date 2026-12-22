import { download } from "../render/export";
import { projectPath } from "../route";
import { workspace } from "../workspace";
import { TOP } from "../workspace/types";
import { heldAsset } from "./assets";
import { normalizeNode } from "./create";
import { projectDatabase } from "./idb";
import { isValid, readAsset, replaceDocument, type StoredAsset } from "./persist";
import { syncEnabled } from "./room";
import { access, nodes } from "./store";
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
    const stored = heldAsset(id) ?? (await readAsset(id));
    if (stored) assets.push({ id, width: stored.width, height: stored.height, data: await toDataUrl(stored.blob) });
  }
  const file: DocumentFile = { format: "canvas", version: 1, nodes: [...nodes.values()], assets };
  download(new Blob([JSON.stringify(file)], { type: "application/json" }), FILE_NAME);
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

async function openFile(source: File) {
  const file = await readFile(source);
  if (!file) return;
  if (!syncEnabled) {
    if (await replaceDocument(file.nodes, file.assets)) location.reload();
    return;
  }
  const project = await workspace.createProject(TOP, source.name.replace(/\.json$/i, "") || "Untitled");
  if (await replaceDocument(file.nodes, file.assets, projectDatabase(project.id))) location.assign(projectPath(project.id));
  else void workspace.removeProject(project.id);
}

export function pickFile() {
  if (access.locked) return;
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "application/json,.json";
  input.onchange = () => input.files?.[0] && void openFile(input.files[0]);
  input.click();
}
