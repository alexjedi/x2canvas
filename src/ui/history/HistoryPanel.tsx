import { Copy, Play, RotateCcw, Undo2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { backToLatest, play, preview, restore, saveVersion, versions, view, type Version } from "../../sync/history";
import { log, onLog, stats } from "../../sync/log";
import { forkRoom } from "../../sync/share";
import { Button } from "../controls/Button";
import { cx, tabular } from "../controls/cx";
import { Section } from "../controls/Section";

const clock = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

function timeLabel(time: number): string {
  const date = new Date(time);
  const today = new Date().toDateString() === date.toDateString();
  return today ? clock.format(date) : `${day.format(date)}, ${clock.format(date)}`;
}

function VersionRow({ version, active }: { version: Version; active: boolean }) {
  return (
    <div
      onClick={() => preview(version.count)}
      className={cx(
        "flex shrink-0 cursor-default flex-col gap-0.5 rounded-md px-2 py-1.5 transition-colors",
        active ? "bg-field-2 text-tx" : "text-tx-2 hover:bg-field",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate">{version.mark || timeLabel(version.time)}</span>
        {version.mark && <span className={cx(tabular, "shrink-0 text-tx-3")}>{timeLabel(version.time)}</span>}
      </div>
      <span className="truncate text-[11px] text-tx-3">{version.names.join(", ") || "Unknown"}</span>
    </div>
  );
}

function SaveVersion() {
  const [name, setName] = useState("");
  const submit = () => {
    saveVersion(name);
    setName("");
  };
  return (
    <div className="flex gap-1.5">
      <input
        value={name}
        placeholder="Name this version"
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") submit();
        }}
        className="h-8 min-w-0 flex-1 rounded-lg bg-field px-2 transition-colors outline-none placeholder:text-tx-3 hover:bg-field-2 focus:bg-field-2"
      />
      <Button disabled={!name.trim()} onClick={submit}>
        Save
      </Button>
    </div>
  );
}

export default function HistoryPanel() {
  useSyncExternalStore(onLog, () => stats.version);
  const list = versions();
  const viewing = stats.paused;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Section title="History">
        {viewing ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex gap-1.5">
              <Button className="flex-1" variant="solid" disabled={view.playing} onClick={restore}>
                <RotateCcw size={13} />
                Restore
              </Button>
              <Button className="flex-1" onClick={backToLatest}>
                <Undo2 size={13} />
                Latest
              </Button>
            </div>
            <Button disabled={view.playing} onClick={forkRoom}>
              <Copy size={13} />
              Duplicate as a new room
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <SaveVersion />
            <Button disabled={log.length < 2} onClick={play}>
              <Play size={13} />
              Play history
            </Button>
          </div>
        )}
      </Section>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pt-2 [scrollbar-width:thin]">
        {list.map((version) => (
          <VersionRow key={version.count} version={version} active={viewing && view.count === version.count} />
        ))}
        {list.length === 0 && <p className="px-2 py-1.5 text-tx-3">No changes yet.</p>}
      </div>
      <p className={cx(tabular, "shrink-0 px-5 py-3 text-[11px] text-tx-3")}>
        {log.length} records · round trip {stats.latency} ms
      </p>
    </div>
  );
}
