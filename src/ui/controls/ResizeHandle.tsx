import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { cx } from "./cx";

const STEP = 12;
const BIG_STEP = 48;

interface ResizeHandleProps {
  axis: "x" | "y";
  label: string;
  min: number;
  max: number;
  read: () => number;
  onDrag: (size: number) => void;
  onCommit: (size: number) => void;
  onReset: () => void;
  className?: string;
}

export function ResizeHandle({ axis, label, min, max, read, onDrag, onCommit, onReset, className }: ResizeHandleProps) {
  const drag = useRef<{ start: number; from: number; size: number } | null>(null);
  const along = (event: PointerEvent) => (axis === "x" ? event.clientX : event.clientY);
  const clamp = (size: number) => Math.round(Math.min(max, Math.max(min, size)));

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const from = read();
    drag.current = { start: along(event), from, size: from };
  }

  function onPointerMove(event: PointerEvent) {
    const state = drag.current;
    if (!state) return;
    const size = clamp(state.from + along(event) - state.start);
    if (size === state.size) return;
    state.size = size;
    onDrag(size);
  }

  function end() {
    const state = drag.current;
    drag.current = null;
    if (state && state.size !== state.from) onCommit(state.size);
  }

  function onKeyDown(event: KeyboardEvent) {
    const back = axis === "x" ? "ArrowLeft" : "ArrowUp";
    const forward = axis === "x" ? "ArrowRight" : "ArrowDown";
    if (event.key !== back && event.key !== forward) return;
    event.preventDefault();
    const size = clamp(read() + (event.key === back ? -1 : 1) * (event.shiftKey ? BIG_STEP : STEP));
    onDrag(size);
    onCommit(size);
  }

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={axis === "x" ? "vertical" : "horizontal"}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onLostPointerCapture={end}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
      className={cx(
        "group relative z-10 flex shrink-0 items-center justify-center select-none",
        axis === "x" ? "cursor-col-resize touch-pan-y" : "cursor-row-resize touch-pan-x",
        className,
      )}
    >
      <span
        className={cx(
          "rounded-full bg-tx-3 opacity-0 transition-[opacity,scale,background-color] delay-[60ms] duration-[120ms] group-hover:opacity-100 group-active:bg-tx group-active:opacity-100",
          axis === "x" ? "h-8 w-1 scale-y-50 group-hover:scale-y-100 group-active:scale-y-100" : "h-1 w-8 scale-x-50 group-hover:scale-x-100 group-active:scale-x-100",
        )}
      />
    </div>
  );
}
