import { collectSubtree, discardEmpty } from "../doc/create";
import { ancestors } from "../doc/geometry";
import { nodes, structure } from "../doc/store";
import { ROOT, type Point, type Rect, type SceneNode } from "../doc/types";
import { setHitSlop } from "../doc/vector";
import { invalidate } from "../frame";

export type ToolId = "move" | "scale" | "frame" | "rect" | "ellipse" | "pen" | "text" | "hand";
export type PointTool = "move" | "add" | "bend";

export interface Guide {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export type DropPosition = "above" | "below" | "inside";

export interface TextRange {
  start: number;
  end: number;
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

const EMPTY: readonly string[] = Object.freeze([]);
const NO_GUIDES: readonly Guide[] = Object.freeze([]);
const NO_POINTS: readonly number[] = Object.freeze([]);
const HIT_REACH = 5;

export const MIN_ZOOM = 0.02;
export const MAX_ZOOM = 256;

export const camera = { x: 0, y: 0, zoom: 1, zoomedAt: 0, fitted: false };
export const viewport = { width: 0, height: 0, dpr: 1 };

export const editor = {
  page: "",
  tool: "move" as ToolId,
  pointTool: "move" as PointTool,
  ghost: null as Point | null,
  chrome: true,
  selection: EMPTY,
  selected: new Set<string>(),
  hover: "",
  anchor: "",
  marquee: null as Rect | null,
  guides: NO_GUIDES,
  eyedropper: null as ((color: string) => void) | null,
  expanded: new Set<string>(),
  drop: null as { id: string; position: DropPosition } | null,
  editing: "",
  points: NO_POINTS,
  pen: null as Point | null,
  lift: null as ReadonlyMap<string, Point> | null,
  renaming: "",
  range: null as TextRange | null,
  tree: 0,
};

const cameras = new Map<string, Camera>();

export function setEditing(id: string) {
  if (editor.editing === id) return;
  const previous = editor.editing;
  editor.editing = id;
  editor.points = NO_POINTS;
  editor.pointTool = "move";
  editor.ghost = null;
  editor.pen = null;
  editor.range = null;
  if (previous) discardEmpty(previous);
  invalidate();
}

export function setLift(lift: ReadonlyMap<string, Point> | null) {
  if (!lift && !editor.lift) return;
  editor.lift = lift;
  invalidate();
}

export function setRenaming(id: string) {
  if (editor.renaming === id) return;
  editor.renaming = id;
  invalidate();
}

export function setRange(range: TextRange | null) {
  const current = editor.range;
  if (current === range || (current && range && current.start === range.start && current.end === range.end)) return;
  editor.range = range;
  invalidate();
}

export function rangeOf(node: SceneNode): TextRange {
  const range = node.id === editor.editing ? editor.range : null;
  return range && range.start !== range.end ? range : { start: 0, end: node.text.length };
}

export function setPoints(points: readonly number[]) {
  editor.points = points.length ? points : NO_POINTS;
  invalidate();
}

export function setGhost(point: Point | null) {
  const current = editor.ghost;
  if (current === point || (current && point && current.x === point.x && current.y === point.y)) return;
  editor.ghost = point;
  invalidate();
}

export function setPointTool(tool: PointTool) {
  if (editor.tool === "move" && editor.pointTool === tool) return;
  editor.tool = "move";
  editor.pointTool = tool;
  editor.pen = null;
  editor.ghost = null;
  invalidate();
}

export function toggleChrome() {
  editor.chrome = !editor.chrome;
  invalidate();
}

export function setPen(point: Point | null) {
  if (!point && !editor.pen) return;
  editor.pen = point;
  invalidate();
}

export function select(ids: readonly string[]) {
  const next = ids.filter((id, i) => nodes.has(id) && ids.indexOf(id) === i);
  if (editor.editing && (next.length !== 1 || next[0] !== editor.editing)) setEditing("");
  if (next.length === editor.selection.length && next.every((id, i) => id === editor.selection[i])) return;
  editor.selection = next.length ? next : EMPTY;
  editor.selected = new Set(next);
  for (const id of next) {
    for (const parent of ancestors(id)) {
      if (editor.expanded.has(parent.id)) continue;
      editor.expanded.add(parent.id);
      editor.tree++;
    }
  }
  invalidate();
}

export function setAnchor(id: string) {
  editor.anchor = id;
}

const painted = { selection: EMPTY, version: -1, ids: EMPTY };

export function paintTargets(): readonly string[] {
  if (painted.selection === editor.selection && painted.version === structure.version) return painted.ids;
  painted.selection = editor.selection;
  painted.version = structure.version;
  painted.ids = editor.selection;
  if (editor.selection.some((id) => nodes.get(id)?.kind === "group")) {
    const ids = new Set<string>();
    for (const id of editor.selection) for (const node of collectSubtree(id)) if (node.kind !== "group") ids.add(node.id);
    painted.ids = [...ids];
  }
  return painted.ids;
}

export function setHover(id: string) {
  if (editor.hover === id) return;
  editor.hover = id;
  invalidate();
}

export function setTool(tool: ToolId) {
  if (editor.tool === tool && editor.pointTool === "move") return;
  editor.tool = tool;
  editor.pointTool = "move";
  editor.pen = null;
  editor.ghost = null;
  if (tool !== "move" && tool !== "pen" && tool !== "hand") setEditing("");
  invalidate();
}

export function setMarquee(rect: Rect | null) {
  editor.marquee = rect;
  invalidate();
}

export function setGuides(guides: readonly Guide[]) {
  if (guides.length === 0 && editor.guides.length === 0) return;
  editor.guides = guides.length ? guides : NO_GUIDES;
  invalidate();
}

export function setEyedropper(pick: ((color: string) => void) | null) {
  editor.eyedropper = pick;
  invalidate();
}

export function setDrop(id: string, position: DropPosition) {
  if (editor.drop?.id === id && editor.drop.position === position) return;
  editor.drop = { id, position };
  invalidate();
}

export function clearDrop() {
  if (!editor.drop) return;
  editor.drop = null;
  invalidate();
}

export function toggleExpanded(id: string) {
  if (!editor.expanded.delete(id)) editor.expanded.add(id);
  editor.tree++;
  invalidate();
}

export function setCamera(x: number, y: number, zoom: number) {
  const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  if (next !== camera.zoom) camera.zoomedAt = performance.now();
  camera.zoom = next;
  setHitSlop(HIT_REACH / next);
  camera.x = Math.round(x * viewport.dpr) / viewport.dpr;
  camera.y = Math.round(y * viewport.dpr) / viewport.dpr;
  invalidate();
}

export function setPage(id: string) {
  if (editor.page === id || nodes.get(id)?.kind !== "page") return;
  if (editor.page) cameras.set(editor.page, { x: camera.x, y: camera.y, zoom: camera.zoom });
  editor.page = id;
  editor.hover = "";
  editor.anchor = "";
  select([]);
  const saved = cameras.get(id);
  camera.fitted = !!saved;
  if (saved) setCamera(saved.x, saved.y, saved.zoom);
  invalidate();
}

export function sanitize() {
  if (nodes.get(editor.page)?.kind !== "page") {
    editor.page = "";
    setPage(nodes.get(ROOT)?.children[0] ?? "");
  }
  if (editor.editing && !nodes.has(editor.editing)) setEditing("");
  select(editor.selection.filter((id) => nodes.has(id)));
  if (editor.hover && !nodes.has(editor.hover)) editor.hover = "";
  if (editor.anchor && !nodes.has(editor.anchor)) editor.anchor = "";
  if (editor.renaming && !nodes.has(editor.renaming)) editor.renaming = "";
}

export const toWorld = (sx: number, sy: number) => ({
  x: (sx - camera.x) / camera.zoom,
  y: (sy - camera.y) / camera.zoom,
});
