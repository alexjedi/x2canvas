import { useState, type DragEvent } from "react";

export interface Dragged {
  kind: "project" | "folder";
  id: string;
}

export type DropZone = "above" | "inside" | "below";

let dragged: Dragged | null = null;

export function startDrag(event: DragEvent, item: Dragged) {
  dragged = item;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", item.id);
}

export function endDrag() {
  dragged = null;
}

export function useDropTarget(accepts: (item: Dragged) => boolean, onDrop: (item: Dragged, zone: DropZone) => void, edges?: (item: Dragged) => boolean) {
  const [zone, setZone] = useState<DropZone | null>(null);
  return {
    zone,
    handlers: {
      onDragOver(event: DragEvent) {
        if (!dragged || !accepts(dragged)) return;
        event.preventDefault();
        event.stopPropagation();
        let next: DropZone = "inside";
        if (edges?.(dragged)) {
          const bounds = event.currentTarget.getBoundingClientRect();
          const ratio = (event.clientY - bounds.top) / bounds.height;
          next = ratio < 0.25 ? "above" : ratio > 0.75 ? "below" : "inside";
        }
        if (zone !== next) setZone(next);
      },
      onDragLeave: () => setZone(null),
      onDrop(event: DragEvent) {
        event.preventDefault();
        event.stopPropagation();
        setZone(null);
        if (dragged && zone && accepts(dragged)) onDrop(dragged, zone);
        dragged = null;
      },
    },
  };
}
