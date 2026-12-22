import { useRef, useState, type ReactNode } from "react";
import { DEFAULT_SIDEBAR, prefs, setPref } from "../../editor/prefs";
import { ResizeHandle } from "./ResizeHandle";

const MIN_WIDTH = 200;
const MAX_WIDTH = 480;

export function ResizablePanel({ children }: { children: ReactNode }) {
  const panel = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(prefs.sidebar);

  function commit(next: number) {
    setWidth(next);
    setPref("sidebar", next);
  }

  return (
    <>
      <aside ref={panel} style={{ width }} className="flex shrink-0 flex-col overflow-hidden rounded-2xl bg-panel">
        {children}
      </aside>
      <ResizeHandle
        axis="x"
        label="Resize sidebar"
        min={MIN_WIDTH}
        max={MAX_WIDTH}
        read={() => panel.current?.offsetWidth ?? width}
        onDrag={(next) => {
          if (panel.current) panel.current.style.width = `${next}px`;
        }}
        onCommit={commit}
        onReset={() => commit(DEFAULT_SIDEBAR)}
        className="-mx-2 w-2"
      />
    </>
  );
}
