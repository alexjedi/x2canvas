import { useEffect, useRef, useState, type ReactNode } from "react";

const OVERSCAN = 6;

interface VirtualRowsProps {
  count: number;
  rowHeight: number;
  revealKey?: string;
  indexOf?: (key: string) => number;
  className?: string;
  empty?: ReactNode;
  children: (index: number) => ReactNode;
}

export function VirtualRows({ count, rowHeight, revealKey = "", indexOf, className, empty, children }: VirtualRowsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [height, setHeight] = useState(0);
  const locate = useRef(indexOf);
  locate.current = indexOf;

  useEffect(() => {
    const scroller = ref.current;
    if (!scroller) return;
    const observer = new ResizeObserver(() => setHeight(scroller.clientHeight));
    observer.observe(scroller);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const scroller = ref.current;
    const index = revealKey ? (locate.current?.(revealKey) ?? -1) : -1;
    if (!scroller || index < 0) return;
    const offset = index * rowHeight;
    if (offset < scroller.scrollTop) scroller.scrollTop = offset;
    else if (offset + rowHeight > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = offset + rowHeight - scroller.clientHeight;
  }, [revealKey, rowHeight]);

  const start = Math.max(0, Math.floor(top / rowHeight) - OVERSCAN);
  const end = Math.min(count, Math.ceil((top + height) / rowHeight) + OVERSCAN);
  const rows: ReactNode[] = [];
  for (let index = start; index < end; index++) rows.push(children(index));

  return (
    <div ref={ref} onScroll={(event) => setTop(event.currentTarget.scrollTop)} className={className}>
      {count === 0 && empty}
      <div style={{ height: count * rowHeight, paddingTop: start * rowHeight }}>{rows}</div>
    </div>
  );
}
