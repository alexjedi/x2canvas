import { useEffect, useState } from "react";
import { listStreams, type StreamEntry } from "../sync/list";
import { Section } from "../ui/controls/Section";
import { StreamRow } from "./StreamRow";

let request: Promise<StreamEntry[]> | null = null;

const load = () => (request ??= listStreams(import.meta.env.VITE_X2_GATEWAY ?? ""));

const countStreams = (entries: StreamEntry[]): number => entries.reduce((total, entry) => total + (entry.folder ? countStreams(entry.children) : 1), 0);

export function StreamsPage() {
  const [entries, setEntries] = useState<StreamEntry[] | null>(null);
  const [failure, setFailure] = useState("");

  useEffect(() => {
    let active = true;
    load().then(
      (list) => active && setEntries(list),
      (error) => active && setFailure(String(error instanceof Error ? error.message : error)),
    );
    return () => {
      active = false;
    };
  }, []);

  const rooms = entries?.filter((entry) => entry.folder).length ?? 0;

  return (
    <div className="flex h-full justify-center p-2">
      <aside className="flex w-[440px] max-w-full flex-col overflow-hidden rounded-2xl bg-panel">
        <Section title="Streams" action={entries && <span className="text-[11px] text-tx-3">{`${rooms} rooms · ${countStreams(entries)} streams`}</span>} />
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 [scrollbar-color:var(--color-field-3)_transparent] [scrollbar-width:thin]">
          {failure && <p className="px-1 py-1 text-re">{failure}</p>}
          {!failure && !entries && <p className="px-1 py-1 text-tx-4">Loading…</p>}
          {entries?.length === 0 && <p className="px-1 py-1 text-tx-4">No streams</p>}
          {entries?.map((entry) => (
            <StreamRow key={entry.path} entry={entry} depth={0} />
          ))}
        </div>
      </aside>
    </div>
  );
}
