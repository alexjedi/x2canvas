import { apply, invert, mat, setWorld } from "../doc/geometry";
import { abort, begin, end, nodes } from "../doc/store";
import type { SceneNode, VectorPath } from "../doc/types";
import {
  commitVector,
  globalPoint,
  isEndpoint,
  joinEndpoints,
  locatePoint,
  nearestSegment,
  pixelPaths,
  segmentPoint,
  splitSegment,
  STRIDE,
  toggleSmooth,
  type SegmentHit,
} from "../doc/vector";
import { grid, prefs } from "../editor/prefs";
import { camera, editor, setEditing, setGhost, setGuides, setHover, setMarquee, setPoints, type Guide, type PointTool } from "../editor/state";
import { DRAG_THRESHOLD, type Pointer, type Tool } from "./types";

type Mode = "idle" | "points" | "handle" | "segment" | "pull" | "marquee";

interface Grab {
  path: number;
  index: number;
  side: number;
}

const REACH = 6;
const GHOST_REACH = 9;
const SNAP_REACH = 5;
const COLLINEAR = 0.02;
const EPSILON = 1e-4;

const clonePaths = (paths: readonly VectorPath[]): VectorPath[] => paths.map((path) => ({ closed: path.closed, points: path.points.slice() }));

const toolOf = (pointer: Pointer): PointTool => (pointer.meta ? "bend" : editor.pointTool);

function anchorAt(paths: readonly VectorPath[], x: number, y: number, reach: number): Grab | null {
  let best: Grab | null = null;
  let nearest = reach;
  for (let path = 0; path < paths.length; path++) {
    const p = paths[path].points;
    for (let o = 0; o < p.length; o += STRIDE) {
      const distance = Math.hypot(p[o] - x, p[o + 1] - y);
      if (distance <= nearest) {
        nearest = distance;
        best = { path, index: o / STRIDE, side: 0 };
      }
    }
  }
  return best;
}

function closest(targets: readonly number[], axis: number, value: number, reach: number): number {
  let best = NaN;
  let nearest = reach;
  for (let i = axis; i < targets.length; i += 2) {
    const distance = Math.abs(targets[i] - value);
    if (distance < nearest) {
      nearest = distance;
      best = targets[i];
    }
  }
  return best;
}

export function createPointsTool(): Tool {
  let mode: Mode = "idle";
  let id = "";
  let base: VectorPath[] = [];
  let baseX = 0;
  let baseY = 0;
  let startX = 0;
  let startY = 0;
  let startWorldX = 0;
  let startWorldY = 0;
  let grab: Grab = { path: 0, index: 0, side: 2 };
  let mirrored = false;
  let segment: SegmentHit | null = null;
  let dragged = false;
  let wasSelected = false;
  let startScreenX = 0;
  let startScreenY = 0;
  let reachOpposite = 0;
  let upright = true;
  let basePoints: readonly number[] = [];
  let hoverSource: VectorPath[] | null = null;
  let hoverWidth = 0;
  let hoverHeight = 0;
  let hoverPaths: VectorPath[] = [];
  const targets: number[] = [];
  const forward = mat();
  const inverse = mat();

  function handleAt(x: number, y: number, reach: number): Grab | null {
    for (const global of editor.points) {
      const [path, index] = locatePoint(base, global);
      if (path < 0) continue;
      const p = base[path].points;
      const o = index * STRIDE;
      for (let side = 4; side >= 2; side -= 2) {
        if (p[o + side] === p[o] && p[o + side + 1] === p[o + 1]) continue;
        if (Math.hypot(p[o + side] - x, p[o + side + 1] - y) <= reach) return { path, index, side };
      }
    }
    return null;
  }

  function startHandle(found: Grab) {
    grab = found;
    const p = base[found.path].points;
    const o = found.index * STRIDE;
    const other = found.side === 2 ? 4 : 2;
    const hx = p[o + found.side] - p[o];
    const hy = p[o + found.side + 1] - p[o + 1];
    const ox = p[o + other] - p[o];
    const oy = p[o + other + 1] - p[o + 1];
    reachOpposite = Math.hypot(ox, oy);
    const cross = Math.abs(hx * oy - hy * ox);
    mirrored = reachOpposite > 0 && hx * ox + hy * oy < 0 && cross <= COLLINEAR * Math.hypot(hx, hy) * reachOpposite;
    begin();
    mode = "handle";
  }

  function startPoints(anchor: Grab) {
    grab = anchor;
    targets.length = 0;
    const moving = new Set(editor.points);
    let global = 0;
    for (const path of base) {
      const p = path.points;
      for (let o = 0; o < p.length; o += STRIDE, global++) if (!moving.has(global)) targets.push(p[o], p[o + 1]);
    }
    mode = "points";
  }

  function insertPoint(hit: SegmentHit, t: number) {
    begin();
    const index = splitSegment(base[hit.path], hit.segment, t);
    commitVector(id, base, baseX, baseY);
    setPoints([globalPoint(base, hit.path, index)]);
    wasSelected = false;
    startPoints({ path: hit.path, index, side: 0 });
  }

  function guideFor(axis: number, value: number, along: number): Guide {
    let min = along;
    let max = along;
    for (let i = 0; i < targets.length; i += 2) {
      if (Math.abs(targets[i + axis] - value) > EPSILON) continue;
      const other = targets[i + 1 - axis];
      if (other < min) min = other;
      if (other > max) max = other;
    }
    const from = axis === 0 ? apply(forward, value, min) : apply(forward, min, value);
    const to = axis === 0 ? apply(forward, value, max) : apply(forward, max, value);
    return { x0: from.x, y0: from.y, x1: to.x, y1: to.y };
  }

  function movePoints(pointer: Pointer, x: number, y: number) {
    let dx = grid(x - startX);
    let dy = grid(y - startY);
    if (pointer.shift) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0;
      else dx = 0;
    }
    const p = base[grab.path].points;
    const ax = p[grab.index * STRIDE];
    const ay = p[grab.index * STRIDE + 1];
    if (upright && prefs.snapObjects && !pointer.ctrl && targets.length > 0) {
      const reach = SNAP_REACH / camera.zoom;
      const snapX = pointer.shift && dx === 0 ? NaN : closest(targets, 0, ax + dx, reach);
      const snapY = pointer.shift && dy === 0 ? NaN : closest(targets, 1, ay + dy, reach);
      if (!Number.isNaN(snapX)) dx = snapX - ax;
      if (!Number.isNaN(snapY)) dy = snapY - ay;
      const guides: Guide[] = [];
      if (!Number.isNaN(snapX)) guides.push(guideFor(0, snapX, ay + dy));
      if (!Number.isNaN(snapY)) guides.push(guideFor(1, snapY, ax + dx));
      setGuides(guides);
    } else setGuides([]);
    const next = clonePaths(base);
    for (const global of editor.points) {
      const [path, index] = locatePoint(next, global);
      if (path < 0) continue;
      const points = next[path].points;
      const o = index * STRIDE;
      for (let k = 0; k < STRIDE; k += 2) {
        points[o + k] += dx;
        points[o + k + 1] += dy;
      }
    }
    commitVector(id, next, baseX, baseY);
  }

  function moveHandle(x: number, y: number, free: boolean) {
    const next = clonePaths(base);
    const p = next[grab.path].points;
    const o = grab.index * STRIDE;
    const other = grab.side === 2 ? 4 : 2;
    p[o + grab.side] = x;
    p[o + grab.side + 1] = y;
    const length = Math.hypot(x - p[o], y - p[o + 1]);
    if (mirrored && !free && length > 0) {
      p[o + other] = p[o] - ((x - p[o]) / length) * reachOpposite;
      p[o + other + 1] = p[o + 1] - ((y - p[o + 1]) / length) * reachOpposite;
    }
    commitVector(id, next, baseX, baseY);
  }

  function bendSegment(dx: number, dy: number) {
    if (!segment) return;
    const next = clonePaths(base);
    const p = next[segment.path].points;
    const count = p.length / STRIDE;
    const a = segment.segment * STRIDE;
    const b = ((segment.segment + 1) % count) * STRIDE;
    const t = segment.t;
    const u = 1 - t;
    const weight = 3 * t * u * (u * u + t * t);
    p[a + 4] += (dx * u) / weight;
    p[a + 5] += (dy * u) / weight;
    p[b + 2] += (dx * t) / weight;
    p[b + 3] += (dy * t) / weight;
    commitVector(id, next, baseX, baseY);
  }

  function pullHandles(x: number, y: number) {
    const next = clonePaths(base);
    const p = next[grab.path].points;
    const o = grab.index * STRIDE;
    p[o + 4] = x;
    p[o + 5] = y;
    p[o + 2] = p[o] * 2 - x;
    p[o + 3] = p[o + 1] * 2 - y;
    commitVector(id, next, baseX, baseY);
  }

  function applyMarquee(pointer: Pointer) {
    const left = Math.min(startWorldX, pointer.x);
    const top = Math.min(startWorldY, pointer.y);
    const right = Math.max(startWorldX, pointer.x);
    const bottom = Math.max(startWorldY, pointer.y);
    setMarquee({ x: left, y: top, width: right - left, height: bottom - top });
    const hits = basePoints.slice();
    let global = 0;
    for (const path of base) {
      const p = path.points;
      for (let o = 0; o < p.length; o += STRIDE, global++) {
        const wx = forward[0] * p[o] + forward[2] * p[o + 1] + forward[4];
        const wy = forward[1] * p[o] + forward[3] * p[o + 1] + forward[5];
        if (wx >= left && wx <= right && wy >= top && wy <= bottom && !hits.includes(global)) hits.push(global);
      }
    }
    setPoints(hits);
  }

  function joinDragged() {
    const node = nodes.get(id);
    if (!node || editor.points.length !== 1) return;
    const paths = pixelPaths(node);
    const [path, index] = locatePoint(paths, editor.points[0]);
    if (path < 0 || !isEndpoint(paths[path], index)) return;
    const p = paths[path].points;
    const x = p[index * STRIDE];
    const y = p[index * STRIDE + 1];
    const reach = REACH / camera.zoom;
    for (let other = 0; other < paths.length; other++) {
      const q = paths[other].points;
      const last = q.length / STRIDE - 1;
      if (paths[other].closed || last < 0) continue;
      for (const end of last > 0 ? [0, last] : [0]) {
        if (other === path && end === index) continue;
        if (Math.hypot(q[end * STRIDE] - x, q[end * STRIDE + 1] - y) > reach) continue;
        const merged = joinEndpoints(paths, path, index, other, end);
        if (merged < 0) continue;
        commitVector(id, paths, node.x, node.y);
        setPoints([merged]);
        return;
      }
    }
  }

  function pathsFor(node: SceneNode): VectorPath[] {
    if (hoverSource !== node.paths || hoverWidth !== node.width || hoverHeight !== node.height) {
      hoverSource = node.paths;
      hoverWidth = node.width;
      hoverHeight = node.height;
      hoverPaths = pixelPaths(node);
    }
    return hoverPaths;
  }

  return {
    cursor: "default",

    hover(pointer) {
      setHover("");
      const node = nodes.get(editor.editing);
      const tool = toolOf(pointer);
      if (!node || node.kind !== "vector" || tool === "bend") {
        setGhost(null);
        return "default";
      }
      const paths = pathsFor(node);
      invert(inverse, setWorld(forward, node));
      const local = apply(inverse, pointer.x, pointer.y);
      const reach = REACH / camera.zoom;
      const near = anchorAt(paths, local.x, local.y, reach) ? null : nearestSegment(paths, local.x, local.y);
      if (!near || near.distance > reach) {
        setGhost(null);
        return tool === "add" ? "crosshair" : "default";
      }
      const spot = segmentPoint(paths[near.path], near.segment, tool === "add" ? near.t : 0.5);
      if (tool === "move" && Math.hypot(spot.x - local.x, spot.y - local.y) > GHOST_REACH / camera.zoom) {
        setGhost(null);
        return "default";
      }
      setGhost(apply(forward, spot.x, spot.y));
      return tool === "add" ? "crosshair" : "pointer";
    },

    down(pointer) {
      const node = nodes.get(editor.editing);
      mode = "idle";
      setGhost(null);
      if (!node || node.kind !== "vector") return;
      id = node.id;
      invert(inverse, setWorld(forward, node));
      upright = Math.abs(forward[1]) < 1e-9 && forward[0] > 0;
      base = pixelPaths(node);
      baseX = node.x;
      baseY = node.y;
      const local = apply(inverse, pointer.x, pointer.y);
      startX = local.x;
      startY = local.y;
      startWorldX = pointer.x;
      startWorldY = pointer.y;
      const reach = REACH / camera.zoom;
      const tool = toolOf(pointer);
      dragged = false;
      startScreenX = pointer.sx;
      startScreenY = pointer.sy;

      const handle = handleAt(local.x, local.y, reach);
      if (handle) {
        startHandle(handle);
        return;
      }

      const anchor = anchorAt(base, local.x, local.y, reach);
      if (anchor) {
        const global = globalPoint(base, anchor.path, anchor.index);
        if (pointer.alt || tool === "bend") {
          grab = anchor;
          setPoints([global]);
          begin();
          mode = "pull";
          return;
        }
        wasSelected = editor.points.includes(global);
        if (pointer.shift) setPoints(wasSelected ? editor.points.filter((other) => other !== global) : [...editor.points, global]);
        else if (!wasSelected) setPoints([global]);
        begin();
        startPoints(anchor);
        return;
      }

      const near = nearestSegment(base, local.x, local.y);
      if (near && near.distance <= reach) {
        if (tool === "bend") {
          segment = near;
          setPoints([]);
          begin();
          mode = "segment";
          return;
        }
        if (tool === "add") {
          insertPoint(near, near.t);
          return;
        }
        const middle = segmentPoint(base[near.path], near.segment, 0.5);
        if (Math.hypot(middle.x - local.x, middle.y - local.y) <= GHOST_REACH / camera.zoom) {
          insertPoint(near, 0.5);
          return;
        }
        const count = base[near.path].points.length / STRIDE;
        const ends = [globalPoint(base, near.path, near.segment), globalPoint(base, near.path, (near.segment + 1) % count)];
        setPoints(pointer.shift ? [...editor.points.filter((other) => !ends.includes(other)), ...ends] : ends);
        wasSelected = false;
        begin();
        startPoints({ path: near.path, index: near.segment, side: 0 });
        return;
      }

      if (pointer.clicks > 1) {
        setEditing("");
        return;
      }
      basePoints = pointer.shift ? editor.points : [];
      if (!pointer.shift) setPoints([]);
      mode = "marquee";
    },

    drag(pointer) {
      if (mode === "idle") return;
      if (!dragged && Math.hypot(pointer.sx - startScreenX, pointer.sy - startScreenY) <= DRAG_THRESHOLD) return;
      dragged = true;
      if (mode === "marquee") {
        applyMarquee(pointer);
        return;
      }
      const local = apply(inverse, pointer.x, pointer.y);
      if (mode === "points") movePoints(pointer, local.x, local.y);
      else if (mode === "segment") bendSegment(local.x - startX, local.y - startY);
      else if (mode === "pull") pullHandles(local.x, local.y);
      else moveHandle(local.x, local.y, pointer.alt);
    },

    up(pointer) {
      if (mode === "points" && dragged) joinDragged();
      else if (mode === "points" && wasSelected && !pointer.shift && editor.points.length > 1) {
        setPoints([globalPoint(base, grab.path, grab.index)]);
      } else if (mode === "pull" && !dragged) {
        toggleSmooth(base[grab.path], grab.index);
        commitVector(id, base, baseX, baseY);
      }
      if (mode !== "idle" && mode !== "marquee") end();
      mode = "idle";
      segment = null;
      setGuides([]);
      setMarquee(null);
    },

    cancel() {
      if (mode !== "idle" && mode !== "marquee") abort();
      mode = "idle";
      segment = null;
      setGuides([]);
      setMarquee(null);
    },
  };
}
