import { ChevronDown, Folder, Waves } from "lucide-react";
import type { StreamEntry } from "../sync/list";
import { cx, tabular } from "../ui/controls/cx";

const INDENT = 14;
const UNITS = ["B", "KB", "MB", "GB"];

const HINTS: Record<string, string> = {
  doc: "document changes",
  cursors: "presence",
  assets: "image chunks",
};

function formatSize(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit++;
  }
  return `${unit === 0 || value >= 100 ? Math.round(value) : value.toFixed(1)} ${UNITS[unit]}`;
}

export function StreamRow({ entry, depth }: { entry: StreamEntry; depth: number }) {
  const hint = depth > 0 && !entry.folder ? HINTS[entry.name] : "";

  return (
    <>
      <div style={{ paddingLeft: depth * INDENT + 4 }} className={cx("flex h-7 shrink-0 items-center gap-1 rounded-md pr-2", entry.folder ? "text-tx" : "text-tx-2")}>
        <span className={cx("flex size-4 shrink-0 items-center justify-center text-tx-3", !entry.folder && "invisible")}>
          <ChevronDown size={12} />
        </span>
        <span className="shrink-0 text-tx-3">{entry.folder ? <Folder size={12} /> : <Waves size={12} />}</span>
        <span className="min-w-0 truncate select-text">{entry.name}</span>
        {hint && <span className="shrink-0 text-tx-4">{hint}</span>}
        <span className={cx(tabular, "ml-auto shrink-0 pl-2 text-tx-3")}>{entry.count > 0 ? `${entry.count} · ${formatSize(entry.size)}` : "empty"}</span>
      </div>
      {entry.children.map((child) => (
        <StreamRow key={child.path} entry={child} depth={depth + 1} />
      ))}
    </>
  );
}
