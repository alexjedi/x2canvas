import { useSyncExternalStore } from "react";
import { nodes } from "../doc/store";
import { rangeValue } from "../doc/text";
import type { Gradient, NodeProps, Paint, SceneNode, Stroke, TextStyle } from "../doc/types";
import { editor, paintTargets, rangeOf } from "../editor/state";
import { subscribe } from "../frame";

export const MIXED = Symbol("mixed");
export type Mixed = typeof MIXED;

export function useFrame<T>(read: () => T): T {
  return useSyncExternalStore(subscribe, read);
}

export const useNodeVersion = (id: string) => useFrame(() => nodes.get(id)?.version ?? -1);

function sameGradient(a: Gradient | null, b: Gradient | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.type !== b.type || a.angle !== b.angle || a.stops.length !== b.stops.length) return false;
  return a.stops.every((stop, index) => {
    const other = b.stops[index];
    return stop.offset === other.offset && stop.color === other.color && stop.opacity === other.opacity;
  });
}

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const left = a as Partial<Stroke>;
  const right = b as Partial<Stroke>;
  return (
    left.color === right.color &&
    left.opacity === right.opacity &&
    left.width === right.width &&
    left.align === right.align &&
    left.cap === right.cap &&
    left.join === right.join &&
    sameGradient(left.gradient ?? null, right.gradient ?? null)
  );
}

export function useSelected<K extends keyof NodeProps>(key: K): NodeProps[K] | Mixed | undefined {
  return useFrame(() => {
    const ids = key === "fill" || key === "stroke" ? paintTargets() : editor.selection;
    const first = nodes.get(ids[0] ?? "");
    if (!first) return undefined;
    const value = first[key];
    for (let i = 1; i < ids.length; i++) {
      const node = nodes.get(ids[i]);
      if (node && !same(node[key], value)) return MIXED;
    }
    return value;
  });
}

export function useTextStyle<K extends keyof TextStyle>(key: K): TextStyle[K] | Mixed | undefined {
  return useFrame(() => {
    let found = false;
    let value: TextStyle[K] | undefined;
    for (const id of editor.selection) {
      const node = nodes.get(id);
      if (!node || node.kind !== "text") continue;
      const range = rangeOf(node);
      const read = rangeValue(node, key, range.start, range.end);
      if (read.mixed || (found && !same(read.value, value))) return MIXED;
      value = read.value;
      found = true;
    }
    return value;
  });
}

export function useSelectionEvery(test: (node: SceneNode) => boolean, painted = false): boolean {
  return useFrame(() =>
    (painted ? paintTargets() : editor.selection).every((id) => {
      const node = nodes.get(id);
      return !!node && test(node);
    }),
  );
}

export const numberOf = (value: number | Mixed | undefined): number | null => (typeof value === "number" ? value : null);

export const paintOf = <T extends Paint>(value: T | null | Mixed | undefined): T | null => (value && value !== MIXED ? value : null);
